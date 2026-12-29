import type { Project } from '../types';
import {
  computeGeometryFootprint,
  extractSubstrateDimensions,
  resolveGeometryLayout,
} from '../geometry/layout';
import {
  resolveMachineProfileForObject,
  resolveParameterSetForObject,
  resolveSubstrateForObject,
} from '../project/projectManager';

export interface MaterialPreset {
  id: string;
  name: string;
  densityGPerCm3: number;
}

export const MATERIAL_PRESETS: MaterialPreset[] = [
  { id: 'ti64', name: 'Ti-6Al-4V (Titanium Alloy)', densityGPerCm3: 4.43 },
  { id: 'ss316l', name: '316L Stainless Steel', densityGPerCm3: 7.99 },
  { id: 'in718', name: 'Inconel 718 (Nickel Superalloy)', densityGPerCm3: 8.19 },
  { id: 'alsi10mg', name: 'AlSi10Mg (Aluminum Alloy)', densityGPerCm3: 2.67 },
  { id: 'cucrzr', name: 'CuCrZr (Copper Alloy)', densityGPerCm3: 8.96 },
  { id: 'custom', name: 'Custom Material Density', densityGPerCm3: 7.85 },
];

export interface MeasureTarget {
  kind: 'point' | 'line' | 'surface';
  label: string;
  objectId?: string;
  point: [number, number, number];
  end?: [number, number, number]; // For lines
  normal?: [number, number, number]; // For surfaces
  lengthMm?: number;
  areaMm2?: number;
}

export interface MeasurementResult {
  distance3d: number;
  planarXyDistance: number;
  normalDistance: number | null;
  dx: number;
  dy: number;
  dz: number;
  angleDegrees: number | null;
  closestPoint1: [number, number, number];
  closestPoint2: [number, number, number];
  modeDescription: string;
}

export interface ComponentEvaluation {
  objectId: string;
  name: string;
  type: string;
  elementCount: number;
  solidVolumeMm3: number;
  depositedVolumeMm3: number;
  surfaceAreaMm2: number;
  solidMassGrams: number;
  depositedMassGrams: number;
  centerOfMass: [number, number, number];
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
  depositionDistanceMm: number;
  travelDistanceMm: number;
  depositionSeconds: number;
  travelSeconds: number;
  dwellSeconds: number;
  totalSeconds: number;
  layerCount: number;
  trackCount: number;
}

export interface GroupEvaluationSummary {
  componentCount: number;
  densityGPerCm3: number;
  totalSolidVolumeMm3: number;
  totalDepositedVolumeMm3: number;
  totalSurfaceAreaMm2: number;
  totalSolidMassGrams: number;
  totalDepositedMassGrams: number;
  centerOfMass: [number, number, number];
  boundsMin: [number, number, number];
  boundsMax: [number, number, number];
  totalDepositionDistanceMm: number;
  totalTravelDistanceMm: number;
  totalDepositionSeconds: number;
  totalTravelSeconds: number;
  totalDwellSeconds: number;
  totalBuildSeconds: number;
  depositionEfficiencyPct: number;
  totalLayers: number;
  totalTracks: number;
  components: ComponentEvaluation[];
}

function dist3(a: [number, number, number], b: [number, number, number]): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
}

function sub3(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add3(a: [number, number, number], b: [number, number, number]): [number, number, number] {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale3(v: [number, number, number], s: number): [number, number, number] {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function dot3(a: [number, number, number], b: [number, number, number]): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function norm3(v: [number, number, number]): [number, number, number] {
  const len = Math.hypot(v[0], v[1], v[2]);
  if (len < 1e-12) return [0, 0, 1];
  return [v[0] / len, v[1] / len, v[2] / len];
}

function closestPointOnSegment(
  p: [number, number, number],
  a: [number, number, number],
  b: [number, number, number]
): [number, number, number] {
  const ab = sub3(b, a);
  const lenSq = dot3(ab, ab);
  if (lenSq < 1e-12) return a;
  const t = Math.max(0, Math.min(1, dot3(sub3(p, a), ab) / lenSq));
  return add3(a, scale3(ab, t));
}

function closestPointsBetweenSegments(
  p1: [number, number, number],
  q1: [number, number, number],
  p2: [number, number, number],
  q2: [number, number, number]
): { c1: [number, number, number]; c2: [number, number, number] } {
  const d1 = sub3(q1, p1);
  const d2 = sub3(q2, p2);
  const r = sub3(p1, p2);
  const a = dot3(d1, d1);
  const e = dot3(d2, d2);
  const f = dot3(d2, r);

  let s = 0;
  let t = 0;

  if (a <= 1e-12 && e <= 1e-12) {
    return { c1: p1, c2: p2 };
  }
  if (a <= 1e-12) {
    t = Math.max(0, Math.min(1, f / e));
  } else {
    const c = dot3(d1, r);
    if (e <= 1e-12) {
      s = Math.max(0, Math.min(1, -c / a));
    } else {
      const b = dot3(d1, d2);
      const denom = a * e - b * b;
      s = denom !== 0 ? Math.max(0, Math.min(1, (b * f - c * e) / denom)) : 0;
      t = (b * s + f) / e;
      if (t < 0) {
        t = 0;
        s = Math.max(0, Math.min(1, -c / a));
      } else if (t > 1) {
        t = 1;
        s = Math.max(0, Math.min(1, (b - c) / a));
      }
    }
  }

  return {
    c1: add3(p1, scale3(d1, s)),
    c2: add3(p2, scale3(d2, t)),
  };
}

/**
 * Evaluates CAD distances, orthogonal components, normal gaps, and angles
 * between any pair of points, lines/edges, or planar surfaces.
 */
export function computeMeasurement(
  t1: MeasureTarget,
  t2: MeasureTarget
): MeasurementResult {
  let c1: [number, number, number] = t1.point;
  let c2: [number, number, number] = t2.point;
  let normalDistance: number | null = null;
  let angleDegrees: number | null = null;
  let modeDescription = 'Point to Point';

  if (t1.kind === 'point' && t2.kind === 'point') {
    modeDescription = 'Point to Point';
  } else if (t1.kind === 'point' && t2.kind === 'line' && t2.end) {
    modeDescription = 'Point to Line / Edge';
    c2 = closestPointOnSegment(t1.point, t2.point, t2.end);
    normalDistance = dist3(c1, c2);
  } else if (t2.kind === 'point' && t1.kind === 'line' && t1.end) {
    modeDescription = 'Line / Edge to Point';
    c1 = closestPointOnSegment(t2.point, t1.point, t1.end);
    normalDistance = dist3(c1, c2);
  } else if (t1.kind === 'point' && t2.kind === 'surface' && t2.normal) {
    modeDescription = 'Point to Surface';
    const n = norm3(t2.normal);
    const signed = dot3(sub3(t1.point, t2.point), n);
    normalDistance = Math.abs(signed);
    c2 = sub3(t1.point, scale3(n, signed));
  } else if (t2.kind === 'point' && t1.kind === 'surface' && t1.normal) {
    modeDescription = 'Surface to Point';
    const n = norm3(t1.normal);
    const signed = dot3(sub3(t2.point, t1.point), n);
    normalDistance = Math.abs(signed);
    c1 = sub3(t2.point, scale3(n, signed));
  } else if (t1.kind === 'line' && t2.kind === 'line' && t1.end && t2.end) {
    modeDescription = 'Line to Line';
    const { c1: seg1, c2: seg2 } = closestPointsBetweenSegments(
      t1.point,
      t1.end,
      t2.point,
      t2.end
    );
    c1 = seg1;
    c2 = seg2;
    normalDistance = dist3(c1, c2);
    const u1 = norm3(sub3(t1.end, t1.point));
    const u2 = norm3(sub3(t2.end, t2.point));
    const cosA = Math.max(-1, Math.min(1, Math.abs(dot3(u1, u2))));
    angleDegrees = (Math.acos(cosA) * 180) / Math.PI;
  } else if (t1.kind === 'surface' && t2.kind === 'surface' && t1.normal && t2.normal) {
    modeDescription = 'Surface to Surface';
    const n1 = norm3(t1.normal);
    const n2 = norm3(t2.normal);
    const cosA = Math.max(-1, Math.min(1, Math.abs(dot3(n1, n2))));
    angleDegrees = (Math.acos(cosA) * 180) / Math.PI;
    if (Math.abs(angleDegrees) < 0.05 || Math.abs(angleDegrees - 180) < 0.05) {
      const signedGap = dot3(sub3(t2.point, t1.point), n1);
      normalDistance = Math.abs(signedGap);
      c1 = t1.point;
      c2 = add3(t1.point, scale3(n1, signedGap));
    }
  } else if (
    (t1.kind === 'line' && t2.kind === 'surface' && t1.end && t2.normal) ||
    (t2.kind === 'line' && t1.kind === 'surface' && t2.end && t1.normal)
  ) {
    modeDescription = 'Line to Surface';
    const lineStart = t1.kind === 'line' ? t1.point : t2.point;
    const lineEnd = t1.kind === 'line' ? t1.end! : t2.end!;
    const surfPt = t1.kind === 'surface' ? t1.point : t2.point;
    const surfN = norm3(t1.kind === 'surface' ? t1.normal! : t2.normal!);
    const dir = norm3(sub3(lineEnd, lineStart));
    const sinA = Math.max(-1, Math.min(1, Math.abs(dot3(dir, surfN))));
    angleDegrees = (Math.asin(sinA) * 180) / Math.PI;
    const dA = Math.abs(dot3(sub3(lineStart, surfPt), surfN));
    const dB = Math.abs(dot3(sub3(lineEnd, surfPt), surfN));
    const useA = dA <= dB;
    const chosenLinePt = useA ? lineStart : lineEnd;
    const signed = dot3(sub3(chosenLinePt, surfPt), surfN);
    const projectedSurfPt = sub3(chosenLinePt, scale3(surfN, signed));
    normalDistance = Math.abs(signed);
    if (t1.kind === 'line') {
      c1 = chosenLinePt;
      c2 = projectedSurfPt;
    } else {
      c1 = projectedSurfPt;
      c2 = chosenLinePt;
    }
  }

  const dx = c2[0] - c1[0];
  const dy = c2[1] - c1[1];
  const dz = c2[2] - c1[2];
  const distance3d = Math.hypot(dx, dy, dz);
  const planarXyDistance = Math.hypot(dx, dy);

  return {
    distance3d: Number(distance3d.toFixed(4)),
    planarXyDistance: Number(planarXyDistance.toFixed(4)),
    normalDistance: normalDistance !== null ? Number(normalDistance.toFixed(4)) : null,
    dx: Number(dx.toFixed(4)),
    dy: Number(dy.toFixed(4)),
    dz: Number(dz.toFixed(4)),
    angleDegrees: angleDegrees !== null ? Number(angleDegrees.toFixed(3)) : null,
    closestPoint1: c1,
    closestPoint2: c2,
    modeDescription,
  };
}

function parseFirstCooldown(raw: string): number {
  const clean = String(raw ?? '0').trim();
  const first = clean.includes(',') ? clean.split(',')[0].trim() : clean;
  const val = parseFloat(first);
  return Number.isFinite(val) && val > 0 ? val : 0;
}

/**
 * Computes physical mass, volume, surface area, center of mass, and build time breakdown
 * for a selected group of geometry components (or all visible geometries if none specified).
 */
export function evaluateGroupMassAndTime(
  project: Project,
  targetIds: string[],
  densityGPerCm3: number
): GroupEvaluationSummary {
  const allGeoms = project.objects.filter((o) => o.type.startsWith('geometry.'));
  const targetSet = new Set(targetIds);
  const chosenGeoms =
    targetIds.length > 0
      ? allGeoms.filter((g) => targetSet.has(g.id))
      : allGeoms.filter((g) => g.visible);

  const components: ComponentEvaluation[] = [];
  let totalSolidVol = 0;
  let totalDepVol = 0;
  let totalArea = 0;
  let weightedComX = 0;
  let weightedComY = 0;
  let weightedComZ = 0;
  let totalDepDist = 0;
  let totalTravelDist = 0;
  let totalDepSec = 0;
  let totalTravelSec = 0;
  let totalDwellSec = 0;
  let totalLayers = 0;
  let totalTracks = 0;

  let minX = Infinity,
    minY = Infinity,
    minZ = Infinity;
  let maxX = -Infinity,
    maxY = -Infinity,
    maxZ = -Infinity;

  for (const geom of chosenGeoms) {
    const subObj = resolveSubstrateForObject(project, geom);
    const subDims = extractSubstrateDimensions(subObj);
    const fp = computeGeometryFootprint(geom);
    const layout = resolveGeometryLayout(geom, subDims);
    const paramObj = resolveParameterSetForObject(project, geom);
    const mach = resolveMachineProfileForObject(project, geom);
    const tp = project.toolpaths[geom.id];

    const trackWidth = Math.max(0.2, parseFloat(paramObj?.properties.defaultTrackWidth ?? 1.0));
    const trackHeight = Math.max(0.1, parseFloat(paramObj?.properties.defaultTrackHeight ?? 0.35));

    const positions = layout.positions;
    const elemCount = positions.length;
    const singleBoxVol = fp.meshW * fp.meshH * fp.meshZHeight;
    const solidVolMm3 = singleBoxVol * elemCount;
    const singleBoxArea =
      2 * (fp.meshW * fp.meshH + fp.meshW * fp.meshZHeight + fp.meshH * fp.meshZHeight);
    const surfaceAreaMm2 = singleBoxArea * elemCount;

    // Element-wise center of mass
    let compComX = 0;
    let compComY = 0;
    let compComZ = 0;
    let bMinX = Infinity,
      bMinY = Infinity,
      bMinZ = Infinity;
    let bMaxX = -Infinity,
      bMaxY = -Infinity,
      bMaxZ = -Infinity;

    for (const pos of positions) {
      const cx =
        geom.type === 'geometry.cube' || fp.horizontal ? pos[0] + fp.meshW / 2 : pos[0];
      const cy =
        geom.type === 'geometry.cube' || !fp.horizontal ? pos[1] + fp.meshH / 2 : pos[1];
      const cz = pos[2] + fp.meshZHeight / 2;

      compComX += cx;
      compComY += cy;
      compComZ += cz;

      bMinX = Math.min(bMinX, cx - fp.meshW / 2);
      bMaxX = Math.max(bMaxX, cx + fp.meshW / 2);
      bMinY = Math.min(bMinY, cy - fp.meshH / 2);
      bMaxY = Math.max(bMaxY, cy + fp.meshH / 2);
      bMinZ = Math.min(bMinZ, pos[2]);
      bMaxZ = Math.max(bMaxZ, pos[2] + fp.meshZHeight);
    }

    if (elemCount > 0) {
      compComX /= elemCount;
      compComY /= elemCount;
      compComZ /= elemCount;
    } else {
      compComX = compComY = compComZ = 0;
      bMinX = bMinY = bMinZ = bMaxX = bMaxY = bMaxZ = 0;
    }

    minX = Math.min(minX, bMinX);
    minY = Math.min(minY, bMinY);
    minZ = Math.min(minZ, bMinZ);
    maxX = Math.max(maxX, bMaxX);
    maxY = Math.max(maxY, bMaxY);
    maxZ = Math.max(maxZ, bMaxZ);

    // Compute exact motion time from toolpath segments
    let depDist = 0;
    let travelDist = 0;
    let depSec = 0;
    let travelSec = 0;
    const layerCount = tp?.layerCount ?? 1;
    const trackCount = tp?.trackCount ?? elemCount;

    if (tp && tp.segments.length > 0) {
      for (const seg of tp.segments) {
        const d = dist3(seg.start, seg.end);
        const speedMmPerSec = Math.max(0.1, seg.feedrate / 60);
        const dt = d / speedMmPerSec;
        if (seg.motionType === 'deposition') {
          depDist += d;
          depSec += dt;
        } else {
          travelDist += d;
          travelSec += dt;
        }
      }
    }

    const depVolMm3 = depDist > 0 ? depDist * trackWidth * trackHeight : solidVolMm3;

    // Stabilization & Cooldown dwells
    const trackCool = parseFirstCooldown(mach.cooldownIntertracks);
    const layerCool = parseFirstCooldown(mach.cooldownInterlayers);
    const objCool = parseFirstCooldown(mach.cooldownInterobjects);
    const stabWait = Math.max(0, mach.powderStabilizationWait ?? 0);
    const dwellSec =
      stabWait +
      Math.max(0, trackCount - 1) * trackCool +
      Math.max(0, layerCount - 1) * layerCool +
      objCool;

    const totalSec = depSec + travelSec + dwellSec;

    const solidMassG = (solidVolMm3 / 1000) * densityGPerCm3;
    const depMassG = (depVolMm3 / 1000) * densityGPerCm3;

    components.push({
      objectId: geom.id,
      name: geom.name,
      type: geom.type,
      elementCount: elemCount,
      solidVolumeMm3: Number(solidVolMm3.toFixed(2)),
      depositedVolumeMm3: Number(depVolMm3.toFixed(2)),
      surfaceAreaMm2: Number(surfaceAreaMm2.toFixed(2)),
      solidMassGrams: Number(solidMassG.toFixed(3)),
      depositedMassGrams: Number(depMassG.toFixed(3)),
      centerOfMass: [
        Number(compComX.toFixed(3)),
        Number(compComY.toFixed(3)),
        Number(compComZ.toFixed(3)),
      ],
      boundsMin: [Number(bMinX.toFixed(2)), Number(bMinY.toFixed(2)), Number(bMinZ.toFixed(2))],
      boundsMax: [Number(bMaxX.toFixed(2)), Number(bMaxY.toFixed(2)), Number(bMaxZ.toFixed(2))],
      depositionDistanceMm: Number(depDist.toFixed(2)),
      travelDistanceMm: Number(travelDist.toFixed(2)),
      depositionSeconds: Number(depSec.toFixed(2)),
      travelSeconds: Number(travelSec.toFixed(2)),
      dwellSeconds: Number(dwellSec.toFixed(2)),
      totalSeconds: Number(totalSec.toFixed(2)),
      layerCount,
      trackCount,
    });

    totalSolidVol += solidVolMm3;
    totalDepVol += depVolMm3;
    totalArea += surfaceAreaMm2;
    weightedComX += compComX * solidVolMm3;
    weightedComY += compComY * solidVolMm3;
    weightedComZ += compComZ * solidVolMm3;
    totalDepDist += depDist;
    totalTravelDist += travelDist;
    totalDepSec += depSec;
    totalTravelSec += travelSec;
    totalDwellSec += dwellSec;
    totalLayers += layerCount;
    totalTracks += trackCount;
  }

  const com: [number, number, number] =
    totalSolidVol > 1e-6
      ? [
          Number((weightedComX / totalSolidVol).toFixed(3)),
          Number((weightedComY / totalSolidVol).toFixed(3)),
          Number((weightedComZ / totalSolidVol).toFixed(3)),
        ]
      : [0, 0, 0];

  const totalDist = totalDepDist + totalTravelDist;
  const totalBuildSec = totalDepSec + totalTravelSec + totalDwellSec;

  return {
    componentCount: components.length,
    densityGPerCm3,
    totalSolidVolumeMm3: Number(totalSolidVol.toFixed(2)),
    totalDepositedVolumeMm3: Number(totalDepVol.toFixed(2)),
    totalSurfaceAreaMm2: Number(totalArea.toFixed(2)),
    totalSolidMassGrams: Number(((totalSolidVol / 1000) * densityGPerCm3).toFixed(3)),
    totalDepositedMassGrams: Number(((totalDepVol / 1000) * densityGPerCm3).toFixed(3)),
    centerOfMass: com,
    boundsMin:
      components.length > 0
        ? [Number(minX.toFixed(2)), Number(minY.toFixed(2)), Number(minZ.toFixed(2))]
        : [0, 0, 0],
    boundsMax:
      components.length > 0
        ? [Number(maxX.toFixed(2)), Number(maxY.toFixed(2)), Number(maxZ.toFixed(2))]
        : [0, 0, 0],
    totalDepositionDistanceMm: Number(totalDepDist.toFixed(2)),
    totalTravelDistanceMm: Number(totalTravelDist.toFixed(2)),
    totalDepositionSeconds: Number(totalDepSec.toFixed(2)),
    totalTravelSeconds: Number(totalTravelSec.toFixed(2)),
    totalDwellSeconds: Number(totalDwellSec.toFixed(2)),
    totalBuildSeconds: Number(totalBuildSec.toFixed(2)),
    depositionEfficiencyPct: totalDist > 0 ? Number(((totalDepDist / totalDist) * 100).toFixed(1)) : 0,
    totalLayers,
    totalTracks,
    components,
  };
}
