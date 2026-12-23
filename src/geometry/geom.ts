// 2D geometry helpers (millimetre plan coordinates).
import type { Vec2 } from '../model/types';

export const EPS = 1e-6;

export const v = (x: number, y: number): Vec2 => ({ x, y });
export const add = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x + b.x, y: a.y + b.y });
export const sub = (a: Vec2, b: Vec2): Vec2 => ({ x: a.x - b.x, y: a.y - b.y });
export const scale = (a: Vec2, s: number): Vec2 => ({ x: a.x * s, y: a.y * s });
export const dot = (a: Vec2, b: Vec2): number => a.x * b.x + a.y * b.y;
export const cross = (a: Vec2, b: Vec2): number => a.x * b.y - a.y * b.x;
export const len = (a: Vec2): number => Math.hypot(a.x, a.y);
export const dist = (a: Vec2, b: Vec2): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Vec2, b: Vec2, t: number): Vec2 => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
export const mid = (a: Vec2, b: Vec2): Vec2 => lerp(a, b, 0.5);
export const eq = (a: Vec2, b: Vec2, tol = 0.5): boolean => Math.abs(a.x - b.x) <= tol && Math.abs(a.y - b.y) <= tol;

export function norm(a: Vec2): Vec2 {
  const l = len(a);
  return l < EPS ? { x: 0, y: 0 } : { x: a.x / l, y: a.y / l };
}

/** Perpendicular (-y, x): a +90 degree turn, which is clockwise on screen because y points down. */
export function perp(a: Vec2): Vec2 {
  return { x: -a.y, y: a.x };
}

export function rotate(p: Vec2, deg: number, about: Vec2 = { x: 0, y: 0 }): Vec2 {
  const r = (deg * Math.PI) / 180;
  const c = Math.cos(r);
  const s = Math.sin(r);
  const dx = p.x - about.x;
  const dy = p.y - about.y;
  return { x: about.x + dx * c - dy * s, y: about.y + dx * s + dy * c };
}

export function angleDeg(a: Vec2): number {
  return (Math.atan2(a.y, a.x) * 180) / Math.PI;
}

/** Signed area (positive when the polygon is clockwise on screen, i.e. counter-clockwise in y-up). */
export function signedArea(pts: Vec2[]): number {
  let s = 0;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    s += a.x * b.y - b.x * a.y;
  }
  return s / 2;
}

export function area(pts: Vec2[]): number {
  return Math.abs(signedArea(pts));
}

export function perimeter(pts: Vec2[], closed = true): number {
  let s = 0;
  const n = closed ? pts.length : pts.length - 1;
  for (let i = 0; i < n; i++) s += dist(pts[i], pts[(i + 1) % pts.length]);
  return s;
}

export function centroid(pts: Vec2[]): Vec2 {
  const a = signedArea(pts);
  if (Math.abs(a) < EPS) {
    const sx = pts.reduce((s, p) => s + p.x, 0);
    const sy = pts.reduce((s, p) => s + p.y, 0);
    return { x: sx / Math.max(1, pts.length), y: sy / Math.max(1, pts.length) };
  }
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % pts.length];
    const f = p.x * q.y - q.x * p.y;
    cx += (p.x + q.x) * f;
    cy += (p.y + q.y) * f;
  }
  return { x: cx / (6 * a), y: cy / (6 * a) };
}

export function pointInPolygon(p: Vec2, pts: Vec2[]): boolean {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const a = pts[i];
    const b = pts[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export function bounds(pts: Vec2[]): Bounds {
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const p of pts) {
    if (p.x < b.minX) b.minX = p.x;
    if (p.y < b.minY) b.minY = p.y;
    if (p.x > b.maxX) b.maxX = p.x;
    if (p.y > b.maxY) b.maxY = p.y;
  }
  return b;
}

export function unionBounds(a: Bounds, b: Bounds): Bounds {
  return {
    minX: Math.min(a.minX, b.minX),
    minY: Math.min(a.minY, b.minY),
    maxX: Math.max(a.maxX, b.maxX),
    maxY: Math.max(a.maxY, b.maxY),
  };
}

export function boundsValid(b: Bounds): boolean {
  return Number.isFinite(b.minX) && Number.isFinite(b.maxX);
}

/** Parameter t of the projection of p on segment a-b (clamped to [0,1] when clamp). */
export function projectT(p: Vec2, a: Vec2, b: Vec2, clamp = true): number {
  const ab = sub(b, a);
  const l2 = dot(ab, ab);
  if (l2 < EPS) return 0;
  const t = dot(sub(p, a), ab) / l2;
  return clamp ? Math.max(0, Math.min(1, t)) : t;
}

export function closestOnSegment(p: Vec2, a: Vec2, b: Vec2): Vec2 {
  return lerp(a, b, projectT(p, a, b));
}

export function distToSegment(p: Vec2, a: Vec2, b: Vec2): number {
  return dist(p, closestOnSegment(p, a, b));
}

/** Intersection of infinite lines p + t*r and q + u*s. */
export function lineIntersect(p: Vec2, r: Vec2, q: Vec2, s: Vec2): Vec2 | null {
  const d = cross(r, s);
  if (Math.abs(d) < 1e-9) return null;
  const t = cross(sub(q, p), s) / d;
  return add(p, scale(r, t));
}

/** Proper or touching intersection of segments a-b and c-d; returns point and params. */
export function segmentIntersect(a: Vec2, b: Vec2, c: Vec2, d: Vec2): { p: Vec2; t: number; u: number } | null {
  const r = sub(b, a);
  const s = sub(d, c);
  const den = cross(r, s);
  if (Math.abs(den) < 1e-9) return null;
  const t = cross(sub(c, a), s) / den;
  const u = cross(sub(c, a), r) / den;
  const tol = 1e-9;
  if (t < -tol || t > 1 + tol || u < -tol || u > 1 + tol) return null;
  return { p: add(a, scale(r, t)), t, u };
}

/** Distance from point to polygon boundary. */
export function distToPolygon(p: Vec2, pts: Vec2[]): number {
  let best = Infinity;
  for (let i = 0; i < pts.length; i++) best = Math.min(best, distToSegment(p, pts[i], pts[(i + 1) % pts.length]));
  return best;
}

/** Edges closer to parallel than this (sine of the angle, about 0.006°) count as one straight line. */
const STRAIGHT = 1e-4;

/**
 * Offset a simple polygon by a per-edge distance (positive = outward for the polygon's winding
 * as returned by `outwardSign`). Edges keep their direction; consecutive offset lines are intersected.
 * A straight run with two distances gets a step, so the result can have more points than the input.
 */
export function offsetPolygon(pts: Vec2[], distances: number[] | number): Vec2[] {
  const n = pts.length;
  if (n < 3) return pts.slice();
  const ds = typeof distances === 'number' ? new Array(n).fill(distances) : distances;
  // Normal pointing outward: for clockwise-on-screen polygons (signedArea > 0), outward is -perp.
  const sgn = signedArea(pts) > 0 ? -1 : 1;
  const lines: { p: Vec2; end: Vec2; d: Vec2 }[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % n];
    const d = norm(sub(b, a));
    const nrm = scale(perp(d), sgn * ds[i]);
    lines.push({ p: add(a, nrm), end: add(b, nrm), d });
  }
  const out: Vec2[] = [];
  for (let i = 0; i < n; i++) {
    const prev = lines[(i - 1 + n) % n];
    const cur = lines[i];
    // A wall can carry on in line at another thickness. Rounding leaves the two edges a hair off
    // parallel, so they would meet kilometres away: step from one offset to the other instead.
    const x = Math.abs(cross(prev.d, cur.d)) < STRAIGHT ? null : lineIntersect(prev.p, prev.d, cur.p, cur.d);
    if (x) out.push(x);
    else out.push(prev.end, cur.p);
  }
  return out;
}

/** Remove consecutive duplicate and collinear points. */
export function simplifyPolygon(pts: Vec2[], tol = 0.5): Vec2[] {
  let out = pts.filter((p, i) => !eq(p, pts[(i + 1) % pts.length], tol));
  let changed = true;
  while (changed && out.length > 3) {
    changed = false;
    for (let i = 0; i < out.length; i++) {
      const a = out[(i - 1 + out.length) % out.length];
      const b = out[i];
      const c = out[(i + 1) % out.length];
      if (Math.abs(cross(sub(b, a), sub(c, b))) < tol * Math.max(1, dist(a, c))) {
        out = out.filter((_, j) => j !== i);
        changed = true;
        break;
      }
    }
  }
  return out;
}

export function snapToGrid(p: Vec2, step: number): Vec2 {
  return { x: Math.round(p.x / step) * step, y: Math.round(p.y / step) * step };
}

/** Oriented rectangle corners from centre, length (along rotation), width. */
export function rectCorners(center: Vec2, length: number, width: number, rotationDeg: number): Vec2[] {
  const hl = length / 2;
  const hw = width / 2;
  const local = [v(-hl, -hw), v(hl, -hw), v(hl, hw), v(-hl, hw)];
  return local.map((p) => add(rotate(p, rotationDeg), center));
}

export function polygonEdges(pts: Vec2[]): [Vec2, Vec2][] {
  return pts.map((p, i) => [p, pts[(i + 1) % pts.length]] as [Vec2, Vec2]);
}

/** Minimum distance between two segments (0 if they intersect). */
export function segmentDistance(a: Vec2, b: Vec2, c: Vec2, d: Vec2): number {
  if (segmentIntersect(a, b, c, d)) return 0;
  return Math.min(distToSegment(a, c, d), distToSegment(b, c, d), distToSegment(c, a, b), distToSegment(d, a, b));
}
