// Planar graph of wall centrelines: finds enclosed rooms and building outlines.
import type { Vec2, Wall } from '../model/types';
import { area, dist, offsetPolygon, pointInPolygon, segmentIntersect, signedArea, simplifyPolygon } from './geom';

interface GVertex {
  p: Vec2;
  out: number[]; // half-edge indices
}

interface HalfEdge {
  from: number;
  to: number;
  thickness: number;
  angle: number;
  twin: number;
  used: boolean;
}

export interface Face {
  points: Vec2[];
  thickness: number[]; // thickness of the wall along each edge (points[i] -> points[i+1])
  signedArea: number;
}

const TOL = 1;

/** Build faces from wall centrelines (splitting at crossings and T-junctions, pruning dangling ends). */
export function wallFaces(walls: Wall[]): Face[] {
  const segs = walls.filter((w) => dist(w.a, w.b) > TOL).map((w) => ({ a: w.a, b: w.b, t: w.thickness }));
  // split parameters per segment
  const splits: number[][] = segs.map(() => [0, 1]);
  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const x = segmentIntersect(segs[i].a, segs[i].b, segs[j].a, segs[j].b);
      if (x) {
        splits[i].push(x.t);
        splits[j].push(x.u);
      } else {
        // endpoint touching within tolerance (T-junction slightly short / long)
        for (const [si, sj] of [[i, j], [j, i]] as const) {
          for (const end of [segs[si].a, segs[si].b]) {
            const s = segs[sj];
            const L = dist(s.a, s.b);
            const t = ((end.x - s.a.x) * (s.b.x - s.a.x) + (end.y - s.a.y) * (s.b.y - s.a.y)) / (L * L);
            if (t > 0 && t < 1) {
              const px = s.a.x + (s.b.x - s.a.x) * t;
              const py = s.a.y + (s.b.y - s.a.y) * t;
              if (Math.hypot(px - end.x, py - end.y) <= TOL * 2) splits[sj].push(t);
            }
          }
        }
      }
    }
  }

  const verts: GVertex[] = [];
  const grid = new Map<string, number[]>();
  const cell = (x: number, y: number) => `${Math.floor(x / 10)}:${Math.floor(y / 10)}`;
  const vIndex = (p: Vec2): number => {
    const cx = Math.floor(p.x / 10);
    const cy = Math.floor(p.y / 10);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (const i of grid.get(`${cx + dx}:${cy + dy}`) ?? []) if (dist(verts[i].p, p) <= TOL) return i;
      }
    }
    verts.push({ p: { x: p.x, y: p.y }, out: [] });
    const key = cell(p.x, p.y);
    grid.set(key, [...(grid.get(key) ?? []), verts.length - 1]);
    return verts.length - 1;
  };

  const edgeSet = new Set<string>();
  const half: HalfEdge[] = [];
  segs.forEach((s, i) => {
    const ts = [...new Set(splits[i].map((t) => Math.round(t * 1e6) / 1e6))].sort((x, y) => x - y);
    for (let k = 0; k < ts.length - 1; k++) {
      const p = { x: s.a.x + (s.b.x - s.a.x) * ts[k], y: s.a.y + (s.b.y - s.a.y) * ts[k] };
      const q = { x: s.a.x + (s.b.x - s.a.x) * ts[k + 1], y: s.a.y + (s.b.y - s.a.y) * ts[k + 1] };
      if (dist(p, q) <= TOL) continue;
      const u = vIndex(p);
      const w = vIndex(q);
      if (u === w) continue;
      const key = u < w ? `${u}-${w}` : `${w}-${u}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      const h1 = half.length;
      half.push({ from: u, to: w, thickness: s.t, angle: 0, twin: h1 + 1, used: false });
      half.push({ from: w, to: u, thickness: s.t, angle: 0, twin: h1, used: false });
    }
  });

  // prune dangling edges iteratively
  const alive = half.map(() => true);
  const degree = verts.map(() => 0);
  half.forEach((h) => degree[h.from]++);
  let changed = true;
  while (changed) {
    changed = false;
    for (let i = 0; i < half.length; i += 2) {
      if (!alive[i]) continue;
      const h = half[i];
      if (degree[h.from] <= 1 || degree[h.to] <= 1) {
        alive[i] = alive[i + 1] = false;
        degree[h.from]--;
        degree[h.to]--;
        changed = true;
      }
    }
  }

  half.forEach((h, i) => {
    if (!alive[i]) return;
    const a = verts[h.from].p;
    const b = verts[h.to].p;
    h.angle = Math.atan2(b.y - a.y, b.x - a.x);
    verts[h.from].out.push(i);
  });
  for (const vtx of verts) vtx.out.sort((x, y) => half[x].angle - half[y].angle);

  const faces: Face[] = [];
  for (let start = 0; start < half.length; start++) {
    if (!alive[start] || half[start].used) continue;
    const pts: Vec2[] = [];
    const th: number[] = [];
    let h = start;
    let guard = 0;
    while (!half[h].used && guard++ < 10000) {
      half[h].used = true;
      pts.push(verts[half[h].from].p);
      th.push(half[h].thickness);
      // next: at the end vertex, the outgoing edge just before the twin in angular order
      const vtx = verts[half[h].to];
      const twin = half[h].twin;
      const idx = vtx.out.indexOf(twin);
      const nextIdx = (idx - 1 + vtx.out.length) % vtx.out.length;
      h = vtx.out[nextIdx];
    }
    if (pts.length >= 3) faces.push({ points: pts, thickness: th, signedArea: signedArea(pts) });
  }
  return faces;
}

function cleanFace(face: Face): Face {
  // merge collinear runs with equal thickness so offsets intersect cleanly
  const pts = face.points;
  const n = pts.length;
  const keepPts: Vec2[] = [];
  const keepTh: number[] = [];
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const cur = pts[i];
    const next = pts[(i + 1) % n];
    const cr = (cur.x - prev.x) * (next.y - cur.y) - (cur.y - prev.y) * (next.x - cur.x);
    const collinear = Math.abs(cr) < 1e-6 * dist(prev, cur) * dist(cur, next) + 1e-9;
    const sameTh = face.thickness[(i - 1 + n) % n] === face.thickness[i];
    if (collinear && sameTh) continue;
    keepPts.push(cur);
    keepTh.push(face.thickness[i]);
  }
  // thickness must follow the kept points: thickness of edge starting at each kept point
  return { points: keepPts, thickness: keepTh, signedArea: face.signedArea };
}

/** Net room polygon (inside wall faces) of the enclosed region containing p, or null. */
export function detectRoomAt(walls: Wall[], p: Vec2): Vec2[] | null {
  const faces = wallFaces(walls).filter((f) => f.signedArea > 0);
  let best: Face | null = null;
  for (const f of faces) {
    if (pointInPolygon(p, f.points) && (!best || f.signedArea < best.signedArea)) best = f;
  }
  if (!best) return null;
  const clean = cleanFace(best);
  const inner = offsetPolygon(clean.points, clean.thickness.map((t) => -t / 2));
  const simple = simplifyPolygon(inner);
  return simple.length >= 3 && area(simple) > 1000 ? simple : null;
}

/** Outer outlines (outside faces of external walls) of every closed wall group. */
export function buildingOutlines(walls: Wall[]): Vec2[][] {
  const faces = wallFaces(walls).filter((f) => f.signedArea < 0);
  return faces
    .map((f) => {
      const clean = cleanFace(f);
      return simplifyPolygon(offsetPolygon(clean.points, clean.thickness.map((t) => t / 2)));
    })
    .filter((pts) => pts.length >= 3);
}

/** All enclosed rooms (net polygons). */
export function allRoomPolygons(walls: Wall[]): Vec2[][] {
  const faces = wallFaces(walls).filter((f) => f.signedArea > 0);
  return faces
    .map((f) => {
      const clean = cleanFace(f);
      return simplifyPolygon(offsetPolygon(clean.points, clean.thickness.map((t) => -t / 2)));
    })
    .filter((pts) => pts.length >= 3 && area(pts) > 1000);
}
