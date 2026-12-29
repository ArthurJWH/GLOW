/**
 * Core type definitions for G.L.O.W. Web (gloweb)
 */

export type PropertyType =
  | 'number'
  | 'integer'
  | 'boolean'
  | 'string'
  | 'enum'
  | 'vector2'
  | 'vector3'
  | 'color'
  | 'reference';

export interface PropertyOption {
  label: string;
  value: string | number;
}

export interface PropertyDefinition {
  type: PropertyType;
  label: string;
  default: any;
  unit?: string;
  min?: number;
  max?: number;
  step?: number;
  options?: PropertyOption[];
  description?: string;
  group?: string;
  readOnly?: boolean;
  referenceType?: string; // e.g. 'substrate', 'parameters', 'machine', 'code-rules'
  allowNone?: boolean;
}

export type ObjectCategory =
  | 'substrate'
  | 'geometry'
  | 'manufacturing'
  | 'parameters'
  | 'machine';

export interface ObjectReferenceDefinition {
  type: string; // Prefix or exact category match, e.g. 'substrate.', 'parameters.', 'machine.profile', 'machine.code-rules'
  label: string;
  required?: boolean;
  allowNone?: boolean;
  description?: string;
}

export interface ObjectDefinition {
  type: string;
  schemaVersion: string;
  name: string;
  category: ObjectCategory;
  icon: string;
  description: string;
  properties: Record<string, PropertyDefinition>;
  references?: Record<string, ObjectReferenceDefinition>;
  capabilities: string[];
  isGenerated?: boolean;
}

export interface ProjectObject {
  id: string;
  type: string;
  name: string;
  parentId?: string | null;
  properties: Record<string, any>;
  references: Record<string, string>; // e.g. { substrate: 'sub-001', parameters: 'param-001', machine: 'mach-001', codeRules: 'rules-001' }
  visible: boolean;
  revision: number;
  metadata?: Record<string, any>;
}

export type MotionType = 'travel' | 'deposition';

export interface ProcessState {
  laserPower: number; // % or W
  scanningSpeed: number; // mm/min
  hopper1Rpm: number;
  hopper2Rpm: number;
  gasFlowRate: number;
  layerHeight?: number;
  hatchSpacing?: number;
  trackWidth?: number;
  trackHeight?: number;
  paramRowIndex?: number; // 1-based source CSV row index
  custom?: Record<string, any>;
}

export interface ToolpathSegment {
  start: [number, number, number];
  end: [number, number, number];
  motionType: MotionType;
  feedrate: number;
  layerIndex: number;
  trackIndex: number;
  elementIndex?: number;
  process: ProcessState;
  direction?: '+x' | '-x' | '+y' | '-y';
}

export type ToolpathState = 'up_to_date' | 'dirty' | 'computing' | 'error' | 'unconfigured';

export interface ToolpathDiagnostic {
  severity: 'info' | 'warning' | 'error';
  message: string;
}

export interface ToolpathData {
  state: ToolpathState;
  segments: ToolpathSegment[];
  bounds: {
    min: [number, number, number];
    max: [number, number, number];
  };
  totalDepositionDistance: number;
  totalTravelDistance: number;
  layerCount: number;
  trackCount: number;
  estimatedTimeSeconds: number;
  diagnostics: ToolpathDiagnostic[];
  inputFingerprint: string | null;
  calculatedAt?: string;
  nextParamRowCursor?: number; // Cursor left after this geometry finished
  usedParamRows?: number[]; // Unique 1-based CSV rows consumed
}

export type MachineRuleEvent =
  | 'job:start'
  | 'job:end'
  | 'object:start'
  | 'object:end'
  | 'layer:start'
  | 'layer:end'
  | 'track:start'
  | 'track:end'
  | 'powder:adjust'
  | 'cooldown:object'
  | 'cooldown:layer'
  | 'cooldown:track'
  | 'camera:on'
  | 'camera:off'
  | 'camera:start';

export interface MachineCodeRule {
  id: string;
  name: string;
  event: MachineRuleEvent;
  condition?: string;
  template: string;
  priority: number;
  enabled: boolean;
  description?: string;
}

export type WorkspaceOriginReference = 'substrate_bottom_left' | 'substrate_center' | 'custom';

export interface WorkspaceOrigin {
  reference: WorkspaceOriginReference;
  x: number;
  y: number;
  z: number;
}

export interface MachineProfile {
  id: string;
  name: string;
  version: string;
  description: string;
  workspaceOrigin: WorkspaceOrigin;
  safeHeight: number;
  travelSpeed: number;
  gasFlowRate: number;
  powderStabilizationWait: number;
  toolSizeOffset?: number;
  toolOffsetX?: number;
  toolOffsetY?: number;
  toolOffsetZ?: number;
  cooldownIntertracks: string;
  cooldownInterlayers: string;
  cooldownInterobjects: string;
  useCamera: boolean;
  cameraExposureTime: string;
  cameraStartDelay: string;
  cameraSamplingInterval: string;
  components: {
    fumeExtractorIndex: string;
    argonPurgeIndex: string;
    hopper1Index: string;
    argonCarrier1Index: string;
    hopper2Index: string;
    argonCarrier2Index: string;
    [key: string]: string;
  };
  rules: MachineCodeRule[];
}

export type ParameterAdvanceMode =
  | 'per_element'
  | 'per_object'
  | 'per_layer'
  | 'per_track'
  | 'fixed_row';

export type ParameterCursorMode =
  | 'continue'
  | 'restart_per_object'
  | 'restart_per_element';

export type ParameterEndOfTableMode =
  | 'loop'
  | 'hold_last'
  | 'stop_and_warn';

export interface ParameterConfig {
  advanceOn: ParameterAdvanceMode;
  cursorMode: ParameterCursorMode;
  endOfTable: ParameterEndOfTableMode;
  startRow: number; // 1-based
  layersPerRow: number;
  useCsvLayerCount: boolean;
  defaults: {
    laserPower: number;
    scanningSpeed: number;
    hopper1Rpm: number;
    hopper2Rpm: number;
    gasFlowRate: number;
    trackWidth: number;
    trackHeight: number;
    hatchSpacing: number;
    layerHeight: number;
  };
}

export interface CSVColumnMapping {
  laser_power: string;
  scanning_speed: string;
  rpm_1: string;
  rpm_2: string;
  width?: string;
  height?: string;
  hatch_spacing?: string;
  layer_height?: string;
  layers?: string;
}

export interface CSVDataset {
  id: string;
  filename: string;
  headers: string[];
  rows: Record<string, number | string>[];
  mapping: CSVColumnMapping;
  uploadedAt: string;
}

export interface Project {
  schemaVersion: string;
  id: string;
  name: string;
  createdAt: string;
  updatedAt: string;
  globalOrigin: { x: number; y: number; z: number };
  machineVariables?: Record<string, string>; // Global machine hardware indices & user variables
  objects: ProjectObject[];
  // Legacy fallback fields kept optional for backward-compatible project JSON import
  activeMachineProfile?: MachineProfile;
  csvData?: CSVDataset | null;
  toolpaths: Record<string, ToolpathData>; // geometryId -> ToolpathData
  selectedObjectId: string | null;
  selectedObjectIds?: string[]; // Multi-selection (rectangle box select / Ctrl+click)
}

export type StrategyMode = 'parametric' | 'script';

export type ParametricPatternType =
  | 'zigzag'
  | 'unidirectional'
  | 'contour_infill'
  | 'contour_only'
  | 'spiral_in';

export interface StrategyVariable {
  name: string;
  type: 'number' | 'boolean' | 'string';
  value: number | boolean | string;
  description?: string;
}

export interface StrategyMetadata {
  customVariables: StrategyVariable[];
  script: string;
}
