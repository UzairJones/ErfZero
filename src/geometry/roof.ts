// Roof geometry: planes for 3D/elevations and measures for take-off.
import type { Roof, Vec2 } from '../model/types';
import { add, rectCorners, rotate } from './geom';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RoofPlane {
  pts: Vec3[];
  kind: 'slope' | 'gable' | 'flat' | 'fascia';
}

export interface RoofMeasures {
  planArea: number; // m2, including overhangs
  slopeArea: number; // m2
  rafterLength: number; // m, eaves to ridge along the slope
  ridge: number; // m
  hips: number; // m
  eaves: number; // m
  barge: number; // m
  slopes: number;
  span: number; // m, wall line
  length: number; // m, wall line
  riseHeight: number; // m, plate to ridge
  ridgeHeight: number; // mm above level FFL
}

const rad = (d: number) => (d * Math.PI) / 180;

export function roofMeasures(r: Roof): RoofMeasures {
  const L = r.length / 1000;
  const S = r.span / 1000;
  const o = r.overhang / 1000;
  const t = Math.tan(rad(r.pitch));
  const c = Math.cos(rad(r.pitch));
  const Lo = L + 2 * o;
  const So = S + 2 * o;
  const planArea = Lo * So;
  const base = { planArea, span: S, length: L };
  switch (r.shape) {
    case 'flat':
      return {
        ...base, slopeArea: planArea, rafterLength: So, ridge: 0, hips: 0, eaves: 2 * (Lo + So), barge: 0,
        slopes: 1, riseHeight: 0, ridgeHeight: r.plateHeight + 250,
      };
    case 'mono': {
      const rafter = So / c;
      return {
        ...base, slopeArea: planArea / c, rafterLength: rafter, ridge: Lo, hips: 0, eaves: Lo, barge: 2 * rafter,
        slopes: 1, riseHeight: S * t, ridgeHeight: r.plateHeight + (S + o) * t * 1000,
      };
    }
    case 'hip': {
      const half = Math.min(Lo, So) / 2;
      const rafter = half / c;
      const hipLen = Math.sqrt(2 * half * half + (half * t) ** 2);
      const shortSide = Math.min(S, L);
      return {
        ...base, slopeArea: planArea / c, rafterLength: rafter, ridge: Math.abs(L - S), hips: 4 * hipLen,
        eaves: 2 * (Lo + So), barge: 0, slopes: 4, riseHeight: (shortSide / 2) * t,
        ridgeHeight: r.plateHeight + (shortSide / 2) * t * 1000,
      };
    }
    case 'gable':
    default: {
      const rafter = So / 2 / c;
      return {
        ...base, slopeArea: planArea / c, rafterLength: rafter, ridge: Lo, hips: 0, eaves: 2 * Lo, barge: 4 * rafter,
        slopes: 2, riseHeight: (S / 2) * t, ridgeHeight: r.plateHeight + (S / 2) * t * 1000,
      };
    }
  }
}

/** Roof footprint at the wall line (no overhang). */
export function roofWallFootprint(r: Roof): Vec2[] {
  return rectCorners(r.center, r.length, r.span, r.rotation);
}

/** Roof outline including overhangs (eaves line in plan). */
export function roofEavesFootprint(r: Roof): Vec2[] {
  return rectCorners(r.center, r.length + 2 * r.overhang, r.span + 2 * r.overhang, r.rotation);
}

/**
 * 3D planes of the roof in plan coordinates (x, y in mm) with z in mm above the level FFL.
 * Local frame: x' along the ridge, y' across; then rotated by r.rotation and moved to r.center.
 */
export function roofPlanes(r: Roof): RoofPlane[] {
  const hl = r.length / 2;
  const hs = r.span / 2;
  const o = r.overhang;
  const t = Math.tan(rad(r.pitch));
  const zp = r.plateHeight;
  const ze = zp - o * t;
  const toWorld = (x: number, y: number, z: number): Vec3 => {
    const p = add(rotate({ x, y }, r.rotation), r.center);
    return { x: p.x, y: p.y, z };
  };
  const planes: RoofPlane[] = [];
  const P = (pts: [number, number, number][], kind: RoofPlane['kind']) =>
    planes.push({ pts: pts.map(([x, y, z]) => toWorld(x, y, z)), kind });

  const X = hl + o;
  const Y = hs + o;
  switch (r.shape) {
    case 'flat': {
      const z = zp + 250;
      P([[-X, -Y, z], [X, -Y, z], [X, Y, z], [-X, Y, z]], 'flat');
      // fascia band
      P([[-X, -Y, zp], [X, -Y, zp], [X, -Y, z], [-X, -Y, z]], 'fascia');
      P([[X, -Y, zp], [X, Y, zp], [X, Y, z], [X, -Y, z]], 'fascia');
      P([[X, Y, zp], [-X, Y, zp], [-X, Y, z], [X, Y, z]], 'fascia');
      P([[-X, Y, zp], [-X, -Y, zp], [-X, -Y, z], [-X, Y, z]], 'fascia');
      break;
    }
    case 'mono': {
      // high side at y' = -hs
      const zHigh = zp + (r.span + o) * t;
      const zLow = ze;
      P([[-X, -Y, zHigh], [X, -Y, zHigh], [X, Y, zLow], [-X, Y, zLow]], 'slope');
      const zWallHigh = zp + r.span * t;
      P([[-hl, -hs, zp], [hl, -hs, zp], [hl, -hs, zWallHigh], [-hl, -hs, zWallHigh]], 'gable');
      P([[hl, -hs, zp], [hl, hs, zp], [hl, -hs, zWallHigh]], 'gable');
      P([[-hl, hs, zp], [-hl, -hs, zp], [-hl, -hs, zWallHigh]], 'gable');
      break;
    }
    case 'hip': {
      const zr = zp + Math.min(hl, hs) * t;
      if (hl >= hs) {
        const rx = X - Y; // ridge half-length
        P([[-X, -Y, ze], [X, -Y, ze], [rx, 0, zr], [-rx, 0, zr]], 'slope');
        P([[X, Y, ze], [-X, Y, ze], [-rx, 0, zr], [rx, 0, zr]], 'slope');
        P([[X, -Y, ze], [X, Y, ze], [rx, 0, zr]], 'slope');
        P([[-X, Y, ze], [-X, -Y, ze], [-rx, 0, zr]], 'slope');
      } else {
        const ry = Y - X;
        P([[X, -Y, ze], [X, Y, ze], [0, ry, zr], [0, -ry, zr]], 'slope');
        P([[-X, Y, ze], [-X, -Y, ze], [0, -ry, zr], [0, ry, zr]], 'slope');
        P([[-X, -Y, ze], [X, -Y, ze], [0, -ry, zr]], 'slope');
        P([[X, Y, ze], [-X, Y, ze], [0, ry, zr]], 'slope');
      }
      break;
    }
    case 'gable':
    default: {
      const zr = zp + hs * t;
      P([[-X, -Y, ze], [X, -Y, ze], [X, 0, zr], [-X, 0, zr]], 'slope');
      P([[X, Y, ze], [-X, Y, ze], [-X, 0, zr], [X, 0, zr]], 'slope');
      P([[hl, -hs, zp], [hl, hs, zp], [hl, 0, zr]], 'gable');
      P([[-hl, hs, zp], [-hl, -hs, zp], [-hl, 0, zr]], 'gable');
      break;
    }
  }
  return planes;
}

/** Ridge and hip lines in plan, for drawing the roof plan. */
export function roofPlanLines(r: Roof): [Vec2, Vec2][] {
  const hl = r.length / 2;
  const hs = r.span / 2;
  const o = r.overhang;
  const X = hl + o;
  const Y = hs + o;
  const w = (x: number, y: number) => add(rotate({ x, y }, r.rotation), r.center);
  switch (r.shape) {
    case 'gable':
      return [[w(-X, 0), w(X, 0)]];
    case 'hip':
      if (hl >= hs) {
        const rx = X - Y;
        return [
          [w(-rx, 0), w(rx, 0)],
          [w(rx, 0), w(X, -Y)], [w(rx, 0), w(X, Y)],
          [w(-rx, 0), w(-X, -Y)], [w(-rx, 0), w(-X, Y)],
        ];
      } else {
        const ry = Y - X;
        return [
          [w(0, -ry), w(0, ry)],
          [w(0, ry), w(-X, Y)], [w(0, ry), w(X, Y)],
          [w(0, -ry), w(-X, -Y)], [w(0, -ry), w(X, -Y)],
        ];
      }
    default:
      return [];
  }
}
