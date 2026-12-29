import type { ProjectObject, WorkspaceOrigin, WorkspaceOriginReference } from '../types';

/**
 * Substrate & Geometry Placement Layout Calculator
 *
 * Physical Z convention:
 * - Ground / machine table is at Z = 0.
 * - A substrate rests ABOVE ground from Z = globalZ to Z = globalZ + thickness.
 * - Substrates of different thicknesses sit with matching bottoms at globalZ = 0,
 *   and their printable top surfaces sit at Z = globalZ + thickness.
 */

export interface SubstrateDimensions {
  type: 'substrate.rectangle' | 'substrate.circle';
  width?: number;
  height?: number;
  radius?: number;
  thickness: number;
  margin: number;
  globalX?: number;
  globalY?: number;
  globalZ?: number;
  originRef?: WorkspaceOriginReference;
  originX?: number;
  originY?: number;
  originZ?: number;
}

export interface ObjectFootprint {
  hlength: number;
  vlength: number;
  hdistance: number;
  vdistance: number;
  count: number;
  posX?: number;
  posY?: number;
  posZ?: number;
}

export interface LayoutCalculationResult {
  success: boolean;
  positions: [number, number, number][]; // Global 3D coordinates (on top of substrate)
  localPositions?: [number, number, number][]; // Substrate-plate coordinates
  cols?: number;
  rows?: number;
  errorMessage?: string;
}

export function extractSubstrateDimensions(substrateObj?: ProjectObject | null): SubstrateDimensions {
  if (!substrateObj) {
    return {
      type: 'substrate.rectangle',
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
    };
  }

  const p = substrateObj.properties;
  const common = {
    thickness: Math.max(0.1, parseFloat(p.thickness ?? 5)),
    margin: parseFloat(p.margin ?? 2),
    globalX: parseFloat(p.globalX ?? 0),
    globalY: parseFloat(p.globalY ?? 0),
    globalZ: parseFloat(p.globalZ ?? 0),
    originRef: (p.originRef ?? 'substrate_bottom_left') as WorkspaceOriginReference,
    originX: parseFloat(p.originX ?? 0),
    originY: parseFloat(p.originY ?? 0),
    originZ: parseFloat(p.originZ ?? 0),
  };

  if (substrateObj.type === 'substrate.circle') {
    return {
      type: 'substrate.circle',
      radius: parseFloat(p.radius ?? 25),
      ...common,
    };
  }

  return {
    type: 'substrate.rectangle',
    width: parseFloat(p.width ?? 65),
    height: parseFloat(p.height ?? 45),
    ...common,
  };
}

/**
 * Resolves the substrate's local WCS origin in plate-local coordinates (relative to plate bottom-left top surface).
 */
export function resolveSubstrateLocalOriginOffset(
  substrate: SubstrateDimensions,
  overrideOrigin?: WorkspaceOrigin
): [number, number, number] {
  const ref = overrideOrigin?.reference ?? substrate.originRef ?? 'substrate_bottom_left';
  const ox = overrideOrigin?.x ?? substrate.originX ?? 0;
  const oy = overrideOrigin?.y ?? substrate.originY ?? 0;
  const oz = overrideOrigin?.z ?? substrate.originZ ?? 0;

  if (ref === 'substrate_center') {
    if (substrate.type === 'substrate.circle') {
      const r = substrate.radius ?? 25;
      return [r + ox, r + oy, oz];
    }
    const w = substrate.width ?? 65;
    const h = substrate.height ?? 45;
    return [w / 2 + ox, h / 2 + oy, oz];
  }

  return [ox, oy, oz];
}

/**
 * Resolves a substrate's local WCS origin into Global 3D World Coordinates (resting on top surface at globalZ + thickness).
 */
export function resolveWorkspaceOriginWorld(
  substrate: SubstrateDimensions,
  overrideOrigin?: WorkspaceOrigin
): [number, number, number] {
  const gx = substrate.globalX ?? 0;
  const gy = substrate.globalY ?? 0;
  const gz = substrate.globalZ ?? 0;
  const thickness = substrate.thickness ?? 5;
  const local = resolveSubstrateLocalOriginOffset(substrate, overrideOrigin);
  return [gx + local[0], gy + local[1], gz + thickness + local[2]];
}

/**
 * Validates whether a footprint [x, x + w] x [y, y + h] fits inside the substrate's printable area (plate-local).
 */
function checkBounds(
  x: number,
  y: number,
  w: number,
  h: number,
  substrate: SubstrateDimensions
): string | null {
  const eps = 1e-5;
  const margin = substrate.margin;

  if (substrate.type === 'substrate.rectangle') {
    const subW = substrate.width ?? 65;
    const subH = substrate.height ?? 45;
    if (x < margin - eps) {
      return `Object X (${x.toFixed(2)} mm) is left of printable margin (${margin} mm).`;
    }
    if (y < margin - eps) {
      return `Object Y (${y.toFixed(2)} mm) is below printable margin (${margin} mm).`;
    }
    if (x + w > subW - margin + eps) {
      return `Object exceeds right substrate boundary (${(x + w).toFixed(2)} mm > ${(subW - margin).toFixed(2)} mm).`;
    }
    if (y + h > subH - margin + eps) {
      return `Object exceeds top substrate boundary (${(y + h).toFixed(2)} mm > ${(subH - margin).toFixed(2)} mm).`;
    }
    return null;
  } else {
    const r = substrate.radius ?? 25;
    const safeR = r - margin;
    if (safeR <= 0) {
      return `Printable radius is zero or negative with margin ${margin} mm.`;
    }
    const corners: [number, number][] = [
      [x, y],
      [x + w, y],
      [x, y + h],
      [x + w, y + h],
    ];
    for (const [cx, cy] of corners) {
      const dist = Math.sqrt((cx - r) ** 2 + (cy - r) ** 2);
      if (dist > safeR + eps) {
        return `Corner (${cx.toFixed(2)}, ${cy.toFixed(2)}) exceeds circular printable radius (${safeR.toFixed(2)} mm).`;
      }
    }
    return null;
  }
}

export function calculateObjectPositions(
  substrate: SubstrateDimensions,
  footprint: ObjectFootprint,
  overrideOrigin?: WorkspaceOrigin
): LayoutCalculationResult {
  const { hlength, vlength, hdistance, vdistance, count, posX, posY, posZ = 0 } = footprint;
  const positions: [number, number, number][] = [];
  const localPositions: [number, number, number][] = [];

  if (count <= 0) {
    return { success: true, positions: [], localPositions: [] };
  }

  const gx = substrate.globalX ?? 0;
  const gy = substrate.globalY ?? 0;
  const gz = substrate.globalZ ?? 0;
  const thickness = substrate.thickness ?? 5;

  const localOrigin = resolveSubstrateLocalOriginOffset(substrate, overrideOrigin);
  const topSurfaceZ = gz + thickness + localOrigin[2] + posZ;
  const hasExplicitPos = posX !== undefined || posY !== undefined;

  if (hasExplicitPos) {
    const startLocalX = localOrigin[0] + (posX ?? 0);
    const startLocalY = localOrigin[1] + (posY ?? 0);

    const cellWidth = hlength + hdistance;
    const cellHeight = vlength + vdistance;

    let cols = 1;
    if (count > 1) {
      if (substrate.type === 'substrate.rectangle') {
        const subW = substrate.width ?? 65;
        const maxRight = subW - substrate.margin;
        const availW = maxRight - startLocalX;
        cols = cellWidth > 0 ? Math.max(1, Math.floor((availW + hdistance + 1e-6) / cellWidth)) : count;
      } else {
        const r = substrate.radius ?? 25;
        const safeRight = r + (r - substrate.margin);
        const availW = safeRight - startLocalX;
        cols = cellWidth > 0 ? Math.max(1, Math.floor((availW + hdistance + 1e-6) / cellWidth)) : count;
      }
    }
    cols = Math.min(count, cols);
    const rows = Math.ceil(count / cols);

    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const lx = startLocalX + col * cellWidth;
      const ly = startLocalY + row * cellHeight;
      localPositions.push([lx, ly, localOrigin[2] + posZ]);
      positions.push([gx + lx, gy + ly, topSurfaceZ]);

      const err = checkBounds(lx, ly, hlength, vlength, substrate);
      if (err) {
        return {
          success: false,
          positions,
          localPositions,
          cols,
          rows,
          errorMessage: err,
        };
      }
    }

    return { success: true, positions, localPositions, cols, rows };
  }

  // Default Automatic Positioning Logic (Rectangle & Circle packing)
  if (substrate.type === 'substrate.rectangle') {
    const width = substrate.width ?? 65;
    const height = substrate.height ?? 45;
    const margin = substrate.margin;

    const usableWidth = width - 2 * margin;
    const usableHeight = height - 2 * margin;

    if (usableWidth < hlength - 1e-5 || usableHeight < vlength - 1e-5) {
      return {
        success: false,
        positions: [],
        errorMessage: `Object size (${hlength}×${vlength}mm) exceeds printable rectangle area (${usableWidth.toFixed(1)}×${usableHeight.toFixed(1)}mm).`,
      };
    }

    const cellWidth = hlength + hdistance;
    const cellHeight = vlength + vdistance;

    let cols = cellWidth > 0 ? Math.floor((usableWidth + hdistance + 1e-6) / cellWidth) : count;
    cols = Math.min(count, cols);
    if (cols <= 0) {
      return {
        success: false,
        positions: [],
        errorMessage: `Object width (${hlength}mm) exceeds substrate printable width (${usableWidth}mm).`,
      };
    }

    const rows = Math.ceil(count / cols);
    const requiredHeight = rows * vlength + (rows - 1) * vdistance;

    if (requiredHeight > usableHeight + 1e-6) {
      return {
        success: false,
        positions: [],
        errorMessage: `Cannot fit ${count} objects of size ${hlength}×${vlength}mm in a rectangle ${width}×${height}mm.`,
      };
    }

    const x0 = margin;
    const y0 = margin;

    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / cols);
      const col = i % cols;
      const lx = x0 + col * cellWidth;
      const ly = y0 + row * cellHeight;
      localPositions.push([lx, ly, localOrigin[2] + posZ]);
      positions.push([gx + lx, gy + ly, topSurfaceZ]);
    }

    return { success: true, positions, localPositions, cols, rows };
  } else {
    // Circular Substrate Default Packing: center fullest grid nicely inside safe circle
    const radius = substrate.radius ?? 25;
    const margin = substrate.margin;
    const safeRadius = radius - margin;

    if (safeRadius <= 0) {
      return {
        success: false,
        positions: [],
        errorMessage: `Printable radius is zero or negative with margin ${margin}mm.`,
      };
    }

    interface CircleConfig {
      cols: number;
      rows: number;
      waste: number;
    }

    const configs: CircleConfig[] = [];
    for (let cols = count; cols >= 1; cols--) {
      const rows = Math.ceil(count / cols);
      const gridWidth = cols * hlength + (cols - 1) * hdistance;
      const gridHeight = rows * vlength + (rows - 1) * vdistance;
      const halfW = gridWidth / 2;
      const halfH = gridHeight / 2;
      if (halfW * halfW + halfH * halfH <= safeRadius * safeRadius + 1e-6) {
        configs.push({ cols, rows, waste: cols * rows - count });
      }
    }

    if (configs.length === 0) {
      return {
        success: false,
        positions: [],
        errorMessage: `Cannot fit ${count} objects of size ${hlength}×${vlength}mm inside circular substrate of radius ${radius}mm.`,
      };
    }

    configs.sort((a, b) => a.waste - b.waste);
    const best = configs[0];

    const gridWidth = best.cols * hlength + (best.cols - 1) * hdistance;
    const gridHeight = best.rows * vlength + (best.rows - 1) * vdistance;

    const x0 = radius - gridWidth / 2;
    const y0 = radius - gridHeight / 2;

    for (let i = 0; i < count; i++) {
      const row = Math.floor(i / best.cols);
      const col = i % best.cols;
      const lx = x0 + col * (hlength + hdistance);
      const ly = y0 + row * (vlength + vdistance);
      localPositions.push([lx, ly, localOrigin[2] + posZ]);
      positions.push([gx + lx, gy + ly, topSurfaceZ]);
    }

    return { success: true, positions, localPositions, cols: best.cols, rows: best.rows };
  }
}

export interface GeometryFootprintInfo {
  footW: number;
  footH: number;
  meshW: number;
  meshH: number;
  meshZHeight: number;
  hspacing: number;
  vspacing: number;
  count: number;
  horizontal: boolean;
}

export function computeGeometryFootprint(geomObj: ProjectObject): GeometryFootprintInfo {
  const props = geomObj.properties;
  const geomType = geomObj.type;
  const count = Math.max(1, parseInt(props.count ?? 1, 10));
  const hspacing = Math.max(0, parseFloat(props.hspacing ?? 3));
  const vspacing = Math.max(0, parseFloat(props.vspacing ?? 2));
  const horizontal = Boolean(props.horizontal);

  let footW = 0;
  let footH = 0;
  let meshW = 1.0;
  let meshH = 1.0;
  let meshZHeight = 0.5;

  if (geomType === 'geometry.track') {
    const len = Math.max(0.1, parseFloat(props.length ?? 10));
    footW = horizontal ? len : 0;
    footH = horizontal ? 0 : len;
    meshW = horizontal ? len : 1.0;
    meshH = horizontal ? 1.0 : len;
    meshZHeight = 0.35;
  } else if (geomType === 'geometry.wall') {
    const len = Math.max(0.1, parseFloat(props.length ?? 10));
    footW = horizontal ? len : 0;
    footH = horizontal ? 0 : len;
    meshW = horizontal ? len : 1.0;
    meshH = horizontal ? 1.0 : len;
    meshZHeight = Math.max(0.1, parseFloat(props.height ?? 10));
  } else if (geomType === 'geometry.cube') {
    const len = Math.max(0.1, parseFloat(props.length ?? 5));
    footW = len;
    footH = len;
    meshW = len;
    meshH = len;
    meshZHeight = Math.max(0.1, parseFloat(props.height ?? 5));
  }

  return {
    footW,
    footH,
    meshW,
    meshH,
    meshZHeight,
    hspacing,
    vspacing,
    count,
    horizontal,
  };
}

/**
 * Shared layout resolver used identically by the 3D Viewport and Toolpath Engine.
 * Respects `overridePosition`: when false, runs automatic rectangular/circular substrate packing.
 */
export function resolveGeometryLayout(
  geomObj: ProjectObject,
  substrate: SubstrateDimensions,
  overrideOrigin?: WorkspaceOrigin
): LayoutCalculationResult {
  const props = geomObj.properties;
  const fp = computeGeometryFootprint(geomObj);
  const useOverride = Boolean(props.overridePosition);

  const posX = useOverride ? parseFloat(props.posX ?? 0) : undefined;
  const posY = useOverride ? parseFloat(props.posY ?? 0) : undefined;
  const posZ = parseFloat(props.posZ ?? 0);

  return calculateObjectPositions(
    substrate,
    {
      hlength: fp.footW,
      vlength: fp.footH,
      hdistance: fp.hspacing,
      vdistance: fp.vspacing,
      count: fp.count,
      posX,
      posY,
      posZ,
    },
    overrideOrigin
  );
}
