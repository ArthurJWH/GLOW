import type {
  MachineProfile,
  ParametricPatternType,
  ProcessState,
  ProjectObject,
  StrategyMode,
  StrategyVariable,
  ToolpathDiagnostic,
  ToolpathSegment,
} from '../types';
import type { ParameterResolver } from '../parameters/resolver';
import type { SubstrateDimensions } from '../geometry/layout';

const MAX_STRATEGY_SEGMENTS = 50000;

export interface StrategyElementBox {
  index: number;
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  baseZ: number;
  topZ: number;
  centerX: number;
  centerY: number;
  width: number;
  length: number;
  height: number;
}

export interface StrategyStarterTemplate {
  id: string;
  name: string;
  description: string;
  variables: StrategyVariable[];
  script: string;
}

export const DEFAULT_STRATEGY_VARIABLES: StrategyVariable[] = [
  {
    name: 'waveAmplitude',
    type: 'number',
    value: 1.5,
    description: 'Lateral sinusoidal oscillation amplitude (mm)',
  },
  {
    name: 'waveCycles',
    type: 'number',
    value: 3,
    description: 'Number of oscillation cycles across each track',
  },
  {
    name: 'samplesPerTrack',
    type: 'number',
    value: 24,
    description: 'Polyline discretization segments per oscillating track',
  },
];

export const STRATEGY_STARTER_SCRIPTS: StrategyStarterTemplate[] = [
  {
    id: 'sinusoidal-wave',
    name: 'Sinusoidal Weaving Raster / Track',
    description: 'Deposits a smooth sine-wave weave along tracks or layer rasters using waveAmplitude & waveCycles.',
    variables: DEFAULT_STRATEGY_VARIABLES,
    script: `// Custom Script Strategy: Sinusoidal Wave Weave
// Available globals:
//   ctx.elements    -> geometry bounding boxes (minX, maxX, minY, maxY, baseZ, topZ)
//   ctx.getProcess(layerIdx, trackIdx) -> resolved CSV process parameters
//   ctx.depositLine / ctx.depositPolyline / ctx.moveTo
//   vars            -> strategy custom variables (e.g. waveAmplitude, waveCycles)
//   machine         -> read-only global machine constants (safeHeight, travelSpeed, toolSizeOffset, variables)

const amp = Number(vars.waveAmplitude ?? 1.5);
const cycles = Math.max(0.5, Number(vars.waveCycles ?? 3));
const steps = Math.max(8, Math.round(Number(vars.samplesPerTrack ?? 24)));

for (const el of ctx.elements) {
  let z = el.baseZ;
  let layerIdx = 0;

  while (z <= el.topZ + 1e-6) {
    const proc = ctx.getProcess(layerIdx);
    const layerDz = Math.max(0.05, (proc.trackHeight ?? 0.35) * (proc.layerHeight ?? 1));
    const step = Math.max(0.2, (proc.trackWidth ?? 1.0) * (proc.hatchSpacing ?? 0.3));
    const is1D = el.width < 0.05 || el.length < 0.05;

    if (is1D) {
      const span = Math.max(el.width, el.length, 0.5);
      const pts = [];
      for (let i = 0; i <= steps; i++) {
        const t = i / steps;
        const offset = amp * Math.sin(t * cycles * Math.PI * 2);
        if (el.length >= el.width) {
          pts.push([el.centerX + offset, el.minY + t * span, z]);
        } else {
          pts.push([el.minX + t * span, el.centerY + offset, z]);
        }
      }
      ctx.depositPolyline(pts, layerIdx);
    } else {
      const cols = Math.max(1, Math.floor(el.width / step) + 1);
      for (let c = 0; c < cols; c++) {
        const xBase = Math.min(el.maxX, el.minX + c * step);
        const pts = [];
        for (let i = 0; i <= steps; i++) {
          const t = c % 2 === 0 ? i / steps : 1 - i / steps;
          const y = el.minY + t * el.length;
          const dx = amp * 0.25 * Math.sin(t * cycles * Math.PI * 2);
          pts.push([xBase + dx, y, z]);
        }
        ctx.depositPolyline(pts, layerIdx);
      }
    }

    if (el.height <= 0.01) break;
    z += layerDz;
    layerIdx++;
  }
}`,
  },
  {
    id: 'rotated-contour-hatch',
    name: 'Perimeter Contour + Custom Angle Hatch',
    description: 'Deposits outer contour loop(s) followed by arbitrarily rotated raster hatch per layer.',
    variables: [
      { name: 'angleStepDeg', type: 'number', value: 67, description: 'Rotation step per layer (deg)' },
      { name: 'shellPasses', type: 'number', value: 2, description: 'Outer perimeter contour rings' },
    ],
    script: `// Perimeter Shells + Rotated Hatch Strategy
const angleStep = Number(vars.angleStepDeg ?? 67);
const shells = Math.max(0, Math.round(Number(vars.shellPasses ?? 2)));

for (const el of ctx.elements) {
  let z = el.baseZ;
  let layerIdx = 0;

  while (z <= el.topZ + 1e-6) {
    const proc = ctx.getProcess(layerIdx);
    const layerDz = Math.max(0.05, (proc.trackHeight ?? 0.35) * (proc.layerHeight ?? 1));
    const step = Math.max(0.2, (proc.trackWidth ?? 1.0) * (proc.hatchSpacing ?? 0.3));

    for (let s = 0; s < shells; s++) {
      const inset = s * step;
      const x0 = el.minX + inset;
      const x1 = el.maxX - inset;
      const y0 = el.minY + inset;
      const y1 = el.maxY - inset;
      if (x1 > x0 + 0.1 && y1 > y0 + 0.1) {
        ctx.depositPolyline(
          [
            [x0, y0, z],
            [x1, y0, z],
            [x1, y1, z],
            [x0, y1, z],
            [x0, y0, z],
          ],
          layerIdx
        );
      }
    }

    const coreInset = shells * step;
    ctx.depositRotatedHatch(
      el.minX + coreInset,
      el.maxX - coreInset,
      el.minY + coreInset,
      el.maxY - coreInset,
      z,
      layerIdx * angleStep,
      step,
      true,
      layerIdx
    );

    if (el.height <= 0.01) break;
    z += layerDz;
    layerIdx++;
  }
}`,
  },
  {
    id: 'spiral-in',
    name: 'Continuous Spiral-In Fill',
    description: 'Deposits a continuous rectangular inward spiral from the outer perimeter toward the center.',
    variables: [
      { name: 'stepoverMult', type: 'number', value: 1.0, description: 'Hatch stepover multiplier' },
    ],
    script: `// Continuous Spiral-In Fill Strategy
const mult = Math.max(0.2, Number(vars.stepoverMult ?? 1.0));

for (const el of ctx.elements) {
  let z = el.baseZ;
  let layerIdx = 0;

  while (z <= el.topZ + 1e-6) {
    const proc = ctx.getProcess(layerIdx);
    const layerDz = Math.max(0.05, (proc.trackHeight ?? 0.35) * (proc.layerHeight ?? 1));
    const step = Math.max(0.2, (proc.trackWidth ?? 1.0) * (proc.hatchSpacing ?? 0.3) * mult);

    let x0 = el.minX, x1 = el.maxX;
    let y0 = el.minY, y1 = el.maxY;
    const pts = [[x0, y0, z]];

    while (x1 - x0 > step * 0.5 && y1 - y0 > step * 0.5) {
      pts.push([x1, y0, z]);
      pts.push([x1, y1, z]);
      pts.push([x0, y1, z]);
      y0 += step;
      if (y0 >= y1) break;
      pts.push([x0, y0, z]);
      x0 += step;
      x1 -= step;
      y1 -= step;
    }

    ctx.depositPolyline(pts, layerIdx);
    if (el.height <= 0.01) break;
    z += layerDz;
    layerIdx++;
  }
}`,
  },
];

export const DEFAULT_STRATEGY_SCRIPT = STRATEGY_STARTER_SCRIPTS[0].script;

export function extractStrategyVarsMap(vars?: StrategyVariable[]): Record<string, any> {
  const result: Record<string, any> = {};
  if (!Array.isArray(vars)) return result;
  for (const v of vars) {
    if (!v.name) continue;
    if (v.type === 'number') {
      const n = Number(v.value);
      result[v.name] = Number.isFinite(n) ? n : 0;
    } else if (v.type === 'boolean') {
      result[v.name] = Boolean(v.value);
    } else {
      result[v.name] = String(v.value ?? '');
    }
  }
  return result;
}

/**
 * Clips an infinite rotated hatch line (through cx, cy at angleDeg, shifted perpendicularly by offset)
 * against axis-aligned rectangle [minX..maxX] x [minY..maxY].
 */
function clipHatchLineToRect(
  cx: number,
  cy: number,
  cosA: number,
  sinA: number,
  perpOffset: number,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number
): [[number, number], [number, number]] | null {
  // Perpendicular unit vector (-sinA, cosA)
  const ox = cx - perpOffset * sinA;
  const oy = cy + perpOffset * cosA;

  // Parametric line: p(t) = (ox + t * cosA, oy + t * sinA)
  let tMin = -Infinity;
  let tMax = Infinity;

  if (Math.abs(cosA) < 1e-9) {
    if (ox < minX - 1e-6 || ox > maxX + 1e-6) return null;
  } else {
    const tx1 = (minX - ox) / cosA;
    const tx2 = (maxX - ox) / cosA;
    tMin = Math.max(tMin, Math.min(tx1, tx2));
    tMax = Math.min(tMax, Math.max(tx1, tx2));
  }

  if (Math.abs(sinA) < 1e-9) {
    if (oy < minY - 1e-6 || oy > maxY + 1e-6) return null;
  } else {
    const ty1 = (minY - oy) / sinA;
    const ty2 = (maxY - oy) / sinA;
    tMin = Math.max(tMin, Math.min(ty1, ty2));
    tMax = Math.min(tMax, Math.max(ty1, ty2));
  }

  if (!Number.isFinite(tMin) || !Number.isFinite(tMax) || tMax - tMin <= 0.02) {
    return null;
  }

  return [
    [ox + tMin * cosA, oy + tMin * sinA],
    [ox + tMax * cosA, oy + tMax * sinA],
  ];
}

export interface StrategyExecutionInput {
  strategyObj: ProjectObject;
  elements: StrategyElementBox[];
  substrate: SubstrateDimensions;
  parameterResolver: ParameterResolver;
  machine: MachineProfile;
  globalMachineVariables?: Record<string, string>;
  incomingParamCursor?: number;
  gasFlowRateOverride?: number;
}

export interface StrategyExecutionResult {
  segments: ToolpathSegment[];
  totalDepositionDistance: number;
  totalTravelDistance: number;
  layerCount: number;
  trackCount: number;
  diagnostics: ToolpathDiagnostic[];
  usedParamRows: number[];
  nextParamRowCursor: number;
}

function assertFinitePoint(pt: [number, number, number], label: string): void {
  if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !Number.isFinite(pt[2])) {
    throw new Error(`Invalid non-finite coordinate produced in ${label}: (${pt.join(', ')})`);
  }
}

export function executeCustomStrategy(input: StrategyExecutionInput): StrategyExecutionResult {
  const {
    strategyObj,
    elements,
    substrate,
    parameterResolver,
    machine,
    globalMachineVariables,
    incomingParamCursor,
    gasFlowRateOverride,
  } = input;

  const props = strategyObj.properties;
  const mode = (props.mode ?? 'parametric') as StrategyMode;
  const { advanceOn, cursorMode, layersPerRow, useCsvLayerCount, startRow } =
    parameterResolver.config;
  const startOffset = Math.max(0, startRow - 1);
  const objStartCursor =
    cursorMode === 'continue' && incomingParamCursor !== undefined
      ? incomingParamCursor
      : startOffset;

  const diagnostics: ToolpathDiagnostic[] = [];
  const segments: ToolpathSegment[] = [];
  const usedParamRowsSet = new Set<number>();

  let totalDeposition = 0;
  let totalTravel = 0;
  let globalTrackCount = 0;
  let maxLayerCount = 0;
  let activeCursor = advanceOn === 'fixed_row' ? startOffset : objStartCursor;
  let exhausted = false;

  const enrichProcess = (p: ProcessState): ProcessState => ({
    ...p,
    gasFlowRate: gasFlowRateOverride ?? p.gasFlowRate ?? machine.gasFlowRate,
  });

  // Resolve default process state cleanly
  const initialRes = parameterResolver.resolveAt(activeCursor);
  if (!initialRes.ok) {
    diagnostics.push({
      severity: 'warning',
      message: initialRes.exhaustedMessage ?? 'Parameter table exhausted.',
    });
    exhausted = true;
  } else if (initialRes.rowNumber > 0) {
    usedParamRowsSet.add(initialRes.rowNumber);
  }

  let currentNozzlePos: [number, number, number] = [
    substrate.globalX ?? 0,
    substrate.globalY ?? 0,
    (substrate.globalZ ?? 0) + (substrate.thickness ?? 5) + machine.safeHeight,
  ];

  const pushSegment = (seg: ToolpathSegment) => {
    if (segments.length >= MAX_STRATEGY_SEGMENTS) {
      throw new Error(
        `Strategy exceeded maximum segment budget (${MAX_STRATEGY_SEGMENTS}). Simplify resolution or check loops.`
      );
    }
    assertFinitePoint(seg.start, seg.motionType);
    assertFinitePoint(seg.end, seg.motionType);
    segments.push(seg);
  };

  const resolveProcessForStep = (
    layerIdx: number = 0,
    trackIdx?: number
  ): ProcessState => {
    if (exhausted) return enrichProcess(initialRes.process);

    let cursor = activeCursor;
    if (advanceOn === 'per_layer') {
      const denom =
        useCsvLayerCount && initialRes.csvLayers ? initialRes.csvLayers : Math.max(1, layersPerRow);
      cursor = objStartCursor + Math.floor(layerIdx / denom);
    } else if (advanceOn === 'per_track' && trackIdx !== undefined) {
      cursor = objStartCursor + trackIdx;
    }

    const res = parameterResolver.resolveAt(cursor);
    if (!res.ok) {
      diagnostics.push({
        severity: 'warning',
        message: res.exhaustedMessage ?? `Parameter table exhausted at cursor ${cursor + 1}.`,
      });
      exhausted = true;
      return enrichProcess(res.process);
    }
    if (res.rowNumber > 0) usedParamRowsSet.add(res.rowNumber);
    return enrichProcess(res.process);
  };

  const dist3 = (a: [number, number, number], b: [number, number, number]) =>
    Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

  const emitMoveTo = (x: number, y: number, z: number, feedrate?: number) => {
    const dest: [number, number, number] = [x, y, z];
    assertFinitePoint(dest, 'travel');
    const d = dist3(currentNozzlePos, dest);
    if (d > 0.001) {
      pushSegment({
        start: [...currentNozzlePos],
        end: dest,
        motionType: 'travel',
        feedrate: feedrate ?? machine.travelSpeed,
        layerIndex: 0,
        trackIndex: globalTrackCount,
        process: resolveProcessForStep(0),
      });
      totalTravel += d;
    }
    currentNozzlePos = dest;
  };

  const emitDepositLine = (
    x1: number,
    y1: number,
    z1: number,
    x2: number,
    y2: number,
    z2: number,
    layerIdx: number = 0,
    feedrate?: number,
    customProc?: ProcessState
  ) => {
    const p1: [number, number, number] = [x1, y1, z1];
    const p2: [number, number, number] = [x2, y2, z2];
    assertFinitePoint(p1, 'deposition start');
    assertFinitePoint(p2, 'deposition end');
    const proc = customProc ?? resolveProcessForStep(layerIdx, globalTrackCount);
    if (exhausted && segments.length > 0 && parameterResolver.config.endOfTable === 'stop_and_warn') {
      return;
    }
    maxLayerCount = Math.max(maxLayerCount, layerIdx + 1);

    const leadIn = dist3(currentNozzlePos, p1);
    if (leadIn > 0.001) {
      pushSegment({
        start: [...currentNozzlePos],
        end: p1,
        motionType: 'travel',
        feedrate: machine.travelSpeed,
        layerIndex: layerIdx,
        trackIndex: globalTrackCount,
        process: { ...proc },
      });
      totalTravel += leadIn;
    }

    const depDist = dist3(p1, p2);
    if (depDist > 0.0005) {
      pushSegment({
        start: p1,
        end: p2,
        motionType: 'deposition',
        feedrate: feedrate ?? proc.scanningSpeed,
        layerIndex: layerIdx,
        trackIndex: globalTrackCount++,
        process: { ...proc },
      });
      totalDeposition += depDist;
    }
    currentNozzlePos = p2;
  };

  const emitDepositPolyline = (
    pts: [number, number, number][],
    layerIdx: number = 0,
    feedrate?: number,
    customProc?: ProcessState
  ) => {
    if (!Array.isArray(pts) || pts.length < 2) return;
    for (const pt of pts) {
      assertFinitePoint(pt, 'polyline vertex');
    }
    const proc = customProc ?? resolveProcessForStep(layerIdx, globalTrackCount);
    maxLayerCount = Math.max(maxLayerCount, layerIdx + 1);

    const first = pts[0];
    const leadIn = dist3(currentNozzlePos, first);
    if (leadIn > 0.001) {
      pushSegment({
        start: [...currentNozzlePos],
        end: [first[0], first[1], first[2]],
        motionType: 'travel',
        feedrate: machine.travelSpeed,
        layerIndex: layerIdx,
        trackIndex: globalTrackCount,
        process: { ...proc },
      });
      totalTravel += leadIn;
    }
    currentNozzlePos = [first[0], first[1], first[2]];

    for (let i = 1; i < pts.length; i++) {
      const a = pts[i - 1];
      const b = pts[i];
      const d = dist3(a, b);
      if (d <= 0.0005) continue;
      pushSegment({
        start: [a[0], a[1], a[2]],
        end: [b[0], b[1], b[2]],
        motionType: 'deposition',
        feedrate: feedrate ?? proc.scanningSpeed,
        layerIndex: layerIdx,
        trackIndex: globalTrackCount,
        process: { ...proc },
      });
      totalDeposition += d;
      currentNozzlePos = [b[0], b[1], b[2]];
    }
    globalTrackCount++;
  };

  const emitRotatedHatch = (
    minX: number,
    maxX: number,
    minY: number,
    maxY: number,
    z: number,
    angleDeg: number,
    step: number,
    zigzag: boolean,
    layerIdx: number
  ) => {
    if (maxX - minX < 0.05 || maxY - minY < 0.05) return;
    const rad = (angleDeg * Math.PI) / 180;
    const cosA = Math.cos(rad);
    const sinA = Math.sin(rad);
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;

    const corners: [number, number][] = [
      [minX - cx, minY - cy],
      [maxX - cx, minY - cy],
      [minX - cx, maxY - cy],
      [maxX - cx, maxY - cy],
    ];
    let sMin = Infinity;
    let sMax = -Infinity;
    for (const [dx, dy] of corners) {
      const proj = -dx * sinA + dy * cosA;
      sMin = Math.min(sMin, proj);
      sMax = Math.max(sMax, proj);
    }

    const safeStep = Math.max(0.1, step);
    let lineIdx = 0;
    for (let offset = sMin; offset <= sMax + 1e-6; offset += safeStep) {
      const clipped = clipHatchLineToRect(cx, cy, cosA, sinA, offset, minX, maxX, minY, maxY);
      if (clipped) {
        const flip = zigzag && lineIdx % 2 === 1;
        const a = flip ? clipped[1] : clipped[0];
        const b = flip ? clipped[0] : clipped[1];
        emitDepositLine(a[0], a[1], z, b[0], b[1], z, layerIdx);
        lineIdx++;
      }
    }
  };

  const emitContourRing = (
    x0: number,
    x1: number,
    y0: number,
    y1: number,
    z: number,
    layerIdx: number
  ) => {
    if (x1 - x0 < 0.05 && y1 - y0 < 0.05) return;
    if (x1 - x0 < 0.05) {
      emitDepositLine(x0, y0, z, x0, y1, z, layerIdx);
      return;
    }
    if (y1 - y0 < 0.05) {
      emitDepositLine(x0, y0, z, x1, y0, z, layerIdx);
      return;
    }
    emitDepositPolyline(
      [
        [x0, y0, z],
        [x1, y0, z],
        [x1, y1, z],
        [x0, y1, z],
        [x0, y0, z],
      ],
      layerIdx
    );
  };

  try {
    if (mode === 'script') {
      const scriptBody = String(strategyObj.metadata?.script ?? DEFAULT_STRATEGY_SCRIPT);
      const varsMap = extractStrategyVarsMap(strategyObj.metadata?.customVariables);
      const readonlyMachine = Object.freeze({
        safeHeight: machine.safeHeight,
        travelSpeed: machine.travelSpeed,
        gasFlowRate: machine.gasFlowRate,
        powderStabilizationWait: machine.powderStabilizationWait,
        toolSizeOffset: machine.toolSizeOffset ?? 0,
        toolOffsetX: machine.toolOffsetX ?? 0,
        toolOffsetY: machine.toolOffsetY ?? 0,
        toolOffsetZ: machine.toolOffsetZ ?? 0,
        variables: Object.freeze({ ...(globalMachineVariables ?? machine.components) }),
      });

      const ctx = {
        elements,
        getProcess: (layerIdx?: number, trackIdx?: number) =>
          resolveProcessForStep(layerIdx ?? 0, trackIdx),
        moveTo: emitMoveTo,
        depositTo: (x: number, y: number, z: number, layerIdx?: number, feedrate?: number) =>
          emitDepositLine(
            currentNozzlePos[0],
            currentNozzlePos[1],
            currentNozzlePos[2],
            x,
            y,
            z,
            layerIdx ?? 0,
            feedrate
          ),
        depositLine: emitDepositLine,
        depositPolyline: emitDepositPolyline,
        depositRotatedHatch: emitRotatedHatch,
        depositContour: emitContourRing,
        warn: (msg: string) => diagnostics.push({ severity: 'warning', message: String(msg) }),
        error: (msg: string) => diagnostics.push({ severity: 'error', message: String(msg) }),
      };

      const validVarNames = Object.keys(varsMap).filter((k) => /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k));
      const validVarValues = validVarNames.map((k) => varsMap[k]);
      const fn = new Function(
        'ctx',
        'vars',
        'machine',
        ...validVarNames,
        `"use strict";\n${scriptBody}`
      );
      fn(ctx, varsMap, readonlyMachine, ...validVarValues);
    } else {
      // Parametric Pattern Execution Mode
      const pattern = (props.pattern ?? 'contour_infill') as ParametricPatternType;
      const initialAngleDeg = parseFloat(props.initialAngleDeg ?? 0);
      const layerAngleStepDeg = parseFloat(props.layerAngleStepDeg ?? 67);
      const contourPasses = Math.max(0, parseInt(props.contourPasses ?? 1, 10));
      const contourFirst = props.contourFirst !== false;
      const stepoverScale = Math.max(0.1, parseFloat(props.stepoverScale ?? 1.0));
      const flipOddLayers = props.flipOddLayers !== false;

      for (const el of elements) {
        if (exhausted) break;
        if (cursorMode === 'restart_per_element' && advanceOn !== 'fixed_row') {
          activeCursor = startOffset;
        }

        let z = el.baseZ;
        let layerIdx = 0;
        const is1D = el.width < 0.05 || el.length < 0.05;

        while (z <= el.topZ + 1e-6 && !exhausted) {
          const proc = resolveProcessForStep(layerIdx);
          const layerDz = Math.max(0.05, (proc.trackHeight ?? 0.35) * (proc.layerHeight ?? 1));
          const step = Math.max(
            0.15,
            (proc.trackWidth ?? 1.0) * (proc.hatchSpacing ?? 0.3) * stepoverScale
          );

          if (is1D) {
            const forward = !flipOddLayers || layerIdx % 2 === 0;
            if (forward) {
              emitDepositLine(el.minX, el.minY, z, el.maxX, el.maxY, z, layerIdx);
            } else {
              emitDepositLine(el.maxX, el.maxY, z, el.minX, el.minY, z, layerIdx);
            }
          } else if (pattern === 'spiral_in') {
            let x0 = el.minX,
              x1 = el.maxX;
            let y0 = el.minY,
              y1 = el.maxY;
            const pts: [number, number, number][] = [[x0, y0, z]];
            while (x1 - x0 > step * 0.4 && y1 - y0 > step * 0.4) {
              pts.push([x1, y0, z], [x1, y1, z], [x0, y1, z]);
              y0 += step;
              if (y0 >= y1) break;
              pts.push([x0, y0, z]);
              x0 += step;
              x1 -= step;
              y1 -= step;
            }
            emitDepositPolyline(pts, layerIdx);
          } else {
            const emitConts = () => {
              const passes =
                pattern === 'contour_only' ? Math.max(1, contourPasses) : contourPasses;
              for (let c = 0; c < passes; c++) {
                const inset = c * step;
                emitContourRing(
                  el.minX + inset,
                  el.maxX - inset,
                  el.minY + inset,
                  el.maxY - inset,
                  z,
                  layerIdx
                );
              }
            };

            const emitFill = () => {
              if (pattern === 'contour_only') return;
              const coreInset = pattern === 'contour_infill' ? contourPasses * step : 0;
              const baseAngle = initialAngleDeg + layerIdx * layerAngleStepDeg;
              const angle = flipOddLayers && layerIdx % 2 === 1 ? baseAngle + 180 : baseAngle;
              emitRotatedHatch(
                el.minX + coreInset,
                el.maxX - coreInset,
                el.minY + coreInset,
                el.maxY - coreInset,
                z,
                angle,
                step,
                pattern !== 'unidirectional',
                layerIdx
              );
            };

            if (contourFirst) {
              emitConts();
              emitFill();
            } else {
              emitFill();
              emitConts();
            }
          }

          if (el.height <= 0.01) break;
          z += layerDz;
          layerIdx++;
        }

        if (cursorMode === 'continue' && advanceOn === 'per_element') {
          activeCursor++;
        }
      }
    }
  } catch (err: any) {
    diagnostics.push({
      severity: 'error',
      message: `Strategy "${strategyObj.name}" failed: ${err?.message || String(err)}`,
    });
  }

  return {
    segments,
    totalDepositionDistance: Number(totalDeposition.toFixed(2)),
    totalTravelDistance: Number(totalTravel.toFixed(2)),
    layerCount: maxLayerCount,
    trackCount: globalTrackCount,
    diagnostics,
    usedParamRows: Array.from(usedParamRowsSet).sort((a, b) => a - b),
    nextParamRowCursor:
      cursorMode === 'continue' ? objStartCursor + 1 : startOffset,
  };
}

/**
 * Compiles & dry-runs a user script in a tiny sample box so the Strategy Builder modal
 * can report instant syntax/runtime verification before saving.
 */
export function testCompileStrategyScript(
  script: string,
  customVariables: StrategyVariable[]
): { ok: boolean; error?: string; segmentCount?: number } {
  const dummyObj: ProjectObject = {
    id: 'strat-test',
    type: 'manufacturing.strategy',
    name: 'Script Check',
    properties: { mode: 'script' },
    references: {},
    visible: true,
    revision: 1,
    metadata: { customVariables, script },
  };
  const dummyProcess: ProcessState = {
    laserPower: 35,
    scanningSpeed: 600,
    hopper1Rpm: 0.4,
    hopper2Rpm: 0,
    gasFlowRate: 2.5,
    trackWidth: 1.0,
    trackHeight: 0.35,
    hatchSpacing: 0.3,
    layerHeight: 1.0,
  };
  const fakeResolver = {
    config: {
      advanceOn: 'fixed_row',
      cursorMode: 'continue',
      endOfTable: 'loop',
      startRow: 1,
      layersPerRow: 1,
      useCsvLayerCount: true,
      defaults: { ...dummyProcess, trackWidth: 1, trackHeight: 0.35, hatchSpacing: 0.3, layerHeight: 1 },
    },
    resolveAt: () => ({ ok: true, rowNumber: 0, process: dummyProcess }),
  } as unknown as ParameterResolver;

  const res = executeCustomStrategy({
    strategyObj: dummyObj,
    elements: [
      {
        index: 0,
        minX: 2,
        maxX: 10,
        minY: 2,
        maxY: 10,
        baseZ: 5,
        topZ: 5.5,
        centerX: 6,
        centerY: 6,
        width: 8,
        length: 8,
        height: 0.5,
      },
    ],
    substrate: { type: 'substrate.rectangle', width: 65, height: 45, thickness: 5, margin: 2 },
    parameterResolver: fakeResolver,
    machine: {
      id: 'mach-test',
      name: 'Test',
      version: '1.0',
      description: '',
      workspaceOrigin: { reference: 'substrate_bottom_left', x: 0, y: 0, z: 0 },
      safeHeight: 25,
      travelSpeed: 3900,
      gasFlowRate: 2.5,
      powderStabilizationWait: 30,
      toolSizeOffset: 0,
      cooldownIntertracks: '0',
      cooldownInterlayers: '0',
      cooldownInterobjects: '0',
      useCamera: false,
      cameraExposureTime: '25',
      cameraStartDelay: '0',
      cameraSamplingInterval: '0.05',
      components: {
        fumeExtractorIndex: '2',
        argonPurgeIndex: '3',
        hopper1Index: '0',
        argonCarrier1Index: '1',
        hopper2Index: '2',
        argonCarrier2Index: '3',
      },
      rules: [],
    },
  });

  const firstErr = res.diagnostics.find((d) => d.severity === 'error');
  if (firstErr) {
    return { ok: false, error: firstErr.message };
  }
  return { ok: true, segmentCount: res.segments.length };
}
