import type {
  Project,
  MachineRuleEvent,
  MachineProfile,
  MachineCodeRule,
  ProcessState,
} from '../types';
import type { EvaluationContext } from '../machine/templateResolver';
import {
  buildContext,
  resolveTemplate,
  evaluateCondition,
} from '../machine/templateResolver';
import {
  resolveMachineProfileForObject,
  resolveCodeRulesForObject,
} from '../project/projectManager';

export interface GCodeGenerationResult {
  gcode: string;
  lineCount: number;
  warnings: string[];
  errors: string[];
}

function getCooldownValue(rawString: string, cycleIndex: number): string {
  const clean = rawString.trim();
  if (!clean.includes(',')) {
    return clean || '0';
  }
  const parts = clean
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return '0';
  return parts[cycleIndex % parts.length];
}

/**
 * Multi-Object G-Code Generator
 * Resolves each Geometry's parent Substrate (global/local coordinates), Parameter Set,
 * Machine Settings (indices, speeds, camera, cooldowns), and Custom Code Rule Set.
 */
export function generateGCode(
  project: Project,
  selectedGeometryId?: string
): GCodeGenerationResult {
  const warnings: string[] = [];
  const errors: string[] = [];
  const lines: string[] = [];

  const geometries = project.objects.filter(
    (obj) =>
      obj.type.startsWith('geometry.') &&
      obj.visible &&
      (!selectedGeometryId || obj.id === selectedGeometryId)
  );

  if (geometries.length === 0) {
    return {
      gcode: '',
      lineCount: 0,
      warnings: ['No visible geometries found to generate G-code for.'],
      errors: [],
    };
  }

  const primaryMachine = resolveMachineProfileForObject(project, geometries[0]);
  const primaryRules = resolveCodeRulesForObject(project, geometries[0]);

  const gOrigin = project.globalOrigin ?? { x: 0, y: 0, z: 0 };
  const toGlobalGCodeCoords = (
    pt: [number, number, number],
    machine: MachineProfile
  ): [number, number, number] => [
    pt[0] - gOrigin.x + (machine.toolOffsetX ?? 0),
    pt[1] - gOrigin.y + (machine.toolOffsetY ?? 0),
    pt[2] - gOrigin.z + (machine.toolOffsetZ ?? 0),
  ];

  const emitRules = (
    rules: MachineCodeRule[],
    event: MachineRuleEvent,
    ctx: EvaluationContext
  ) => {
    const matching = rules
      .filter((r) => r.enabled && r.event === event)
      .sort((a, b) => a.priority - b.priority);

    for (const rule of matching) {
      if (evaluateCondition(rule.condition, ctx)) {
        const resolved = resolveTemplate(rule.template, ctx);
        if (resolved.trim()) {
          lines.push(resolved);
        }
      }
    }
  };

  const initialProcess: ProcessState = {
    laserPower: 0,
    scanningSpeed: primaryMachine.travelSpeed,
    hopper1Rpm: 0,
    hopper2Rpm: 0,
    gasFlowRate: primaryMachine.gasFlowRate,
  };

  const jobContext = buildContext(primaryMachine, initialProcess, {
    position: { x: 0, y: 0, z: primaryMachine.safeHeight },
  });

  // 1. Job Start Preamble
  emitRules(primaryRules, 'job:start', jobContext);

  let cameraTurnedOn = false;
  if (primaryMachine.useCamera) {
    emitRules(primaryRules, 'camera:on', jobContext);
    cameraTurnedOn = true;
  }

  let lastRpm1 = -1;
  let lastRpm2 = -1;
  let lastMachineId = '';
  let objectIndex = 0;

  for (const geometry of geometries) {
    const toolpath = project.toolpaths[geometry.id];
    if (!toolpath) {
      warnings.push(`Geometry "${geometry.name}" has no toolpath calculated.`);
      continue;
    }

    // Forward any toolpath diagnostics (e.g. out-of-bounds or end-of-table warnings)
    for (const diag of toolpath.diagnostics) {
      if (diag.severity === 'error') {
        errors.push(`${geometry.name}: ${diag.message}`);
      } else if (diag.severity === 'warning') {
        warnings.push(`${geometry.name}: ${diag.message}`);
      }
    }

    if (toolpath.segments.length === 0) {
      continue;
    }

    // Resolve this geometry's parent Machine Setting & Custom Code Rules
    const objMachine: MachineProfile = resolveMachineProfileForObject(project, geometry);
    const objRules: MachineCodeRule[] = resolveCodeRulesForObject(project, geometry);

    if (objMachine.useCamera && !cameraTurnedOn) {
      emitRules(
        objRules.length > 0 ? objRules : primaryRules,
        'camera:on',
        buildContext(objMachine, initialProcess)
      );
      cameraTurnedOn = true;
    }

    objectIndex++;

    // Cooldown between objects
    if (objectIndex > 1) {
      const cooldownVal = getCooldownValue(objMachine.cooldownInterobjects, objectIndex - 2);
      if (parseFloat(cooldownVal) > 0) {
        emitRules(
          objRules,
          'cooldown:object',
          buildContext(objMachine, initialProcess, {
            cooldown: { time: cooldownVal },
          })
        );
      }
    }

    // Object Start Header
    const startGlobal = toGlobalGCodeCoords(toolpath.segments[0].start, objMachine);
    const objContext = buildContext(objMachine, initialProcess, {
      object: { name: geometry.name, index: objectIndex },
      position: { x: startGlobal[0], y: startGlobal[1], z: objMachine.safeHeight + (objMachine.toolOffsetZ ?? 0) },
    });
    emitRules(objRules, 'object:start', objContext);

    let currentLayer = -1;
    let trackInLayer = 0;

    for (let segIdx = 0; segIdx < toolpath.segments.length; segIdx++) {
      const seg = toolpath.segments[segIdx];
      const segStart = toGlobalGCodeCoords(seg.start, objMachine);
      const segEnd = toGlobalGCodeCoords(seg.end, objMachine);

      // Layer change check
      if (seg.layerIndex !== currentLayer) {
        if (currentLayer >= 0) {
          emitRules(
            objRules,
            'layer:end',
            buildContext(objMachine, seg.process, {
              layer: { index: currentLayer, height: segStart[2] },
              object: { name: geometry.name, index: objectIndex },
            })
          );

          const layerCooldownVal = getCooldownValue(objMachine.cooldownInterlayers, currentLayer);
          if (parseFloat(layerCooldownVal) > 0) {
            emitRules(
              objRules,
              'cooldown:layer',
              buildContext(objMachine, seg.process, {
                cooldown: { time: layerCooldownVal },
                layer: { index: currentLayer, height: segStart[2] },
              })
            );
          }
        }
        currentLayer = seg.layerIndex;
        trackInLayer = 0;
        emitRules(
          objRules,
          'layer:start',
          buildContext(objMachine, seg.process, {
            layer: { index: currentLayer, height: segStart[2] },
            object: { name: geometry.name, index: objectIndex },
          })
        );
      }

      // Powder feedrate / machine adjustment check
      if (
        seg.process.hopper1Rpm !== lastRpm1 ||
        seg.process.hopper2Rpm !== lastRpm2 ||
        objMachine.id !== lastMachineId
      ) {
        emitRules(objRules, 'powder:adjust', buildContext(objMachine, seg.process));
        lastRpm1 = seg.process.hopper1Rpm;
        lastRpm2 = seg.process.hopper2Rpm;
        lastMachineId = objMachine.id;
      }

      if (seg.motionType === 'travel') {
        lines.push(
          `G1 X${segEnd[0].toFixed(3)} Y${segEnd[1].toFixed(3)} F${seg.feedrate || objMachine.travelSpeed}`
        );
        lines.push(`G1 Z${segEnd[2].toFixed(3)}`);
      } else {
        trackInLayer++;

        if (trackInLayer > 1) {
          const trackCooldownVal = getCooldownValue(objMachine.cooldownIntertracks, trackInLayer - 2);
          if (parseFloat(trackCooldownVal) > 0) {
            emitRules(
              objRules,
              'cooldown:track',
              buildContext(objMachine, seg.process, {
                cooldown: { time: trackCooldownVal },
                track: { index: seg.trackIndex, isEven: trackInLayer % 2 === 0 },
              })
            );
          }
        }

        const trackContext = buildContext(objMachine, seg.process, {
          object: { name: geometry.name, index: objectIndex },
          layer: { index: currentLayer, height: segStart[2] },
          track: { index: seg.trackIndex, isEven: trackInLayer % 2 === 0 },
          position: { x: segStart[0], y: segStart[1], z: segStart[2], feedrate: seg.feedrate },
        });

        if (objMachine.useCamera) {
          emitRules(objRules, 'camera:start', trackContext);
        }

        emitRules(objRules, 'track:start', trackContext);

        lines.push(
          `G1 X${segEnd[0].toFixed(3)} Y${segEnd[1].toFixed(3)} Z${segEnd[2].toFixed(3)} F${seg.feedrate}`
        );

        emitRules(objRules, 'track:end', trackContext);
      }
    }

    // Close final layer and object
    if (currentLayer >= 0) {
      emitRules(
        objRules,
        'layer:end',
        buildContext(objMachine, initialProcess, {
          layer: { index: currentLayer, height: 0 },
          object: { name: geometry.name, index: objectIndex },
        })
      );
    }

    emitRules(
      objRules,
      'object:end',
      buildContext(objMachine, initialProcess, {
        object: { name: geometry.name, index: objectIndex },
      })
    );
  }

  // End of Job shutdown
  emitRules(primaryRules, 'job:end', jobContext);

  const finalGcode = lines.join('\n');
  return {
    gcode: finalGcode,
    lineCount: lines.length,
    warnings,
    errors,
  };
}
