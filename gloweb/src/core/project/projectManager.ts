import type {
  Project,
  ProjectObject,
  ToolpathData,
  MachineProfile,
  MachineCodeRule,
} from '../types';
import { registry } from '../registry';
import { DEFAULT_MACHINE_PROFILE, DEFAULT_MACHINE_RULES, DEFAULT_MACHINE_VARIABLES } from '../machine/defaultProfile';
import { generateToolpath } from '../toolpath/generator';
import { DEFAULT_STRATEGY_SCRIPT, DEFAULT_STRATEGY_VARIABLES } from '../toolpath/strategyEngine';
import { ParameterResolver } from '../parameters/resolver';

export const STANDARD_NAME_REGEX = /^[a-zA-Z0-9 _-]+$/;

export function sanitizeStandardName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9 _-]/g, '');
}
import {
  extractSubstrateDimensions,
  resolveWorkspaceOriginWorld,
  resolveGeometryLayout,
  type SubstrateDimensions,
} from '../geometry/layout';

export function getSubstrateDimensions(substrateObj?: ProjectObject | null): SubstrateDimensions {
  return extractSubstrateDimensions(substrateObj);
}

/**
 * Extracts a full MachineProfile from a 'machine.profile' ProjectObject
 */
export function extractMachineProfile(
  machineObj?: ProjectObject | null,
  rules: MachineCodeRule[] = DEFAULT_MACHINE_RULES,
  globalMachineVariables?: Record<string, string>
): MachineProfile {
  const baseVars: Record<string, string> = {
    ...DEFAULT_MACHINE_VARIABLES,
    ...(globalMachineVariables ?? {}),
  };

  if (!machineObj) {
    return {
      ...DEFAULT_MACHINE_PROFILE,
      components: {
        ...DEFAULT_MACHINE_PROFILE.components,
        ...baseVars,
      },
      rules,
    };
  }

  const p = machineObj.properties;
  const legacyKeys = [
    'fumeExtractorIndex',
    'argonPurgeIndex',
    'hopper1Index',
    'argonCarrier1Index',
    'hopper2Index',
    'argonCarrier2Index',
  ] as const;

  const mergedComponents: Record<string, string> = { ...baseVars };
  for (const key of legacyKeys) {
    // Allow explicit per-object override when it diverges from factory default;
    // otherwise global project.machineVariables takes effect machine-wide.
    const objVal = p[key];
    if (objVal !== undefined && String(objVal) !== DEFAULT_MACHINE_VARIABLES[key]) {
      mergedComponents[key] = String(objVal);
    }
  }

  return {
    id: machineObj.id,
    name: machineObj.name,
    version: '1.0',
    description: 'Machine setting object',
    workspaceOrigin: { reference: 'substrate_bottom_left', x: 0, y: 0, z: 0 },
    safeHeight: parseFloat(p.safeHeight ?? 25),
    travelSpeed: parseFloat(p.travelSpeed ?? 3900),
    gasFlowRate: parseFloat(p.gasFlowRate ?? 2.5),
    powderStabilizationWait: parseFloat(p.powderStabilizationWait ?? 30),
    toolSizeOffset: Math.max(0, parseFloat(p.toolSizeOffset ?? 0)),
    toolOffsetX: parseFloat(p.toolOffsetX ?? 0),
    toolOffsetY: parseFloat(p.toolOffsetY ?? 0),
    toolOffsetZ: parseFloat(p.toolOffsetZ ?? 0),
    cooldownIntertracks: String(p.cooldownIntertracks ?? '0'),
    cooldownInterlayers: String(p.cooldownInterlayers ?? '0'),
    cooldownInterobjects: String(p.cooldownInterobjects ?? '0'),
    useCamera: Boolean(p.useCamera),
    cameraExposureTime: String(p.cameraExposureTime ?? '25'),
    cameraStartDelay: String(p.cameraStartDelay ?? '0'),
    cameraSamplingInterval: String(p.cameraSamplingInterval ?? '0.05'),
    components: mergedComponents as MachineProfile['components'],
    rules,
  };
}

/**
 * Resolves the parent MachineProfile for a geometry object
 */
export function resolveMachineProfileForObject(
  project: Project,
  geomObj?: ProjectObject | null
): MachineProfile {
  const machId = geomObj?.references?.machine;
  const machObj =
    (machId ? project.objects.find((o) => o.id === machId) : undefined) ??
    project.objects.find((o) => o.type === 'machine.profile');

  const rules = resolveCodeRulesForObject(project, geomObj);
  if (machObj) {
    return extractMachineProfile(machObj, rules, project.machineVariables);
  }
  const base = project.activeMachineProfile
    ? { ...project.activeMachineProfile, rules }
    : { ...DEFAULT_MACHINE_PROFILE, rules };
  return {
    ...base,
    components: {
      ...base.components,
      ...(project.machineVariables ?? {}),
    },
  };
}

/**
 * Resolves the parent Custom Code Rules for a geometry object
 */
export function resolveCodeRulesForObject(
  project: Project,
  geomObj?: ProjectObject | null
): MachineCodeRule[] {
  const rulesId = geomObj?.references?.codeRules;
  if (rulesId === 'none') {
    return [];
  }
  const rulesObj =
    (rulesId ? project.objects.find((o) => o.id === rulesId) : undefined) ??
    project.objects.find((o) => o.type === 'machine.code-rules');

  if (rulesObj?.metadata?.rules && Array.isArray(rulesObj.metadata.rules)) {
    return rulesObj.metadata.rules as MachineCodeRule[];
  }
  return project.activeMachineProfile?.rules ?? DEFAULT_MACHINE_RULES;
}

/**
 * Resolves the optional Manufacturing Strategy object assigned to a geometry object
 */
export function resolveStrategyForObject(
  project: Project,
  geomObj?: ProjectObject | null
): ProjectObject | undefined {
  const stratId = geomObj?.references?.strategy;
  if (!stratId || stratId === 'none') return undefined;
  return project.objects.find(
    (o) => o.id === stratId && o.type === 'manufacturing.strategy'
  );
}

/**
 * Resolves the parent Substrate object for a geometry object
 */
export function resolveSubstrateForObject(
  project: Project,
  geomObj?: ProjectObject | null
): ProjectObject | undefined {
  const subId = geomObj?.references?.substrate || geomObj?.parentId;
  return (
    (subId ? project.objects.find((o) => o.id === subId && o.type.startsWith('substrate.')) : undefined) ??
    project.objects.find((o) => o.type.startsWith('substrate.'))
  );
}

/**
 * Resolves the parent Parameter Set object for a geometry object
 */
export function resolveParameterSetForObject(
  project: Project,
  geomObj?: ProjectObject | null
): ProjectObject | undefined {
  const paramId = geomObj?.references?.parameters;
  if (paramId === 'none') return undefined;
  return (
    (paramId ? project.objects.find((o) => o.id === paramId && o.type.startsWith('parameters.')) : undefined) ??
    project.objects.find((o) => o.type.startsWith('parameters.'))
  );
}

/**
 * Creates a fresh default manufacturing project with first-class objects for
 * Substrate, Parameter Set, Machine Setting, Custom Code Rule Set, and initial Geometry.
 */
export function createDefaultProject(): Project {
  const substrateObj: ProjectObject = {
    id: 'sub-001',
    type: 'substrate.rectangle',
    name: 'Substrate 1',
    properties: {
      width: 65,
      height: 45,
      thickness: 5,
      margin: 2,
      globalX: 0,
      globalY: 0,
      globalZ: 0,
      originRef: 'substrate_bottom_left',
      originX: 0,
      originY: 0,
      originZ: 0,
    },
    references: {},
    visible: true,
    revision: 1,
  };

  const paramObj: ProjectObject = {
    id: 'param-001',
    type: 'parameters.csv',
    name: 'Parameter Set 1',
    properties: {
      advanceOn: 'per_element',
      cursorMode: 'continue',
      endOfTable: 'loop',
      startRow: 1,
      layersPerRow: 1,
      useCsvLayerCount: true,
      defaultLaserPower: 37.8,
      defaultScanningSpeed: 650,
      defaultHopper1Rpm: 0.4,
      defaultHopper2Rpm: 0,
      defaultTrackWidth: 1.0,
      defaultTrackHeight: 0.35,
      defaultHatchSpacing: 0.3,
      defaultLayerHeight: 1.0,
    },
    references: {},
    visible: true,
    revision: 1,
    metadata: {
      dataset: null,
    },
  };

  const machineObj: ProjectObject = {
    id: 'mach-001',
    type: 'machine.profile',
    name: 'Machine Setting 1',
    properties: {
      safeHeight: 25,
      travelSpeed: 3900,
      gasFlowRate: 2.5,
      powderStabilizationWait: 30,
      toolSizeOffset: 0,
      toolOffsetX: 0,
      toolOffsetY: 0,
      toolOffsetZ: 0,
      cooldownIntertracks: '0',
      cooldownInterlayers: '0',
      cooldownInterobjects: '0',
      fumeExtractorIndex: '2',
      argonPurgeIndex: '3',
      hopper1Index: '0',
      argonCarrier1Index: '1',
      hopper2Index: '2',
      argonCarrier2Index: '3',
      useCamera: false,
      cameraExposureTime: '25',
      cameraStartDelay: '0',
      cameraSamplingInterval: '0.05',
    },
    references: {},
    visible: true,
    revision: 1,
  };

  const rulesObj: ProjectObject = {
    id: 'rules-001',
    type: 'machine.code-rules',
    name: 'Standard DED Rules',
    properties: {
      description: 'Default GLOW laser, hopper, purge gas, and camera M-code rules',
    },
    references: {},
    visible: true,
    revision: 1,
    metadata: {
      rules: DEFAULT_MACHINE_RULES.map((r) => ({ ...r })),
    },
  };

  const trackObj: ProjectObject = {
    id: 'geom-001',
    type: 'geometry.track',
    name: 'Single Track 1',
    parentId: substrateObj.id,
    properties: {
      length: 10,
      overridePosition: false,
      posX: 2,
      posY: 2,
      posZ: 0,
      count: 10,
      horizontal: false,
      hspacing: 3,
      vspacing: 2,
      strategy: 'strategy.single-track',
    },
    references: {
      substrate: substrateObj.id,
      parameters: paramObj.id,
      machine: machineObj.id,
      codeRules: rulesObj.id,
    },
    visible: true,
    revision: 1,
  };

  const project: Project = {
    schemaVersion: '2.0',
    id: 'project-' + Math.random().toString(36).substring(2, 9),
    name: 'Untitled DED Job',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    globalOrigin: { x: 0, y: 0, z: 0 },
    machineVariables: { ...DEFAULT_MACHINE_VARIABLES },
    objects: [substrateObj, paramObj, machineObj, rulesObj, trackObj],
    toolpaths: {},
    selectedObjectId: trackObj.id,
    selectedObjectIds: [trackObj.id],
  };

  return recalculateAllToolpaths(project);
}

/**
 * Migrates older schemaVersion 1.0 saved projects cleanly into schema 2.0 object-based projects
 */
export function hydrateProject(saved: Project): Project {
  const objects = [...(saved.objects || [])];

  // Ensure parameter set object exists
  let paramObj = objects.find((o) => o.type.startsWith('parameters.'));
  if (!paramObj) {
    const def = createDefaultProject();
    paramObj = def.objects.find((o) => o.type === 'parameters.csv')!;
    if (saved.csvData) {
      paramObj.metadata = { dataset: saved.csvData };
      paramObj.name = sanitizeStandardName(`Parameters ${saved.csvData.filename}`) || 'Parameter Set';
    }
    objects.push(paramObj);
  }

  // Ensure machine setting object exists
  let machObj = objects.find((o) => o.type === 'machine.profile');
  if (!machObj) {
    const legacy = saved.activeMachineProfile ?? DEFAULT_MACHINE_PROFILE;
    machObj = {
      id: 'mach-001',
      type: 'machine.profile',
      name: legacy.name || 'Machine Setting 1',
      properties: {
        safeHeight: legacy.safeHeight,
        travelSpeed: legacy.travelSpeed,
        gasFlowRate: legacy.gasFlowRate,
        powderStabilizationWait: legacy.powderStabilizationWait,
        cooldownIntertracks: legacy.cooldownIntertracks,
        cooldownInterlayers: legacy.cooldownInterlayers,
        cooldownInterobjects: legacy.cooldownInterobjects,
        fumeExtractorIndex: legacy.components.fumeExtractorIndex,
        argonPurgeIndex: legacy.components.argonPurgeIndex,
        hopper1Index: legacy.components.hopper1Index,
        argonCarrier1Index: legacy.components.argonCarrier1Index,
        hopper2Index: legacy.components.hopper2Index,
        argonCarrier2Index: legacy.components.argonCarrier2Index,
        useCamera: legacy.useCamera,
        cameraExposureTime: legacy.cameraExposureTime,
        cameraStartDelay: legacy.cameraStartDelay,
        cameraSamplingInterval: legacy.cameraSamplingInterval,
      },
      references: {},
      visible: true,
      revision: 1,
    };
    objects.push(machObj);
  }

  // Ensure custom code rules object exists
  let rulesObj = objects.find((o) => o.type === 'machine.code-rules');
  if (!rulesObj) {
    const legacyRules = saved.activeMachineProfile?.rules ?? DEFAULT_MACHINE_RULES;
    rulesObj = {
      id: 'rules-001',
      type: 'machine.code-rules',
      name: 'Standard DED Rules',
      properties: { description: 'Migrated machine code ruleset' },
      references: {},
      visible: true,
      revision: 1,
      metadata: { rules: legacyRules },
    };
    objects.push(rulesObj);
  }

  // Migrate substrate origin from legacy activeMachineProfile if missing
  const subObj = objects.find((o) => o.type.startsWith('substrate.'));
  if (subObj && subObj.properties.globalX === undefined) {
    const legacyOrigin = saved.activeMachineProfile?.workspaceOrigin;
    subObj.properties = {
      ...subObj.properties,
      globalX: 0,
      globalY: 0,
      globalZ: 0,
      originRef: legacyOrigin?.reference ?? 'substrate_bottom_left',
      originX: legacyOrigin?.x ?? 0,
      originY: legacyOrigin?.y ?? 0,
      originZ: legacyOrigin?.z ?? 0,
    };
  }

  // Backfill parent references on geometries
  const migratedObjects = objects.map((o) => {
    if (!o.type.startsWith('geometry.')) return o;
    return {
      ...o,
      references: {
        substrate: o.references?.substrate || o.parentId || subObj?.id || 'sub-001',
        parameters: o.references?.parameters || paramObj!.id,
        machine: o.references?.machine || machObj!.id,
        codeRules: o.references?.codeRules || rulesObj!.id,
      },
    };
  });

  const hydratedVars: Record<string, string> = {
    ...DEFAULT_MACHINE_VARIABLES,
    ...(saved.machineVariables ?? {}),
  };

  return recalculateAllToolpaths({
    ...saved,
    schemaVersion: '2.0',
    globalOrigin: saved.globalOrigin ?? { x: 0, y: 0, z: 0 },
    machineVariables: hydratedVars,
    objects: migratedObjects,
    selectedObjectIds:
      saved.selectedObjectIds ??
      (saved.selectedObjectId ? [saved.selectedObjectId] : []),
  });
}

/**
 * Computes a clean, non-overlapping default (posX, posY, posZ) relative to target Substrate's local origin
 */
export function computeSmartDefaultPosition(
  project: Project,
  newType: string,
  targetSubstrateId?: string
): { posX: number; posY: number; posZ: number } {
  const substrateObj =
    (targetSubstrateId
      ? project.objects.find((o) => o.id === targetSubstrateId)
      : undefined) ?? project.objects.find((o) => o.type.startsWith('substrate.'));

  const substrate = extractSubstrateDimensions(substrateObj);
  const originWorld = resolveWorkspaceOriginWorld(substrate);
  const gx = substrate.globalX ?? 0;
  const gy = substrate.globalY ?? 0;

  const existingOnSubstrate = project.objects.filter(
    (o) =>
      o.type.startsWith('geometry.') &&
      (o.references?.substrate === substrateObj?.id || !o.references?.substrate)
  );

  if (existingOnSubstrate.length === 0) {
    if (substrate.type === 'substrate.circle') {
      const r = substrate.radius ?? 25;
      return {
        posX: Math.round((gx + r - 5 - originWorld[0]) * 10) / 10,
        posY: Math.round((gy + r - 5 - originWorld[1]) * 10) / 10,
        posZ: 0,
      };
    }
    return {
      posX: Math.round((gx + substrate.margin - originWorld[0]) * 10) / 10,
      posY: Math.round((gy + substrate.margin - originWorld[1]) * 10) / 10,
      posZ: 0,
    };
  }

  let maxWorldX = gx + substrate.margin;
  for (const g of existingOnSubstrate) {
    const tp = project.toolpaths[g.id];
    if (tp && tp.segments.length > 0 && tp.bounds.max[0] > -Infinity) {
      maxWorldX = Math.max(maxWorldX, tp.bounds.max[0] + 5);
    } else {
      const gwx = originWorld[0] + parseFloat(g.properties.posX ?? 0);
      const len = parseFloat(g.properties.length ?? 5);
      maxWorldX = Math.max(maxWorldX, gwx + len + 5);
    }
  }

  const def = registry.get(newType);
  const defaultLen = parseFloat(def?.properties.length?.default ?? 5);
  const maxAllowedX =
    substrate.type === 'substrate.circle'
      ? gx + (substrate.radius ?? 25) * 2 - substrate.margin - defaultLen
      : gx + (substrate.width ?? 65) - substrate.margin - defaultLen;

  let targetWorldX = maxWorldX;
  let targetWorldY = gy + substrate.margin;

  if (targetWorldX > maxAllowedX) {
    targetWorldX = gx + substrate.margin;
    let maxWorldY = gy + substrate.margin;
    for (const g of existingOnSubstrate) {
      const tp = project.toolpaths[g.id];
      if (tp && tp.segments.length > 0 && tp.bounds.max[1] > -Infinity) {
        maxWorldY = Math.max(maxWorldY, tp.bounds.max[1] + 5);
      }
    }
    const maxAllowedY =
      substrate.type === 'substrate.circle'
        ? gy + (substrate.radius ?? 25) * 2 - substrate.margin - defaultLen
        : gy + (substrate.height ?? 45) - substrate.margin - defaultLen;
    targetWorldY = Math.min(maxWorldY, Math.max(gy + substrate.margin, maxAllowedY));
  }

  return {
    posX: Math.round((targetWorldX - originWorld[0]) * 10) / 10,
    posY: Math.round((targetWorldY - originWorld[1]) * 10) / 10,
    posZ: 0,
  };
}

/**
 * Computes a non-overlapping Global Bed X/Y when adding an additional substrate print bed
 */
export function computeSmartSubstratePosition(project: Project): { globalX: number; globalY: number } {
  const substrates = project.objects.filter((o) => o.type.startsWith('substrate.'));
  if (substrates.length === 0) return { globalX: 0, globalY: 0 };

  let maxRightX = 0;
  for (const s of substrates) {
    const dims = extractSubstrateDimensions(s);
    const gx = dims.globalX ?? 0;
    const width = dims.type === 'substrate.circle' ? (dims.radius ?? 25) * 2 : (dims.width ?? 65);
    maxRightX = Math.max(maxRightX, gx + width);
  }
  return { globalX: Math.round(maxRightX + 15), globalY: 0 };
}

/**
 * Instantiates a new project object from a schema definition, automatically wiring
 * smart defaults, unique names, and parent references.
 */
export function createObjectFromDefinition(
  type: string,
  customName?: string,
  parentId?: string | null,
  project?: Project
): ProjectObject {
  const def = registry.get(type);
  if (!def) {
    throw new Error(`Unknown object definition: ${type}`);
  }

  const defaultProps: Record<string, any> = {};
  for (const [key, propDef] of Object.entries(def.properties)) {
    defaultProps[key] = propDef.default;
  }

  const existingOfType = project ? project.objects.filter((o) => o.type === type).length : 0;
  const existingCategoryCount = project
    ? project.objects.filter((o) => {
        if (type.startsWith('substrate.')) return o.type.startsWith('substrate.');
        if (type.startsWith('parameters.')) return o.type.startsWith('parameters.');
        return o.type === type;
      }).length
    : 0;

  let finalName = customName || def.name;
  const references: Record<string, string> = {};
  let metadata: Record<string, any> | undefined;

  if (type.startsWith('substrate.')) {
    finalName = `${customName || 'Substrate'} ${existingCategoryCount + 1}`;
    if (project && existingCategoryCount > 0) {
      const pos = computeSmartSubstratePosition(project);
      defaultProps.globalX = pos.globalX;
      defaultProps.globalY = pos.globalY;
    }
  } else if (type.startsWith('parameters.')) {
    finalName = `${customName || 'Parameter Set'} ${existingCategoryCount + 1}`;
    metadata = { dataset: null };
  } else if (type === 'machine.profile') {
    finalName = `${customName || 'Machine Setting'} ${existingOfType + 1}`;
  } else if (type === 'machine.code-rules') {
    finalName = `${customName || 'Custom Code Rules'} ${existingOfType + 1}`;
    metadata = { rules: DEFAULT_MACHINE_RULES.map((r) => ({ ...r })) };
  } else if (type === 'manufacturing.strategy') {
    finalName = `${customName || 'Custom Strategy'} ${existingOfType + 1}`;
    metadata = {
      customVariables: DEFAULT_STRATEGY_VARIABLES.map((v) => ({ ...v })),
      script: DEFAULT_STRATEGY_SCRIPT,
    };
  } else if (type.startsWith('geometry.')) {
    finalName = `${customName || def.name} ${existingOfType + 1}`;
    if (project) {
      const subObj =
        (parentId ? project.objects.find((o) => o.id === parentId) : undefined) ??
        project.objects.find((o) => o.type.startsWith('substrate.'));
      const paramObj = project.objects.find((o) => o.type.startsWith('parameters.'));
      const machObj = project.objects.find((o) => o.type === 'machine.profile');
      const rulesObj = project.objects.find((o) => o.type === 'machine.code-rules');

      if (subObj) references.substrate = subObj.id;
      if (paramObj) references.parameters = paramObj.id;
      if (machObj) references.machine = machObj.id;
      if (rulesObj) references.codeRules = rulesObj.id;
      references.strategy = 'none';

      const smartPos = computeSmartDefaultPosition(project, type, subObj?.id);
      defaultProps.posX = smartPos.posX;
      defaultProps.posY = smartPos.posY;
      defaultProps.posZ = smartPos.posZ;
    }
  }

  const prefix = type.startsWith('substrate.')
    ? 'sub-'
    : type.startsWith('parameters.')
    ? 'param-'
    : type === 'machine.profile'
    ? 'mach-'
    : type === 'machine.code-rules'
    ? 'rules-'
    : type === 'manufacturing.strategy'
    ? 'strat-'
    : 'obj-';

  return {
    id: prefix + Math.random().toString(36).substring(2, 9),
    type,
    name: finalName,
    parentId: parentId || references.substrate || null,
    properties: defaultProps,
    references,
    visible: true,
    revision: 1,
    metadata,
  };
}

/**
 * Returns the first placed (posX, posY, posZ) of a geometry relative to its parent Substrate's local origin.
 * Useful for seeding posX/posY when switching from Default Positioning -> Override Position or starting a 3D drag.
 */
export function getCurrentObjectLocalPosition(
  project: Project,
  geomObj: ProjectObject
): { posX: number; posY: number; posZ: number } {
  if (geomObj.properties.overridePosition) {
    return {
      posX: parseFloat(geomObj.properties.posX ?? 0),
      posY: parseFloat(geomObj.properties.posY ?? 0),
      posZ: parseFloat(geomObj.properties.posZ ?? 0),
    };
  }

  const subObj = resolveSubstrateForObject(project, geomObj);
  const subDims = extractSubstrateDimensions(subObj);
  const originWorld = resolveWorkspaceOriginWorld(subDims);
  const layout = resolveGeometryLayout(geomObj, subDims);

  if (layout.positions.length > 0) {
    const first = layout.positions[0];
    return {
      posX: Math.round((first[0] - originWorld[0]) * 100) / 100,
      posY: Math.round((first[1] - originWorld[1]) * 100) / 100,
      posZ: Math.round((first[2] - originWorld[2]) * 100) / 100,
    };
  }

  return {
    posX: parseFloat(geomObj.properties.posX ?? 0),
    posY: parseFloat(geomObj.properties.posY ?? 0),
    posZ: parseFloat(geomObj.properties.posZ ?? 0),
  };
}

/**
 * Recalculates all dependent toolpaths in build order, tracking parameter table row cursors
 * across objects that share a Parameter Set with cursorMode = 'continue'.
 */
export function recalculateAllToolpaths(project: Project): Project {
  const updatedToolpaths: Record<string, ToolpathData> = {};
  const paramCursorMap = new Map<string, number>();

  for (const obj of project.objects) {
    if (!obj.type.startsWith('geometry.')) continue;

    const subObj = resolveSubstrateForObject(project, obj);
    const substrateDims = extractSubstrateDimensions(subObj);

    const paramObj = resolveParameterSetForObject(project, obj);
    const resolver = ParameterResolver.fromObject(paramObj);
    const paramKey = paramObj?.id ?? '__default__';
    const incomingCursor = paramCursorMap.get(paramKey);

    const machProfile = resolveMachineProfileForObject(project, obj);
    const strategyObj = resolveStrategyForObject(project, obj);

    const toolpath = generateToolpath({
      geometry: obj,
      substrate: substrateDims,
      parameterResolver: resolver,
      incomingParamCursor: incomingCursor,
      travelSpeed: machProfile.travelSpeed,
      safeHeight: machProfile.safeHeight,
      gasFlowRate: machProfile.gasFlowRate,
      toolSizeOffset: machProfile.toolSizeOffset,
      strategyObj,
      machineProfile: machProfile,
      globalMachineVariables: project.machineVariables,
    });

    updatedToolpaths[obj.id] = toolpath;

    if (toolpath.nextParamRowCursor !== undefined) {
      paramCursorMap.set(paramKey, toolpath.nextParamRowCursor);
    }
  }

  return {
    ...project,
    toolpaths: updatedToolpaths,
    updatedAt: new Date().toISOString(),
  };
}
