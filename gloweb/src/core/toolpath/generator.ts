import type {
  MachineProfile,
  ProjectObject,
  ToolpathData,
  ToolpathSegment,
  ToolpathDiagnostic,
  WorkspaceOrigin,
  ProcessState,
} from '../types';
import { ParameterResolver } from '../parameters/resolver';
import type { SubstrateDimensions } from '../geometry/layout';
import { resolveGeometryLayout } from '../geometry/layout';
import { DEFAULT_MACHINE_PROFILE } from '../machine/defaultProfile';
import { executeCustomStrategy, type StrategyElementBox } from './strategyEngine';

export interface ToolpathGenerationOptions {
  geometry: ProjectObject;
  substrate: SubstrateDimensions;
  parameterResolver: ParameterResolver;
  workspaceOrigin?: WorkspaceOrigin;
  incomingParamCursor?: number;
  travelSpeed?: number;
  safeHeight?: number;
  gasFlowRate?: number;
  toolSizeOffset?: number;
  strategyObj?: ProjectObject | null;
  machineProfile?: MachineProfile;
  globalMachineVariables?: Record<string, string>;
}

/**
 * Machine-independent Toolpath Generator
 * Supports multi-substrate global/local coordinates and full Parameter Progression modes:
 * - per_object, per_element, per_layer (FGM), per_track, fixed_row
 * - continue across objects, restart per object, restart per element
 * - loop, hold_last, stop_and_warn
 */
export function generateToolpath(options: ToolpathGenerationOptions): ToolpathData {
  const {
    geometry,
    substrate,
    parameterResolver,
    workspaceOrigin,
    incomingParamCursor,
    travelSpeed = 3900,
    safeHeight = 25,
    gasFlowRate,
    toolSizeOffset = 0,
    strategyObj,
    machineProfile,
    globalMachineVariables,
  } = options;

  const segments: ToolpathSegment[] = [];
  const diagnostics: ToolpathDiagnostic[] = [];

  const props = geometry.properties;
  const geomType = geometry.type;

  const horizontal = Boolean(props.horizontal);

  let hlength = 0;
  let vlength = 0;
  let targetHeight = 0;

  if (geomType === 'geometry.track') {
    const len = Math.max(0.1, parseFloat(props.length ?? 10));
    hlength = horizontal ? len : 0;
    vlength = horizontal ? 0 : len;
    targetHeight = 0;
  } else if (geomType === 'geometry.wall') {
    const len = Math.max(0.1, parseFloat(props.length ?? 10));
    hlength = horizontal ? len : 0;
    vlength = horizontal ? 0 : len;
    targetHeight = Math.max(0.1, parseFloat(props.height ?? 10));
  } else if (geomType === 'geometry.cube') {
    const len = Math.max(0.1, parseFloat(props.length ?? 5));
    hlength = len;
    vlength = len;
    targetHeight = Math.max(0.1, parseFloat(props.height ?? 5));
  }

  const layout = resolveGeometryLayout(geometry, substrate, workspaceOrigin);

  if (!layout.success) {
    diagnostics.push({
      severity: 'error',
      message: layout.errorMessage ?? 'Object layout failed on substrate boundary.',
    });
  }

  const positions = layout.positions;
  positions.sort((a, b) => (a[1] !== b[1] ? a[1] - b[1] : a[0] - b[0]));

  const {
    advanceOn,
    cursorMode,
    layersPerRow,
    useCsvLayerCount,
  } = parameterResolver.config;
  const startOffset = parameterResolver.getStartRowOffset();
  const objStartCursor =
    cursorMode === 'continue' ? (incomingParamCursor ?? startOffset) : startOffset;

  let totalDeposition = 0;
  let totalTravel = 0;
  let globalTrackCount = 0;
  let maxLayerCount = 0;
  const usedParamRowsSet = new Set<number>();

  let currentNozzlePos: [number, number, number] = [
    substrate.globalX ?? 0,
    substrate.globalY ?? 0,
    (substrate.globalZ ?? 0) + (substrate.thickness ?? 5) + safeHeight,
  ];

  // Track cursors across elements/layers/tracks
  let activeCursor = advanceOn === 'fixed_row' ? startOffset : objStartCursor;
  let layersOnCurrentRow = 0;
  let exhausted = false;

  const enrichProcess = (p: ProcessState): ProcessState => ({
    ...p,
    gasFlowRate: gasFlowRate ?? p.gasFlowRate,
  });

  // Resolve initial object-level row if per_object or fixed_row
  let fixedOrObjectResolution = parameterResolver.resolveAt(activeCursor);
  if (
    (advanceOn === 'per_object' || advanceOn === 'fixed_row') &&
    !fixedOrObjectResolution.ok
  ) {
    diagnostics.push({
      severity: 'warning',
      message: fixedOrObjectResolution.exhaustedMessage ?? 'Parameter table exhausted.',
    });
    exhausted = true;
  } else if (advanceOn === 'per_object' || advanceOn === 'fixed_row') {
    if (fixedOrObjectResolution.rowNumber > 0) {
      usedParamRowsSet.add(fixedOrObjectResolution.rowNumber);
    }
  }

  // Element loop
  const halfToolSize = Math.max(0, toolSizeOffset) / 2;
  const lineRawLen = horizontal ? hlength : vlength;
  const lineInset =
    geomType === 'geometry.cube' ? 0 : Math.min(halfToolSize, lineRawLen * 0.45);
  const cubeInset =
    geomType === 'geometry.cube'
      ? Math.min(halfToolSize, Math.min(hlength, vlength) * 0.45)
      : 0;
  const effHLength = Math.max(0.1, hlength - 2 * cubeInset);
  const effVLength = Math.max(0.1, vlength - 2 * cubeInset);
  const effLineLen = Math.max(0.1, lineRawLen - 2 * lineInset);

  if (halfToolSize > 0) {
    const minFeatureDim =
      geomType === 'geometry.cube' ? Math.min(hlength, vlength) : lineRawLen;
    if (halfToolSize * 2 >= minFeatureDim) {
      diagnostics.push({
        severity: 'warning',
        message: `Tool Size Offset (${toolSizeOffset.toFixed(2)} mm) meets or exceeds geometry dimension (${minFeatureDim.toFixed(2)} mm); inset clamped.`,
      });
    }
  }

  // Hybrid Custom Strategy Execution (when a manufacturing.strategy parent is assigned)
  if (strategyObj && strategyObj.type === 'manufacturing.strategy') {
    const strategyElements: StrategyElementBox[] = positions.map((basePos, index) => {
      if (geomType === 'geometry.cube') {
        const minX = basePos[0] + cubeInset;
        const minY = basePos[1] + cubeInset;
        return {
          index,
          minX,
          maxX: minX + effHLength,
          minY,
          maxY: minY + effVLength,
          baseZ: basePos[2],
          topZ: basePos[2] + targetHeight,
          centerX: minX + effHLength / 2,
          centerY: minY + effVLength / 2,
          width: effHLength,
          length: effVLength,
          height: targetHeight,
        };
      }
      const minX = basePos[0] + (horizontal ? lineInset : 0);
      const minY = basePos[1] + (horizontal ? 0 : lineInset);
      const maxX = horizontal ? minX + effLineLen : minX;
      const maxY = horizontal ? minY : minY + effLineLen;
      return {
        index,
        minX,
        maxX,
        minY,
        maxY,
        baseZ: basePos[2],
        topZ: basePos[2] + targetHeight,
        centerX: (minX + maxX) / 2,
        centerY: (minY + maxY) / 2,
        width: horizontal ? effLineLen : 0,
        length: horizontal ? 0 : effLineLen,
        height: targetHeight,
      };
    });

    const stratRes = executeCustomStrategy({
      strategyObj,
      elements: strategyElements,
      substrate,
      parameterResolver,
      machine: machineProfile ?? {
        ...DEFAULT_MACHINE_PROFILE,
        travelSpeed,
        safeHeight,
        gasFlowRate: gasFlowRate ?? DEFAULT_MACHINE_PROFILE.gasFlowRate,
        toolSizeOffset,
      },
      globalMachineVariables,
      incomingParamCursor,
      gasFlowRateOverride: gasFlowRate,
    });

    const allDiags = [...diagnostics, ...stratRes.diagnostics];
    const bounds = calculateBounds(stratRes.segments);
    const estSec =
      (stratRes.totalDepositionDistance / 500) * 60 +
      (stratRes.totalTravelDistance / travelSpeed) * 60 +
      stratRes.trackCount * 0.5;

    return {
      state: allDiags.some((d) => d.severity === 'error') ? 'error' : 'up_to_date',
      segments: stratRes.segments,
      bounds,
      totalDepositionDistance: stratRes.totalDepositionDistance,
      totalTravelDistance: stratRes.totalTravelDistance,
      layerCount: stratRes.layerCount,
      trackCount: stratRes.trackCount,
      estimatedTimeSeconds: Math.round(estSec),
      diagnostics: allDiags,
      inputFingerprint: `${geomType}-strat:${strategyObj.id}-rev:${strategyObj.revision}-${positions.length}`,
      calculatedAt: new Date().toISOString(),
      nextParamRowCursor: stratRes.nextParamRowCursor,
      usedParamRows: stratRes.usedParamRows,
    };
  }

  for (let elemIdx = 0; elemIdx < positions.length && !exhausted; elemIdx++) {
    const basePos = positions[elemIdx];
    let x = basePos[0] + (geomType === 'geometry.cube' ? cubeInset : horizontal ? lineInset : 0);
    let y = basePos[1] + (geomType === 'geometry.cube' ? cubeInset : horizontal ? 0 : lineInset);
    let z = basePos[2];

    if (cursorMode === 'restart_per_element' && advanceOn !== 'fixed_row') {
      activeCursor = startOffset;
      layersOnCurrentRow = 0;
    }

    // Element-level parameter check
    let elementResolution = fixedOrObjectResolution;
    if (advanceOn === 'per_element') {
      elementResolution = parameterResolver.resolveAt(activeCursor);
      if (!elementResolution.ok) {
        diagnostics.push({
          severity: 'warning',
          message:
            elementResolution.exhaustedMessage ??
            `Parameter table exhausted at element ${elemIdx + 1}.`,
        });
        exhausted = true;
        break;
      }
      if (elementResolution.rowNumber > 0) {
        usedParamRowsSet.add(elementResolution.rowNumber);
      }
      activeCursor++;
    }

    let currHeight = 0;
    let currLayer = 0;
    let isVertical = !horizontal;
    let xDirection = true;
    let yDirection = true;

    // Layer loop
    while (currHeight <= targetHeight && !exhausted) {
      let layerResolution = elementResolution;

      if (advanceOn === 'per_layer') {
        layerResolution = parameterResolver.resolveAt(activeCursor);
        if (!layerResolution.ok) {
          diagnostics.push({
            severity: 'warning',
            message:
              layerResolution.exhaustedMessage ??
              `Parameter table exhausted at element ${elemIdx + 1}, layer ${currLayer + 1}.`,
          });
          exhausted = true;
          break;
        }
        if (layerResolution.rowNumber > 0) {
          usedParamRowsSet.add(layerResolution.rowNumber);
        }
      }

      const proc = enrichProcess(layerResolution.process);
      const trackWidth = proc.trackWidth ?? 1.0;
      const trackHeight = proc.trackHeight ?? 0.35;
      const hatchFraction = proc.hatchSpacing ?? 0.3;
      const layerHeightFraction = proc.layerHeight ?? 1.0;
      const layerDeltaZ = Math.max(0.01, trackHeight * layerHeightFraction);
      const hatchStep = Math.max(0.01, trackWidth * hatchFraction);

      maxLayerCount = Math.max(maxLayerCount, currLayer + 1);

      if (geomType === 'geometry.track') {
        let trackProc = proc;
        if (advanceOn === 'per_track') {
          const tRes = parameterResolver.resolveAt(activeCursor);
          if (!tRes.ok) {
            diagnostics.push({
              severity: 'warning',
              message: tRes.exhaustedMessage ?? 'Parameter table exhausted.',
            });
            exhausted = true;
            break;
          }
          if (tRes.rowNumber > 0) usedParamRowsSet.add(tRes.rowNumber);
          trackProc = enrichProcess(tRes.process);
          activeCursor++;
        }

        const startPt: [number, number, number] = [x, y, z];
        const endPt: [number, number, number] = horizontal
          ? [x + effLineLen, y, z]
          : [x, y + effLineLen, z];

        const leadIn = dist3d(currentNozzlePos, startPt);
        if (leadIn > 0.001) {
          segments.push({
            start: [...currentNozzlePos],
            end: [...startPt],
            motionType: 'travel',
            feedrate: travelSpeed,
            layerIndex: currLayer,
            trackIndex: globalTrackCount,
            elementIndex: elemIdx,
            process: { ...trackProc },
          });
          totalTravel += leadIn;
        }

        segments.push({
          start: startPt,
          end: endPt,
          motionType: 'deposition',
          feedrate: trackProc.scanningSpeed,
          layerIndex: currLayer,
          trackIndex: globalTrackCount++,
          elementIndex: elemIdx,
          process: { ...trackProc },
          direction: horizontal ? '+x' : '+y',
        });
        totalDeposition += effLineLen;
        currentNozzlePos = [...endPt];
        break; // Single track is 1 layer
      } else if (geomType === 'geometry.wall') {
        let trackProc = proc;
        if (advanceOn === 'per_track') {
          const tRes = parameterResolver.resolveAt(activeCursor);
          if (!tRes.ok) {
            diagnostics.push({
              severity: 'warning',
              message: tRes.exhaustedMessage ?? 'Parameter table exhausted.',
            });
            exhausted = true;
            break;
          }
          if (tRes.rowNumber > 0) usedParamRowsSet.add(tRes.rowNumber);
          trackProc = enrichProcess(tRes.process);
          activeCursor++;
        }

        const strikeLen = effLineLen;
        let startPt: [number, number, number];
        let endPt: [number, number, number];
        let dir: '+x' | '-x' | '+y' | '-y';

        if (horizontal) {
          if (xDirection) {
            startPt = [x, y, z];
            endPt = [x + strikeLen, y, z];
            dir = '+x';
          } else {
            startPt = [x + strikeLen, y, z];
            endPt = [x, y, z];
            dir = '-x';
          }
          xDirection = !xDirection;
        } else {
          if (yDirection) {
            startPt = [x, y, z];
            endPt = [x, y + strikeLen, z];
            dir = '+y';
          } else {
            startPt = [x, y + strikeLen, z];
            endPt = [x, y, z];
            dir = '-y';
          }
          yDirection = !yDirection;
        }

        const leadIn = dist3d(currentNozzlePos, startPt);
        if (leadIn > 0.001) {
          segments.push({
            start: [...currentNozzlePos],
            end: [...startPt],
            motionType: 'travel',
            feedrate: travelSpeed,
            layerIndex: currLayer,
            trackIndex: globalTrackCount,
            elementIndex: elemIdx,
            process: { ...trackProc },
          });
          totalTravel += leadIn;
        }

        segments.push({
          start: startPt,
          end: endPt,
          motionType: 'deposition',
          feedrate: trackProc.scanningSpeed,
          layerIndex: currLayer,
          trackIndex: globalTrackCount++,
          elementIndex: elemIdx,
          process: { ...trackProc },
          direction: dir,
        });
        totalDeposition += strikeLen;
        currentNozzlePos = [...endPt];

        z += layerDeltaZ;
        currHeight += layerDeltaZ;
        currLayer++;
      } else if (geomType === 'geometry.cube') {
        let currLength = 0;
        const limitLength = isVertical ? effHLength : effVLength;

        while (currLength <= limitLength) {
          let trackProc = proc;
          if (advanceOn === 'per_track') {
            const tRes = parameterResolver.resolveAt(activeCursor);
            if (!tRes.ok) {
              diagnostics.push({
                severity: 'warning',
                message: tRes.exhaustedMessage ?? 'Parameter table exhausted.',
              });
              exhausted = true;
              break;
            }
            if (tRes.rowNumber > 0) usedParamRowsSet.add(tRes.rowNumber);
            trackProc = enrichProcess(tRes.process);
            activeCursor++;
          }

          let startPt: [number, number, number];
          let endPt: [number, number, number];
          let dir: '+x' | '-x' | '+y' | '-y';

          if (isVertical) {
            if (yDirection) {
              startPt = [x, y, z];
              endPt = [x, y + effVLength, z];
              dir = '+y';
              y += effVLength;
            } else {
              startPt = [x, y, z];
              endPt = [x, y - effVLength, z];
              dir = '-y';
              y -= effVLength;
            }
            yDirection = !yDirection;
            x += hatchStep * (xDirection ? 1 : -1);
            currLength += hatchStep;
          } else {
            if (xDirection) {
              startPt = [x, y, z];
              endPt = [x + effHLength, y, z];
              dir = '+x';
              x += effHLength;
            } else {
              startPt = [x, y, z];
              endPt = [x - effHLength, y, z];
              dir = '-x';
              x -= effHLength;
            }
            xDirection = !xDirection;
            y += hatchStep * (yDirection ? 1 : -1);
            currLength += hatchStep;
          }

          const leadIn = dist3d(currentNozzlePos, startPt);
          if (leadIn > 0.001) {
            segments.push({
              start: [...currentNozzlePos],
              end: [...startPt],
              motionType: 'travel',
              feedrate: travelSpeed,
              layerIndex: currLayer,
              trackIndex: globalTrackCount,
              elementIndex: elemIdx,
              process: { ...trackProc },
            });
            totalTravel += leadIn;
          }

          const trackLen = isVertical ? effVLength : effHLength;
          segments.push({
            start: startPt,
            end: endPt,
            motionType: 'deposition',
            feedrate: trackProc.scanningSpeed,
            layerIndex: currLayer,
            trackIndex: globalTrackCount++,
            elementIndex: elemIdx,
            process: { ...trackProc },
            direction: dir,
          });
          totalDeposition += trackLen;
          currentNozzlePos = [...endPt];
        }

        if (exhausted) break;

        z += layerDeltaZ;
        currHeight += layerDeltaZ;
        currLayer++;

        if (isVertical) {
          x = basePos[0] + cubeInset + (xDirection ? effHLength : 0);
          xDirection = !xDirection;
        } else {
          y = basePos[1] + cubeInset + (yDirection ? effVLength : 0);
          yDirection = !yDirection;
        }

        isVertical = !isVertical;
      }

      // Advance per_layer cursor when layer finishes
      if (advanceOn === 'per_layer') {
        layersOnCurrentRow++;
        const limit =
          useCsvLayerCount && layerResolution.csvLayers
            ? layerResolution.csvLayers
            : layersPerRow;
        if (layersOnCurrentRow >= limit) {
          activeCursor++;
          layersOnCurrentRow = 0;
        }
      }
    }
  }

  let nextParamRowCursor = startOffset;
  if (cursorMode === 'continue') {
    if (advanceOn === 'per_object') {
      nextParamRowCursor = objStartCursor + 1;
    } else if (advanceOn === 'per_layer') {
      nextParamRowCursor = layersOnCurrentRow > 0 ? activeCursor + 1 : activeCursor;
    } else if (advanceOn === 'per_element' || advanceOn === 'per_track') {
      nextParamRowCursor = activeCursor;
    }
  }

  const bounds = calculateBounds(segments);
  const estimatedTimeSeconds =
    (totalDeposition / 500) * 60 + (totalTravel / travelSpeed) * 60 + globalTrackCount * 0.5;

  return {
    state: diagnostics.some((d) => d.severity === 'error') ? 'error' : 'up_to_date',
    segments,
    bounds,
    totalDepositionDistance: Math.round(totalDeposition * 10) / 10,
    totalTravelDistance: Math.round(totalTravel * 10) / 10,
    layerCount: maxLayerCount,
    trackCount: globalTrackCount,
    estimatedTimeSeconds: Math.round(estimatedTimeSeconds),
    diagnostics,
    inputFingerprint: `${geomType}-${positions.length}-${totalDeposition.toFixed(1)}`,
    calculatedAt: new Date().toISOString(),
    nextParamRowCursor,
    usedParamRows: Array.from(usedParamRowsSet),
  };
}

function dist3d(a: [number, number, number], b: [number, number, number]): number {
  const dx = a[0] - b[0];
  const dy = a[1] - b[1];
  const dz = a[2] - b[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function calculateBounds(segments: ToolpathSegment[]) {
  if (segments.length === 0) {
    return {
      min: [0, 0, 0] as [number, number, number],
      max: [0, 0, 0] as [number, number, number],
    };
  }
  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (const s of segments) {
    minX = Math.min(minX, s.start[0], s.end[0]);
    minY = Math.min(minY, s.start[1], s.end[1]);
    minZ = Math.min(minZ, s.start[2], s.end[2]);
    maxX = Math.max(maxX, s.start[0], s.end[0]);
    maxY = Math.max(maxY, s.start[1], s.end[1]);
    maxZ = Math.max(maxZ, s.start[2], s.end[2]);
  }
  return {
    min: [minX, minY, minZ] as [number, number, number],
    max: [maxX, maxY, maxZ] as [number, number, number],
  };
}
