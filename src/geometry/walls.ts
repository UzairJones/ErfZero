// Wall outlines with mitred joins, and wall pieces split around openings.
import type { Id, Opening, Vec2, Wall } from '../model/types';
import { add, dist, lineIntersect, norm, perp, scale, sub } from './geom';

export interface WallOutline {
  wall: Wall;
  dir: Vec2;
  /** perp(dir): the "1" side of the wall. */
  n: Vec2;
  length: number;
  /** Corners: a1/b1 on the +n side, a2/b2 on the -n side. */
  a1: Vec2;
  a2: Vec2;
  b1: Vec2;
  b2: Vec2;
}

const NODE_TOL = 1; // mm

interface Incident {
  wall: Wall;
  end: 'a' | 'b';
  u: Vec2;
  angle: number;
}

function nodeKey(p: Vec2): string {
  return `${Math.round(p.x / NODE_TOL)}:${Math.round(p.y / NODE_TOL)}`;
}

/** Compute mitred outlines for all walls of one level. */
export function computeWallOutlines(walls: Wall[]): Map<Id, WallOutline> {
  const nodes = new Map<string, { p: Vec2; inc: Incident[] }>();
  const findNode = (p: Vec2) => {
    const key = nodeKey(p);
    let node = nodes.get(key);
    if (!node) {
      // tolerate rounding at cell borders: look in the neighbouring cells only
      const cx = Math.round(p.x / NODE_TOL);
      const cy = Math.round(p.y / NODE_TOL);
      for (let dx = -1; dx <= 1 && !node; dx++) {
        for (let dy = -1; dy <= 1 && !node; dy++) {
          const nb = nodes.get(`${cx + dx}:${cy + dy}`);
          if (nb && dist(nb.p, p) <= NODE_TOL) node = nb;
        }
      }
    }
    if (!node) {
      node = { p, inc: [] };
      nodes.set(key, node);
    }
    return node;
  };

  for (const w of walls) {
    if (dist(w.a, w.b) < 1) continue;
    const d = norm(sub(w.b, w.a));
    const na = findNode(w.a);
    na.inc.push({ wall: w, end: 'a', u: d, angle: Math.atan2(d.y, d.x) });
    const nb = findNode(w.b);
    const ub = scale(d, -1);
    nb.inc.push({ wall: w, end: 'b', u: ub, angle: Math.atan2(ub.y, ub.x) });
  }

  // corners per wall end, in the outgoing frame: plus = P + perp(u)*t/2 side, minus = opposite.
  const corners = new Map<string, { plus: Vec2; minus: Vec2 }>();
  for (const node of nodes.values()) {
    const inc = node.inc.sort((x, y) => x.angle - y.angle);
    const P = node.p;
    const k = inc.length;
    const square = (i: Incident) => ({
      plus: add(P, scale(perp(i.u), i.wall.thickness / 2)),
      minus: add(P, scale(perp(i.u), -i.wall.thickness / 2)),
    });
    if (k === 1) {
      corners.set(`${inc[0].wall.id}:${inc[0].end}`, square(inc[0]));
      continue;
    }
    // Corner between incident i (its plus side) and incident i+1 (its minus side). Parallel
    // neighbours (a straight continuation) and very acute mitres fall back to square ends.
    const between: (Vec2 | null)[] = [];
    for (let i = 0; i < k; i++) {
      const A = inc[i];
      const B = inc[(i + 1) % k];
      const pA = add(P, scale(perp(A.u), A.wall.thickness / 2));
      const pB = add(P, scale(perp(B.u), -B.wall.thickness / 2));
      const c = lineIntersect(pA, A.u, pB, B.u);
      const limit = 3 * Math.max(A.wall.thickness, B.wall.thickness);
      between.push(c && dist(c, P) <= limit ? c : null);
    }
    for (let i = 0; i < k; i++) {
      const me = inc[i];
      const sq = square(me);
      corners.set(`${me.wall.id}:${me.end}`, {
        plus: between[i] ?? sq.plus,
        minus: between[(i - 1 + k) % k] ?? sq.minus,
      });
    }
  }

  const out = new Map<Id, WallOutline>();
  for (const w of walls) {
    const length = dist(w.a, w.b);
    if (length < 1) continue;
    const dir = norm(sub(w.b, w.a));
    const n = perp(dir);
    const ca = corners.get(`${w.id}:a`);
    const cb = corners.get(`${w.id}:b`);
    const ht = w.thickness / 2;
    const a1 = ca?.plus ?? add(w.a, scale(n, ht));
    const a2 = ca?.minus ?? add(w.a, scale(n, -ht));
    // at end b the outgoing direction is -dir, so its plus side is the -n side
    const b2 = cb?.plus ?? add(w.b, scale(n, -ht));
    const b1 = cb?.minus ?? add(w.b, scale(n, ht));
    out.set(w.id, { wall: w, dir, n, length, a1, a2, b1, b2 });
  }
  return out;
}

export function outlinePolygon(o: WallOutline): Vec2[] {
  return [o.a1, o.b1, o.b2, o.a2];
}

export interface WallPiece {
  poly: Vec2[];
  z0: number;
  z1: number;
  kind: 'solid' | 'sill' | 'head';
}

export interface OpeningSpan {
  opening: Opening;
  s0: number;
  s1: number;
}

/** Openings hosted by a wall, as clipped and sorted spans along the wall (mm from wall start). */
export function openingSpans(o: WallOutline, openings: Opening[]): OpeningSpan[] {
  return openings
    .filter((op) => op.wallId === o.wall.id)
    .map((op) => ({
      opening: op,
      s0: Math.max(0, op.offset - op.width / 2),
      s1: Math.min(o.length, op.offset + op.width / 2),
    }))
    .filter((s) => s.s1 - s.s0 > 1)
    .sort((x, y) => x.s0 - y.s0);
}

export function pointOnSide(o: WallOutline, s: number, side: 1 | -1 | 0): Vec2 {
  const base = add(o.wall.a, scale(o.dir, s));
  return side === 0 ? base : add(base, scale(o.n, (side * o.wall.thickness) / 2));
}

/** Solid wall pieces in plan with vertical extents, cut around openings (heights relative to wall base). */
export function wallPieces(o: WallOutline, openings: Opening[]): WallPiece[] {
  const spans = openingSpans(o, openings);
  const H = o.wall.height;
  const pieces: WallPiece[] = [];
  // merge overlapping spans for the solid computation
  const merged: { s0: number; s1: number }[] = [];
  for (const sp of spans) {
    const last = merged[merged.length - 1];
    if (last && sp.s0 <= last.s1) last.s1 = Math.max(last.s1, sp.s1);
    else merged.push({ s0: sp.s0, s1: sp.s1 });
  }
  const solids: { s0: number; s1: number }[] = [];
  let cursor = 0;
  for (const m of merged) {
    if (m.s0 > cursor + 0.5) solids.push({ s0: cursor, s1: m.s0 });
    cursor = Math.max(cursor, m.s1);
  }
  if (cursor < o.length - 0.5) solids.push({ s0: cursor, s1: o.length });

  const sidePts = (s: number, atStart: boolean): [Vec2, Vec2] => {
    if (s <= 0.5 && atStart) return [o.a1, o.a2];
    if (s >= o.length - 0.5 && !atStart) return [o.b1, o.b2];
    return [pointOnSide(o, s, 1), pointOnSide(o, s, -1)];
  };

  for (const s of solids) {
    const [p1, p2] = sidePts(s.s0, true);
    const [q1, q2] = sidePts(s.s1, false);
    pieces.push({ poly: [p1, q1, q2, p2], z0: 0, z1: H, kind: 'solid' });
  }
  for (const sp of spans) {
    const op = sp.opening;
    const rect = [pointOnSide(o, sp.s0, 1), pointOnSide(o, sp.s1, 1), pointOnSide(o, sp.s1, -1), pointOnSide(o, sp.s0, -1)];
    const sill = op.type === 'door' ? 0 : Math.max(0, op.sill);
    const head = Math.min(H, sill + op.height);
    if (sill > 1) pieces.push({ poly: rect, z0: 0, z1: sill, kind: 'sill' });
    if (head < H - 1) pieces.push({ poly: rect, z0: head, z1: H, kind: 'head' });
  }
  return pieces;
}

/** Plan position of an opening centre and its orientation. */
export function openingFrame(wall: Wall, op: Opening): { center: Vec2; dir: Vec2; n: Vec2 } {
  const dir = norm(sub(wall.b, wall.a));
  return { center: add(wall.a, scale(dir, op.offset)), dir, n: perp(dir) };
}

export function clampOpeningOffset(wall: Wall, width: number, offset: number): number {
  const L = dist(wall.a, wall.b);
  const half = Math.min(width / 2, L / 2);
  return Math.max(half, Math.min(L - half, offset));
}

export function wallLength(w: Wall): number {
  return dist(w.a, w.b);
}
