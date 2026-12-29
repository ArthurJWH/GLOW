import type {
  CSVDataset,
  CSVColumnMapping,
  ProcessState,
  ParameterConfig,
  ProjectObject,
} from '../types';

export const DEFAULT_LEGACY_MAPPING: CSVColumnMapping = {
  laser_power: 'laser_power',
  scanning_speed: 'scanning_speed',
  rpm_1: 'rpm_1',
  rpm_2: 'rpm_2',
  width: 'width',
  height: 'height',
  hatch_spacing: 'hatch_spacing',
  layer_height: 'layer_height',
  layers: 'layers',
};

export const DEFAULT_PARAMETER_CONFIG: ParameterConfig = {
  advanceOn: 'per_element',
  cursorMode: 'continue',
  endOfTable: 'loop',
  startRow: 1,
  layersPerRow: 1,
  useCsvLayerCount: true,
  defaults: {
    laserPower: 37.8,
    scanningSpeed: 650,
    hopper1Rpm: 0.4,
    hopper2Rpm: 0.0,
    gasFlowRate: 2.5,
    trackWidth: 1.0,
    trackHeight: 0.35,
    hatchSpacing: 0.3,
    layerHeight: 1.0,
  },
};

export interface RowResolution {
  ok: boolean;
  process: ProcessState;
  rowNumber: number; // 1-based row number (0 when fallback defaults used)
  csvLayers?: number;
  exhaustedMessage?: string;
}

export function extractParameterConfig(paramObj?: ProjectObject | null): ParameterConfig {
  if (!paramObj) return DEFAULT_PARAMETER_CONFIG;
  const p = paramObj.properties;
  return {
    advanceOn: p.advanceOn ?? DEFAULT_PARAMETER_CONFIG.advanceOn,
    cursorMode: p.cursorMode ?? DEFAULT_PARAMETER_CONFIG.cursorMode,
    endOfTable: p.endOfTable ?? DEFAULT_PARAMETER_CONFIG.endOfTable,
    startRow: Math.max(1, parseInt(p.startRow ?? 1, 10) || 1),
    layersPerRow: Math.max(1, parseInt(p.layersPerRow ?? 1, 10) || 1),
    useCsvLayerCount: p.useCsvLayerCount !== undefined ? Boolean(p.useCsvLayerCount) : true,
    defaults: {
      laserPower: parseFloat(p.defaultLaserPower ?? 37.8),
      scanningSpeed: parseFloat(p.defaultScanningSpeed ?? 650),
      hopper1Rpm: parseFloat(p.defaultHopper1Rpm ?? 0.4),
      hopper2Rpm: parseFloat(p.defaultHopper2Rpm ?? 0.0),
      gasFlowRate: 2.5,
      trackWidth: parseFloat(p.defaultTrackWidth ?? 1.0),
      trackHeight: parseFloat(p.defaultTrackHeight ?? 0.35),
      hatchSpacing: parseFloat(p.defaultHatchSpacing ?? 0.3),
      layerHeight: parseFloat(p.defaultLayerHeight ?? 1.0),
    },
  };
}

/**
 * Resolves process parameters for a specific row index using progression and end-of-table policies.
 */
export class ParameterResolver {
  private dataset: CSVDataset | null;
  public readonly config: ParameterConfig;

  constructor(dataset: CSVDataset | null, config: ParameterConfig = DEFAULT_PARAMETER_CONFIG) {
    this.dataset = dataset;
    this.config = config;
  }

  public static fromObject(paramObj?: ProjectObject | null): ParameterResolver {
    const dataset: CSVDataset | null = (paramObj?.metadata?.dataset as CSVDataset | null) ?? null;
    const config = extractParameterConfig(paramObj);
    return new ParameterResolver(dataset, config);
  }

  public hasData(): boolean {
    return !!this.dataset && this.dataset.rows.length > 0;
  }

  public getRowCount(): number {
    return this.dataset?.rows.length ?? 0;
  }

  public getStartRowOffset(): number {
    const raw = Math.max(0, this.config.startRow - 1);
    const total = this.getRowCount();
    if (total === 0) return 0;
    return raw >= total && this.config.endOfTable === 'loop' ? raw % total : Math.min(raw, total - 1);
  }

  /**
   * Resolves a 0-based row index with end-of-table behavior.
   */
  public resolveAt(rawIndex: number): RowResolution {
    const d = this.config.defaults;
    if (!this.dataset || this.dataset.rows.length === 0) {
      return {
        ok: true,
        rowNumber: 0,
        process: { ...d, paramRowIndex: 0 },
      };
    }

    const total = this.dataset.rows.length;
    let effectiveIdx = rawIndex;

    if (rawIndex >= total) {
      if (this.config.endOfTable === 'stop_and_warn') {
        return {
          ok: false,
          rowNumber: rawIndex + 1,
          process: { ...d, paramRowIndex: rawIndex + 1 },
          exhaustedMessage: `Parameter table "${this.dataset.filename}" exhausted (${total} rows available, requested row ${rawIndex + 1}).`,
        };
      } else if (this.config.endOfTable === 'hold_last') {
        effectiveIdx = total - 1;
      } else {
        // 'loop'
        effectiveIdx = ((rawIndex % total) + total) % total;
      }
    } else if (rawIndex < 0) {
      effectiveIdx = 0;
    }

    const row = this.dataset.rows[effectiveIdx];
    const map = this.dataset.mapping;

    const getNum = (colName?: string, defaultVal: number = 0): number => {
      if (!colName) return defaultVal;
      const val = row[colName];
      if (typeof val === 'number') return isNaN(val) ? defaultVal : val;
      if (typeof val === 'string') {
        const parsed = parseFloat(val);
        return isNaN(parsed) ? defaultVal : parsed;
      }
      return defaultVal;
    };

    let csvLayers: number | undefined;
    if (this.config.useCsvLayerCount && map.layers) {
      const rawLayers = getNum(map.layers, 0);
      if (rawLayers >= 1) {
        csvLayers = Math.floor(rawLayers);
      }
    }

    const rowNumber = effectiveIdx + 1;

    return {
      ok: true,
      rowNumber,
      csvLayers,
      process: {
        laserPower: getNum(map.laser_power, d.laserPower),
        scanningSpeed: getNum(map.scanning_speed, d.scanningSpeed),
        hopper1Rpm: getNum(map.rpm_1, d.hopper1Rpm),
        hopper2Rpm: getNum(map.rpm_2, d.hopper2Rpm),
        gasFlowRate: d.gasFlowRate,
        trackWidth: getNum(map.width, d.trackWidth),
        trackHeight: getNum(map.height, d.trackHeight),
        hatchSpacing: getNum(map.hatch_spacing, d.hatchSpacing),
        layerHeight: getNum(map.layer_height, d.layerHeight),
        paramRowIndex: rowNumber,
      },
    };
  }

  /**
   * Legacy convenience wrapper
   */
  public resolve(index: number): ProcessState {
    return this.resolveAt(index).process;
  }

  public getDefaults(): ProcessState {
    return { ...this.config.defaults, paramRowIndex: 0 };
  }
}
