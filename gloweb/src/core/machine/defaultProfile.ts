import type { MachineProfile, MachineCodeRule } from '../types';

export const DEFAULT_MACHINE_VARIABLES: Record<string, string> = {
  fumeExtractorIndex: '2',
  argonPurgeIndex: '3',
  hopper1Index: '0',
  argonCarrier1Index: '1',
  hopper2Index: '2',
  argonCarrier2Index: '3',
};

/**
 * Standard default rules reproducing GLOW's exact machine workflow,
 * with full syntax transparency so users can modify or add new ones.
 */
export const DEFAULT_MACHINE_RULES: MachineCodeRule[] = [
  {
    id: 'rule-preamble',
    name: 'G-Code Header Setup',
    event: 'job:start',
    priority: 10,
    enabled: true,
    template:
      ';====GLOW Web DED G-Code====\nG90 G54 G64 G50 G17 G40 G80 G94 G91.1 G49\nG90 ; absolute coordinates\nG21 ; set units to millimeters\nT11 G43 H11 M6 ; set tool as T11, perform tool change',
    description: 'Initial modal states, coordinate system and tool change',
  },
  {
    id: 'rule-fume-extractor-on',
    name: 'Start Fume Extractor',
    event: 'job:start',
    priority: 20,
    enabled: true,
    template: 'M64 P{components.fumeExtractorIndex} ; start fume extractor',
    description: 'Enables fume extractor extraction',
  },
  {
    id: 'rule-argon-purge-on',
    name: 'Start Argon Purge Gas',
    event: 'job:start',
    priority: 30,
    enabled: true,
    template: 'M64 P{components.argonPurgeIndex} ; start argon purge gas\nG4 P0.001 ; dwell sync',
    description: 'Initial chamber/nozzle purge flow',
  },
  {
    id: 'rule-camera-on',
    name: 'Turn On Camera',
    event: 'camera:on',
    priority: 40,
    enabled: true,
    template: 'M207 (ON_EXP_{camera.exposureTime}) ; turn camera on',
    description: 'Powers on process monitoring camera with configured exposure',
  },
  {
    id: 'rule-laser-on',
    name: 'Power On Laser Generator',
    event: 'job:start',
    priority: 50,
    enabled: true,
    template: 'M201 (EMON) ; turn on the laser\nM201 (SDC 0) ; initialize laser power to 0%',
    description: 'Arms laser emission system',
  },
  {
    id: 'rule-object-start',
    name: 'Object Start Clearance',
    event: 'object:start',
    priority: 10,
    enabled: true,
    template: '\n;===Starting {object.name} {object.index}===\nG1 Z{machine.safeHeight} F{machine.travelSpeed}',
    description: 'Elevates nozzle to safe travel height before traversing to new object',
  },
  {
    id: 'rule-powder-adjust',
    name: 'Adjust Feeder Rates',
    event: 'powder:adjust',
    priority: 20,
    enabled: true,
    template:
      ';===Adjusting deposition rate===\n' +
      'M205 (H_{components.hopper1Index}_V_{process.hopper1Rpm}) ; Feed rate for hopper 1\n' +
      'M205 (H_{components.argonCarrier1Index}_V_{process.gasFlowRate}) ; Carrier gas hopper 1\n' +
      'M205 (H_{components.hopper2Index}_V_{process.hopper2Rpm}) ; Feed rate for hopper 2\n' +
      'M205 (H_{components.argonCarrier2Index}_V_{process.gasFlowRate}) ; Carrier gas hopper 2\n' +
      'G4 P{machine.powderStabilizationWait} ; powder stabilization',
    description: 'Sets hopper RPM and carrier gas flow rates with stabilization dwell',
  },
  {
    id: 'rule-camera-start-track',
    name: 'Camera Record Track',
    event: 'camera:start',
    priority: 10,
    enabled: true,
    template:
      'G4 P0.001\n' +
      'M208 (P_{process.laserPower}_V_{process.scanningSpeed}_layer_{layer.index}_track_{track.index}_delaystart_{camera.startDelay}_interval_{camera.samplingInterval}) ; camera trigger\n' +
      'G4 P0.001',
    description: 'Sends trigger telemetry to process camera before deposition',
  },
  {
    id: 'rule-laser-power-strike',
    name: 'Laser Strike On',
    event: 'track:start',
    priority: 20,
    enabled: true,
    template: 'M201 (SDC {process.laserPower})',
    description: 'Ramps laser to targeted strike percentage',
  },
  {
    id: 'rule-laser-power-off',
    name: 'Laser Strike Off',
    event: 'track:end',
    priority: 10,
    enabled: true,
    template: 'G4 P0.001\nM201 (SDC 0)',
    description: 'Turns laser off after track completes',
  },
  {
    id: 'rule-cooldown-track',
    name: 'Cooldown Inter-Tracks',
    event: 'cooldown:track',
    priority: 20,
    enabled: true,
    template: 'G4 P{cooldown.time} ; cooldown between tracks',
    description: 'Thermal relaxation dwell between adjacent tracks',
  },
  {
    id: 'rule-cooldown-layer',
    name: 'Cooldown Inter-Layers',
    event: 'cooldown:layer',
    priority: 10,
    enabled: true,
    template: '\nG4 P{cooldown.time} ; cooldown between layers',
    description: 'Dwell time between completed height layers',
  },
  {
    id: 'rule-cooldown-object',
    name: 'Cooldown Inter-Objects',
    event: 'cooldown:object',
    priority: 10,
    enabled: true,
    template: '\nG4 P{cooldown.time} ; cooldown between objects',
    description: 'Dwell time before moving to next part',
  },
  {
    id: 'rule-shutdown-camera',
    name: 'Turn Off Camera',
    event: 'job:end',
    priority: 10,
    enabled: true,
    template: 'G4 P0.001\nM207 (OFF) ; turn off camera',
    description: 'Powers down camera at end of build',
  },
  {
    id: 'rule-laser-off',
    name: 'Shut Down Laser',
    event: 'job:end',
    priority: 20,
    enabled: true,
    template: 'M201 (EMOFF) ; turn off the laser',
    description: 'Disables laser power supply',
  },
  {
    id: 'rule-shutdown-gas-extract',
    name: 'Stop Purge Gas & Extractor',
    event: 'job:end',
    priority: 30,
    enabled: true,
    template:
      'M65 P{components.argonPurgeIndex} ; stop Argon purge gas\n' +
      'M65 P{components.fumeExtractorIndex} ; stop fume extractor\n' +
      'M205 (H_{components.hopper1Index}_V_0) ; turn off hopper 1\n' +
      'M205 (H_{components.argonCarrier1Index}_V_0) ; turn off carrier gas 1\n' +
      'M205 (H_{components.hopper2Index}_V_0) ; turn off hopper 2\n' +
      'M205 (H_{components.argonCarrier2Index}_V_0) ; turn off carrier gas 2',
    description: 'Shuts down all powder hoppers, carrier gas, purge and extraction systems',
  },
];

export const DEFAULT_MACHINE_PROFILE: MachineProfile = {
  id: 'profile-default-ded',
  name: 'Standard CNC DED Laser System',
  version: '1.0',
  description: 'Default machine profile with standard M-code laser, powder, and flow commands',
  workspaceOrigin: {
    reference: 'substrate_bottom_left',
    x: 0,
    y: 0,
    z: 0,
  },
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
  useCamera: false,
  cameraExposureTime: '25',
  cameraStartDelay: '0',
  cameraSamplingInterval: '0.05',
  components: {
    fumeExtractorIndex: DEFAULT_MACHINE_VARIABLES.fumeExtractorIndex,
    argonPurgeIndex: DEFAULT_MACHINE_VARIABLES.argonPurgeIndex,
    hopper1Index: DEFAULT_MACHINE_VARIABLES.hopper1Index,
    argonCarrier1Index: DEFAULT_MACHINE_VARIABLES.argonCarrier1Index,
    hopper2Index: DEFAULT_MACHINE_VARIABLES.hopper2Index,
    argonCarrier2Index: DEFAULT_MACHINE_VARIABLES.argonCarrier2Index,
  },
  rules: DEFAULT_MACHINE_RULES,
};
