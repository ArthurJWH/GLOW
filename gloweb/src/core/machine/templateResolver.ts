import type { MachineProfile, ProcessState } from '../types';

export interface EvaluationContext {
  machine: {
    safeHeight: number;
    travelSpeed: number;
    gasFlowRate: number;
    powderStabilizationWait: number;
    toolSizeOffset: number;
    toolOffsetX: number;
    toolOffsetY: number;
    toolOffsetZ: number;
    [key: string]: any;
  };
  components: Record<string, string>;
  globals: Record<string, string>;
  process: ProcessState;
  position?: {
    x: number;
    y: number;
    z: number;
    feedrate?: number;
  };
  layer?: {
    index: number;
    height: number;
  };
  track?: {
    index: number;
    isEven: boolean;
  };
  object?: {
    name: string;
    index: number;
  };
  cooldown?: {
    time: string | number;
  };
  camera?: {
    exposureTime: string;
    startDelay: string;
    samplingInterval: string;
  };
}

/**
 * Resolves template strings like:
 * "M201 (SDC {process.laserPower})"
 * "M64 P{components.fumeExtractorIndex}"
 * "G1 X{position.x} Y{position.y} F{process.scanningSpeed}"
 */
export function resolveTemplate(template: string, ctx: EvaluationContext): string {
  return template.replace(/\{([a-zA-Z0-9_.]+)\}/g, (match, path) => {
    const value = getNestedValue(ctx, path);
    if (value === undefined || value === null) {
      return match; // Keep placeholder if unresolved
    }
    if (typeof value === 'number') {
      // Format cleanly (e.g. up to 4 decimal places, avoiding 0.30000000000000004)
      return Number.isInteger(value) ? value.toString() : parseFloat(value.toFixed(4)).toString();
    }
    return String(value);
  });
}

/**
 * Evaluates optional user condition string (e.g. "layer.index === 0" or "process.laserPower > 30")
 */
export function evaluateCondition(condition: string | undefined, ctx: EvaluationContext): boolean {
  if (!condition || condition.trim() === '') {
    return true; // No condition means always execute
  }

  try {
    // Controlled evaluation with context variables in scope
    const keys = Object.keys(ctx);
    const values = Object.values(ctx);
    const fn = new Function(...keys, `"use strict"; return Boolean(${condition});`);
    return fn(...values);
  } catch (err) {
    console.warn(`Condition evaluation failed for '${condition}':`, err);
    return false;
  }
}

/**
 * Safely resolves dot-path in an object: e.g. "process.laserPower"
 */
function getNestedValue(obj: any, path: string): any {
  const parts = path.split('.');
  let current = obj;
  for (const part of parts) {
    if (current === undefined || current === null) return undefined;
    current = current[part];
  }
  return current;
}

/**
 * Creates evaluation context from machine profile, process state, and positional state
 */
export function buildContext(
  profile: MachineProfile,
  process: ProcessState,
  extras: Partial<EvaluationContext> = {}
): EvaluationContext {
  return {
    machine: {
      safeHeight: profile.safeHeight,
      travelSpeed: profile.travelSpeed,
      gasFlowRate: profile.gasFlowRate,
      powderStabilizationWait: profile.powderStabilizationWait,
      toolSizeOffset: profile.toolSizeOffset ?? 0,
      toolOffsetX: profile.toolOffsetX ?? 0,
      toolOffsetY: profile.toolOffsetY ?? 0,
      toolOffsetZ: profile.toolOffsetZ ?? 0,
      ...profile.components,
    },
    components: profile.components,
    globals: profile.components,
    process: { ...process },
    camera: {
      exposureTime: profile.cameraExposureTime,
      startDelay: profile.cameraStartDelay,
      samplingInterval: profile.cameraSamplingInterval,
    },
    ...extras,
  };
}
