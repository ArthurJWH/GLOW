import { describe, it, expect } from 'vitest';
import { calculateObjectPositions, resolveWorkspaceOriginWorld } from '../src/core/geometry/layout';
import { generateToolpath } from '../src/core/toolpath/generator';
import { ParameterResolver } from '../src/core/parameters/resolver';
import { resolveTemplate, evaluateCondition, buildContext } from '../src/core/machine/templateResolver';
import { DEFAULT_MACHINE_PROFILE } from '../src/core/machine/defaultProfile';
import { generateGCode } from '../src/core/gcode/generator';
import { createDefaultProject, computeSmartDefaultPosition, createObjectFromDefinition, recalculateAllToolpaths, sanitizeStandardName } from '../src/core/project/projectManager';
import { computeMeasurement, evaluateGroupMassAndTime } from '../src/core/evaluate/metrics';
import { testCompileStrategyScript } from '../src/core/toolpath/strategyEngine';
import type { ProjectObject, CSVDataset } from '../src/core/types';

describe('Layout & Packing Engine', () => {
  it('calculates rectangular grid positions within margins', () => {
    const substrate = {
      type: 'substrate.rectangle' as const,
      width: 65,
      height: 45,
      thickness: 5,
      margin: 2,
    };
    const footprint = {
      hlength: 10,
      vlength: 10,
      hdistance: 3,
      vdistance: 2,
      count: 12,
    };

    const res = calculateObjectPositions(substrate, footprint);
    expect(res.success).toBe(true);
    expect(res.positions.length).toBe(12);
    // Usable width: 61, cellWidth: 13 -> 4 cols. Rows: ceil(12/4) = 3 rows.
    expect(res.cols).toBe(4);
    expect(res.rows).toBe(3);

    // Verify first position starts at margin on top surface (z = thickness = 5)
    expect(res.positions[0]).toEqual([2, 2, 5]);
  });

  it('rejects footprint when dimensions exceed rectangular substrate', () => {
    const substrate = {
      type: 'substrate.rectangle' as const,
      width: 50,
      height: 50,
      thickness: 5,
      margin: 2,
    };
    const footprint = {
      hlength: 20,
      vlength: 20,
      hdistance: 5,
      vdistance: 5,
      count: 20,
    };

    const res = calculateObjectPositions(substrate, footprint);
    expect(res.success).toBe(false);
    expect(res.errorMessage).toContain('Cannot fit 20 objects');
  });

  it('packs objects inside circular substrate disk with centered default layout', () => {
    const substrate = {
      type: 'substrate.circle' as const,
      radius: 25,
      thickness: 6,
      margin: 2,
    };
    const footprint = {
      hlength: 5,
      vlength: 5,
      hdistance: 2,
      vdistance: 2,
      count: 9,
    };

    const res = calculateObjectPositions(substrate, footprint);
    expect(res.success).toBe(true);
    expect(res.positions.length).toBe(9);
    // All 4 corners of every packed object must fit cleanly inside safe circle (R - margin = 23 around center (25, 25))
    const safeR2 = (25 - 2) ** 2 + 1e-6;
    for (const [x, y, z] of res.positions) {
      expect(z).toBe(6);
      const corners: [number, number][] = [
        [x, y],
        [x + footprint.hlength, y],
        [x, y + footprint.vlength],
        [x + footprint.hlength, y + footprint.vlength],
      ];
      for (const [cx, cy] of corners) {
        expect((cx - 25) ** 2 + (cy - 25) ** 2).toBeLessThanOrEqual(safeR2);
      }
    }
  });
});

describe('Toolpath Generator Engine', () => {
  const substrate = {
    type: 'substrate.rectangle' as const,
    width: 65,
    height: 45,
    thickness: 5,
    margin: 2,
  };
  const resolver = new ParameterResolver(null);

  it('generates Single Track toolpath with 1 layer per object', () => {
    const trackObj: ProjectObject = {
      id: 'geom-1',
      type: 'geometry.track',
      name: 'Single Track',
      properties: {
        length: 10,
        count: 5,
        horizontal: false,
        hspacing: 3,
        vspacing: 2,
      },
      references: {},
      visible: true,
      revision: 1,
    };

    const toolpath = generateToolpath({
      geometry: trackObj,
      substrate,
      parameterResolver: resolver,
    });

    expect(toolpath.state).toBe('up_to_date');
    expect(toolpath.layerCount).toBe(1);
    expect(toolpath.trackCount).toBe(5);
    const depSegments = toolpath.segments.filter((s) => s.motionType === 'deposition');
    expect(depSegments.length).toBe(5);
    // Vertical track length is 10 mm
    expect(depSegments[0].end[1] - depSegments[0].start[1]).toBe(10);
  });

  it('generates Thin Wall with alternating bi-directional layers', () => {
    const wallObj: ProjectObject = {
      id: 'geom-2',
      type: 'geometry.wall',
      name: 'Thin Wall',
      properties: {
        length: 10,
        height: 1.05, // With trackHeight=0.35, 1.05mm should yield ~4 layers (0, 0.35, 0.7, 1.05)
        count: 1,
        horizontal: false,
        hspacing: 3,
        vspacing: 2,
      },
      references: {},
      visible: true,
      revision: 1,
    };

    const toolpath = generateToolpath({
      geometry: wallObj,
      substrate,
      parameterResolver: resolver,
    });

    expect(toolpath.layerCount).toBeGreaterThanOrEqual(3);
    const depSegments = toolpath.segments.filter((s) => s.motionType === 'deposition');
    // First layer should strike +y, second layer -y (alternating!)
    expect(depSegments[0].direction).toBe('+y');
    expect(depSegments[1].direction).toBe('-y');
    expect(depSegments[2].direction).toBe('+y');
  });

  it('generates Cube with cross-hatch zigzag and 90-degree layer rotation', () => {
    const cubeObj: ProjectObject = {
      id: 'geom-3',
      type: 'geometry.cube',
      name: 'Cube',
      properties: {
        length: 5,
        height: 0.7,
        count: 1,
        horizontal: false,
        hspacing: 5,
        vspacing: 5,
      },
      references: {},
      visible: true,
      revision: 1,
    };

    const toolpath = generateToolpath({
      geometry: cubeObj,
      substrate,
      parameterResolver: resolver,
    });

    expect(toolpath.layerCount).toBeGreaterThanOrEqual(2);
    const layer0Segments = toolpath.segments.filter(
      (s) => s.motionType === 'deposition' && s.layerIndex === 0
    );
    const layer1Segments = toolpath.segments.filter(
      (s) => s.motionType === 'deposition' && s.layerIndex === 1
    );

    // Layer 0 is vertical (+y/-y), Layer 1 rotates 90 degrees (+x/-x)
    expect(layer0Segments[0].direction).toMatch(/[+-]y/);
    expect(layer1Segments[0].direction).toMatch(/[+-]x/);
  });
});

describe('User-Defined Machine Code & Syntax Template Engine', () => {
  const profile = { ...DEFAULT_MACHINE_PROFILE };
  const process = {
    laserPower: 45.5,
    scanningSpeed: 600,
    hopper1Rpm: 1.2,
    hopper2Rpm: 0.0,
    gasFlowRate: 3.0,
  };

  it('resolves custom placeholders correctly', () => {
    const ctx = buildContext(profile, process, {
      layer: { index: 2, height: 0.7 },
      track: { index: 5, isEven: false },
      position: { x: 12.5, y: 14.2, z: 0.7 },
    });

    const template = 'M201 (SDC {process.laserPower}) ; power at X={position.x} Y={position.y} L={layer.index}';
    const resolved = resolveTemplate(template, ctx);

    expect(resolved).toBe('M201 (SDC 45.5) ; power at X=12.5 Y=14.2 L=2');
  });

  it('evaluates user-defined JavaScript condition logic', () => {
    const ctx = buildContext(profile, process, {
      layer: { index: 0, height: 0 },
      track: { index: 0, isEven: true },
    });

    expect(evaluateCondition('layer.index === 0', ctx)).toBe(true);
    expect(evaluateCondition('layer.index > 0', ctx)).toBe(false);
    expect(evaluateCondition('process.laserPower > 40', ctx)).toBe(true);
    expect(evaluateCondition('process.hopper1Rpm > 2.0', ctx)).toBe(false);
  });
});

describe('G-Code Generation Integration', () => {
  it('generates complete G-code including setup, striking, cooldowns, and shutdown', () => {
    const project = createDefaultProject();
    const result = generateGCode(project);

    expect(result.errors.length).toBe(0);
    expect(result.gcode).toContain('G90 G54 G64');
    expect(result.gcode).toContain('M64 P2 ; start fume extractor');
    expect(result.gcode).toContain('M64 P3 ; start argon purge gas');
    expect(result.gcode).toContain('M201 (EMON) ; turn on the laser');
    expect(result.gcode).toContain('M201 (SDC 37.8)');
    expect(result.gcode).toContain('M201 (EMOFF) ; turn off the laser');
    expect(result.lineCount).toBeGreaterThan(50);
  });

  it('transforms G-Code coordinates relative to Global Origin and Substrate Local Origin', () => {
    const project = createDefaultProject();
    const sub = project.objects.find((o) => o.type.startsWith('substrate.'))!;
    const geom = project.objects.find((o) => o.type.startsWith('geometry.'))!;

    // Substrate local origin at center (32.5, 22.5, 0)
    sub.properties.originRef = 'substrate_center';
    // Global origin also at (32.5, 22.5, 0)
    project.globalOrigin = { x: 32.5, y: 22.5, z: 0 };

    // Place a single track at (-5, -5, 0) relative to substrate center -> world (27.5, 17.5, 5)
    geom.properties.overridePosition = true;
    geom.properties.posX = -5;
    geom.properties.posY = -5;
    geom.properties.count = 1;

    const updated = recalculateAllToolpaths(project);
    const result = generateGCode(updated);
    expect(result.errors.length).toBe(0);
    // Substrate sits above ground (thickness = 5), so with globalOrigin.z = 0, top surface is Z5.000
    expect(result.gcode).toContain('X-5.000 Y-5.000 F3900');
    expect(result.gcode).toContain('G1 Z5.000');
    expect(result.gcode).toContain('X-5.000 Y5.000 Z5.000');
  });

  it('supports multiple substrates, per-object Machine Settings, and per-object Custom Code Rules', () => {
    let project = createDefaultProject();

    // Add a second rectangular substrate at Global X = 80 with a taller thickness (8mm)
    const sub2 = createObjectFromDefinition('substrate.rectangle', 'Right Bed', null, project);
    sub2.properties.globalX = 80;
    sub2.properties.globalY = 0;
    sub2.properties.thickness = 8;

    // Add a second Machine Setting with different hopper1Index & camera enabled
    const mach2 = createObjectFromDefinition('machine.profile', 'Head 2', null, project);
    mach2.properties.hopper1Index = '7';
    mach2.properties.useCamera = true;

    // Add a custom Code Rule Set with an extra M300 probe command
    const rules2 = createObjectFromDefinition('machine.code-rules', 'Probe Rules', null, project);
    rules2.metadata = {
      rules: [
        {
          id: 'custom-probe',
          name: 'Probe Before Object',
          event: 'object:start',
          priority: 5,
          enabled: true,
          template: 'M300 (PROBE_{object.name})',
        },
        {
          id: 'laser-strike',
          name: 'Laser On',
          event: 'track:start',
          priority: 10,
          enabled: true,
          template: 'M201 (SDC {process.laserPower})',
        },
        {
          id: 'powder-adj',
          name: 'Powder',
          event: 'powder:adjust',
          priority: 10,
          enabled: true,
          template: 'M205 (H_{components.hopper1Index}_V_{process.hopper1Rpm})',
        },
      ],
    };

    project.objects.push(sub2, mach2, rules2);

    // Add Geometry 2 attached to sub2, mach2, rules2
    const track2 = createObjectFromDefinition('geometry.track', 'Track On Bed 2', sub2.id, project);
    track2.properties.overridePosition = true;
    track2.properties.posX = 2;
    track2.properties.posY = 2;
    track2.properties.count = 1;
    track2.references = {
      substrate: sub2.id,
      parameters: 'param-001',
      machine: mach2.id,
      codeRules: rules2.id,
    };

    project.objects.push(track2);
    project = recalculateAllToolpaths(project);

    const gcodeRes = generateGCode(project);
    expect(gcodeRes.errors.length).toBe(0);
    // Track 2 sits on sub2 (X=80, thickness=8) at local (2, 2) -> Global (82, 2, 8)
    expect(gcodeRes.gcode).toContain('G1 X82.000 Y2.000 F3900');
    expect(gcodeRes.gcode).toContain('G1 Z8.000');
    expect(gcodeRes.gcode).toContain('X82.000 Y12.000 Z8.000');
    // Track 2 uses rules2 custom M300 & mach2 hopper1Index=7
    expect(gcodeRes.gcode).toContain('M300 (PROBE_Track On Bed 2 2)');
    expect(gcodeRes.gcode).toContain('M205 (H_7_V_0.4)');
    // Track 1 (using Standard DED Rules) does NOT emit M300
    expect(gcodeRes.gcode).not.toContain('M300 (PROBE_Single Track 1)');
  });
});

describe('Versatile Parameter Table Progression Engine', () => {
  const sampleDataset: CSVDataset = {
    id: 'csv-test',
    filename: 'test.csv',
    headers: ['laser_power', 'scanning_speed', 'rpm_1'],
    rows: [
      { laser_power: 10, scanning_speed: 500, rpm_1: 0.4 },
      { laser_power: 20, scanning_speed: 600, rpm_1: 0.5 },
      { laser_power: 30, scanning_speed: 700, rpm_1: 0.6 },
    ],
    mapping: {
      laser_power: 'laser_power',
      scanning_speed: 'scanning_speed',
      rpm_1: 'rpm_1',
      rpm_2: '',
    },
    uploadedAt: '2026-01-01',
  };

  it('continues row cursor across multiple objects sharing the same Parameter Set', () => {
    let project = createDefaultProject();
    const paramObj = project.objects.find((o) => o.type.startsWith('parameters.'))!;
    paramObj.metadata = { dataset: sampleDataset };
    paramObj.properties.advanceOn = 'per_element';
    paramObj.properties.cursorMode = 'continue';

    const track1 = project.objects.find((o) => o.type === 'geometry.track')!;
    track1.properties.count = 2; // Consumes rows 1 & 2 (power 10, 20)

    const track2 = createObjectFromDefinition('geometry.track', 'Track 2', 'sub-001', project);
    track2.properties.count = 1; // Should continue at row 3 (power 30)!
    track2.properties.overridePosition = true;
    track2.properties.posX = 20;
    track2.properties.posY = 2;
    project.objects.push(track2);

    project = recalculateAllToolpaths(project);

    expect(project.toolpaths[track1.id].usedParamRows).toEqual([1, 2]);
    expect(project.toolpaths[track2.id].usedParamRows).toEqual([3]);
  });

  it('supports Functionally Graded per_layer with restart_per_element vs continue', () => {
    let project = createDefaultProject();
    const paramObj = project.objects.find((o) => o.type.startsWith('parameters.'))!;
    paramObj.metadata = { dataset: sampleDataset };
    paramObj.properties.advanceOn = 'per_layer';
    paramObj.properties.cursorMode = 'restart_per_element';

    // Replace geometry with a 2-element Thin Wall of ~3 layers (height=0.7, trackHeight=0.35 -> layers 0, 0.35, 0.7)
    project.objects = project.objects.filter((o) => !o.type.startsWith('geometry.'));
    const wall = createObjectFromDefinition('geometry.wall', 'FGM Wall', 'sub-001', project);
    wall.properties.count = 2;
    wall.properties.height = 0.7;
    wall.properties.overridePosition = true;
    wall.properties.posX = 2;
    wall.properties.posY = 2;
    project.objects.push(wall);

    // Mode A: restart_per_element -> both Element 0 and Element 1 use rows 1, 2, 3!
    let resA = recalculateAllToolpaths(project);
    const segsA = resA.toolpaths[wall.id].segments.filter((s) => s.motionType === 'deposition');
    expect(segsA.filter((s) => s.elementIndex === 0).map((s) => s.process.laserPower)).toEqual([10, 20, 30]);
    expect(segsA.filter((s) => s.elementIndex === 1).map((s) => s.process.laserPower)).toEqual([10, 20, 30]);

    // Mode B: continue across elements + loop -> Element 0 uses 10,20,30; Element 1 loops 10,20,30 (or continues from row 4 -> loops to 1)
    paramObj.properties.cursorMode = 'continue';
    paramObj.properties.endOfTable = 'loop';
    let resB = recalculateAllToolpaths(project);
    expect(resB.toolpaths[wall.id].usedParamRows).toEqual([1, 2, 3]);
  });

  it('stops and emits a warning when endOfTable is set to stop_and_warn', () => {
    let project = createDefaultProject();
    const paramObj = project.objects.find((o) => o.type.startsWith('parameters.'))!;
    paramObj.metadata = { dataset: sampleDataset }; // 3 rows
    paramObj.properties.advanceOn = 'per_element';
    paramObj.properties.endOfTable = 'stop_and_warn';

    const track1 = project.objects.find((o) => o.type === 'geometry.track')!;
    track1.properties.count = 5; // Needs 5 rows, only 3 exist!

    project = recalculateAllToolpaths(project);
    const tp = project.toolpaths[track1.id];

    expect(tp.trackCount).toBe(3); // Stopped cleanly after row 3!
    expect(tp.diagnostics.some((d) => d.severity === 'warning' && d.message.includes('exhausted'))).toBe(true);
  });
});

describe('Workspace Origin & Smart Non-Overlapping Placement', () => {
  it('resolves substrate_center and custom origin offsets above ground cleanly', () => {
    const rect = { type: 'substrate.rectangle' as const, width: 100, height: 60, thickness: 5, margin: 2 };
    expect(resolveWorkspaceOriginWorld(rect, { reference: 'substrate_center', x: 5, y: -5, z: 1 })).toEqual([
      55, 25, 6,
    ]);

    const circ = { type: 'substrate.circle' as const, radius: 30, thickness: 8, margin: 2 };
    expect(resolveWorkspaceOriginWorld(circ, { reference: 'substrate_center', x: 0, y: 0, z: 0 })).toEqual([
      30, 30, 8,
    ]);
  });

  it('rejects explicit object positions outside printable substrate margin', () => {
    const substrate = { type: 'substrate.rectangle' as const, width: 65, height: 45, thickness: 5, margin: 2 };
    const res = calculateObjectPositions(
      substrate,
      { hlength: 10, vlength: 10, hdistance: 2, vdistance: 2, count: 1, posX: 60, posY: 10 },
      { reference: 'substrate_bottom_left', x: 0, y: 0, z: 0 }
    );
    expect(res.success).toBe(false);
    expect(res.errorMessage).toContain('exceeds right substrate boundary');
  });

  it('uses auto-packing by default (overridePosition=false) unless overridePosition is enabled', () => {
    let project = createDefaultProject();
    // Change substrate to circular radius 30 and switch default track to overridePosition = false with count = 4
    const sub = project.objects.find((o) => o.type.startsWith('substrate.'))!;
    sub.type = 'substrate.circle';
    sub.properties = { radius: 30, thickness: 4, margin: 2, globalX: 0, globalY: 0, globalZ: 0, originRef: 'substrate_bottom_left', originX: 0, originY: 0, originZ: 0 };

    const track = project.objects.find((o) => o.type === 'geometry.track')!;
    track.properties.count = 4;
    track.properties.length = 10;
    track.properties.overridePosition = false;
    track.properties.posX = 999; // Ignored while overridePosition is false!

    project = recalculateAllToolpaths(project);
    const tp = project.toolpaths[track.id];
    expect(tp.state).toBe('up_to_date');
    expect(tp.diagnostics.length).toBe(0);
    // Auto-packed on circular top at Z = 4
    const firstDep = tp.segments.find((s) => s.motionType === 'deposition')!;
    expect(firstDep.start[2]).toBe(4);
    expect(firstDep.start[0]).toBeLessThan(60);
  });

  it('computes non-overlapping default positions for newly added objects', () => {
    const project = createDefaultProject();
    const pos = computeSmartDefaultPosition(project, 'geometry.cube');
    // Default project has 10 tracks spanning X from 2 to 2 + 9*3 = 29, so next part should sit past X=29
    expect(pos.posX).toBeGreaterThan(29);
    expect(pos.posY).toBe(2);
    expect(pos.posZ).toBe(0);
  });
});

describe('Global Machine Indices & Evaluate Tools', () => {
  it('propagates user-defined global machine variables into G-Code rules', () => {
    let project = createDefaultProject();
    project.machineVariables = {
      ...(project.machineVariables ?? {}),
      shieldGasIndex: '9',
    };

    const rulesObj = project.objects.find((o) => o.type === 'machine.code-rules')!;
    const existingRules = (rulesObj.metadata?.rules as any[]) ?? [];
    rulesObj.metadata = {
      rules: [
        ...existingRules,
        {
          id: 'custom-shield-gas',
          name: 'Shield Gas Global Variable',
          event: 'job:start',
          priority: 25,
          enabled: true,
          template: 'M64 P{components.shieldGasIndex} ; global shield {globals.shieldGasIndex}',
        },
      ],
    };

    project = recalculateAllToolpaths(project);
    const gcode = generateGCode(project);
    expect(gcode.errors.length).toBe(0);
    expect(gcode.gcode).toContain('M64 P9 ; global shield 9');
  });

  it('computes 3D point/line/surface distances and angles accurately', () => {
    const ptToPt = computeMeasurement(
      { kind: 'point', label: 'A', point: [0, 0, 5] },
      { kind: 'point', label: 'B', point: [3, 4, 5] }
    );
    expect(ptToPt.distance3d).toBe(5);
    expect(ptToPt.dx).toBe(3);
    expect(ptToPt.dy).toBe(4);
    expect(ptToPt.dz).toBe(0);

    const ptToSurf = computeMeasurement(
      { kind: 'point', label: 'P', point: [10, 10, 12] },
      { kind: 'surface', label: 'Bed', point: [0, 0, 5], normal: [0, 0, 1] }
    );
    expect(ptToSurf.normalDistance).toBe(7);

    const surfToSurf = computeMeasurement(
      { kind: 'surface', label: 'S1', point: [0, 0, 5], normal: [0, 0, 1] },
      { kind: 'surface', label: 'S2', point: [20, 10, 9], normal: [0, 0, 1] }
    );
    expect(surfToSurf.angleDegrees).toBe(0);
    expect(surfToSurf.normalDistance).toBe(4);
  });

  it('evaluates group mass, volume, center of mass, and build time breakdown', () => {
    let project = createDefaultProject();
    const cube = createObjectFromDefinition('geometry.cube', 'Test Cube', 'sub-001', project);
    cube.properties.overridePosition = true;
    cube.properties.posX = 40;
    cube.properties.posY = 5;
    cube.properties.count = 1;
    project.objects.push(cube);
    project = recalculateAllToolpaths(project);

    const track = project.objects.find((o) => o.type === 'geometry.track')!;
    const evalSummary = evaluateGroupMassAndTime(project, [track.id, cube.id], 4.43);

    expect(evalSummary.componentCount).toBe(2);
    expect(evalSummary.totalDepositedMassGrams).toBeGreaterThan(0);
    expect(evalSummary.totalBuildSeconds).toBeGreaterThan(evalSummary.totalDepositionSeconds);
    expect(evalSummary.centerOfMass[2]).toBeGreaterThan(5); // Sits above substrate top Z=5
  });

  it('applies machine toolSizeOffset inset and XYZ tool offsets in toolpath and G-Code', () => {
    let project = createDefaultProject();
    const machObj = project.objects.find((o) => o.type === 'machine.profile')!;
    machObj.properties.toolSizeOffset = 2; // D/2 = 1 mm inset from each side
    machObj.properties.toolOffsetX = 1.5;
    machObj.properties.toolOffsetY = -0.5;
    machObj.properties.toolOffsetZ = 0.25;

    const trackObj = project.objects.find((o) => o.type === 'geometry.track')!;
    trackObj.properties.count = 1;
    trackObj.properties.length = 10;
    trackObj.properties.overridePosition = true;
    trackObj.properties.posX = 2;
    trackObj.properties.posY = 2;

    project = recalculateAllToolpaths(project);
    const tp = project.toolpaths[trackObj.id];
    const dep = tp.segments.find((s) => s.motionType === 'deposition')!;

    // Track length 10 inset by 1 mm at both ends -> Y from 2+1=3 to 12-1=11 (length 8 mm)
    expect(dep.start[1]).toBeCloseTo(3, 4);
    expect(dep.end[1]).toBeCloseTo(11, 4);
    expect(tp.totalDepositionDistance).toBeCloseTo(8, 4);

    const gcode = generateGCode(project);
    expect(gcode.errors.length).toBe(0);
    // Tool offsets applied: X = 2 + 1.5 = 3.500, Y_end = 11 - 0.5 = 10.500, Z = 5 + 0.25 = 5.250
    expect(gcode.gcode).toContain('G1 X3.500 Y10.500 Z5.250');
  });
});

describe('Hybrid Custom Manufacturing Strategies & Standard Naming', () => {
  it('executes Parametric Contour + Rotated Hatch strategy on assigned Cube', () => {
    let project = createDefaultProject();
    const strat = createObjectFromDefinition('manufacturing.strategy', 'Rotated Hatch 45', null, project);
    strat.properties.mode = 'parametric';
    strat.properties.pattern = 'contour_infill';
    strat.properties.initialAngleDeg = 45;
    strat.properties.layerAngleStepDeg = 45;
    strat.properties.contourPasses = 1;
    project.objects.push(strat);

    const cube = createObjectFromDefinition('geometry.cube', 'Part 1', 'sub-001', project);
    cube.properties.length = 6;
    cube.properties.height = 0.7;
    cube.properties.overridePosition = true;
    cube.properties.posX = 35;
    cube.properties.posY = 5;
    cube.references.strategy = strat.id;
    project.objects.push(cube);

    project = recalculateAllToolpaths(project);
    const tp = project.toolpaths[cube.id];
    expect(tp.state).toBe('up_to_date');
    expect(tp.layerCount).toBeGreaterThanOrEqual(2);
    expect(tp.totalDepositionDistance).toBeGreaterThan(20);
  });

  it('executes Custom Script Kernel using strategy custom variables and read-only global machine constants', () => {
    let project = createDefaultProject();
    const strat = createObjectFromDefinition('manufacturing.strategy', 'Wave Strategy', null, project);
    strat.properties.mode = 'script';
    strat.metadata = {
      customVariables: [
        { name: 'waveAmplitude', type: 'number', value: 2.0 },
        { name: 'segmentsCount', type: 'number', value: 10 },
      ],
      script: `
        const amp = vars.waveAmplitude;
        const n = vars.segmentsCount;
        // Global machine.safeHeight is accessible read-only
        if (machine.safeHeight <= 0) throw new Error('Invalid global machine');
        for (const el of ctx.elements) {
          const pts = [];
          for (let i = 0; i <= n; i++) {
            const t = i / n;
            pts.push([el.centerX + amp * Math.sin(t * Math.PI * 2), el.minY + t * el.length, el.baseZ]);
          }
          ctx.depositPolyline(pts, 0);
        }
      `,
    };
    project.objects.push(strat);

    const track = project.objects.find((o) => o.type === 'geometry.track')!;
    track.properties.count = 1;
    track.properties.length = 10;
    track.references.strategy = strat.id;

    project = recalculateAllToolpaths(project);
    const tp = project.toolpaths[track.id];
    expect(tp.state).toBe('up_to_date');
    const deps = tp.segments.filter((s) => s.motionType === 'deposition');
    expect(deps.length).toBe(10);
    // Wave deviates laterally in X beyond straight line because amp = 2.0
    const xSpread = Math.max(...deps.map((s) => s.end[0])) - Math.min(...deps.map((s) => s.end[0]));
    expect(xSpread).toBeGreaterThan(3.0);
  });

  it('catches runaway or non-finite custom scripts safely during dry-run', () => {
    const infiniteRes = testCompileStrategyScript(
      `while (true) { ctx.depositLine(0,0,5, 1,1,5, 0); }`,
      []
    );
    expect(infiniteRes.ok).toBe(false);
    expect(infiniteRes.error).toContain('maximum segment budget');

    const nanRes = testCompileStrategyScript(
      `ctx.depositLine(NaN, 0, 5, 10, 0, 5, 0);`,
      []
    );
    expect(nanRes.ok).toBe(false);
    expect(nanRes.error).toContain('non-finite coordinate');
  });

  it('sanitizes object names to standard alphanumeric, space, underscore, and hyphen characters', () => {
    expect(sanitizeStandardName('Track_01-Main')).toBe('Track_01-Main');
    expect(sanitizeStandardName('Part@#$% Name!*(1)')).toBe('Part Name1');
  });
});
