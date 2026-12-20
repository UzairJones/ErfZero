// Plan drawing primitives shared by the on-screen editor and the exported drawing sheets.
import type {
  Column, Dimension, Fixture, Id, Label, Opening, Pipe, Project, Roof, Room, Slab, Stair, UnitSystem, Vec2, Wall,
} from '../model/types';
import {
  add, angleDeg, area, bounds, centroid, cross, dist, mid, norm, offsetPolygon, perp, polygonEdges, rotate, scale, sub,
  type Bounds,
} from '../geometry/geom';
import { computeWallOutlines, pointOnSide, wallPieces, type WallOutline } from '../geometry/walls';
import { roofEavesFootprint, roofPlanLines } from '../geometry/roof';
import { fmtArea, fmtLength } from '../model/units';
import { sortedLevels } from '../model/areas';

export type Prim =
  | { t: 'poly'; pts: Vec2[]; closed: boolean; cls: string; id?: Id }
  | { t: 'path'; d: string; cls: string; id?: Id }
  | { t: 'circle'; c: Vec2; r: number; cls: string; id?: Id }
  | { t: 'text'; at: Vec2; text: string; size: number; cls: string; anchor?: 'start' | 'middle' | 'end'; angle?: number; id?: Id; sub?: string; maxW?: number };

export interface PlanOptions {
  levelId: Id;
  units: UnitSystem;
  showSite?: boolean;
  showUnderlay?: boolean;
  showRooms?: boolean;
  showRoof?: boolean;
  /** Ridge and hip lines inside the roof outline (default true). */
  roofLines?: boolean;
  showFixtures?: boolean;
  showPipes?: boolean;
  showDims?: boolean;
  showLabels?: boolean;
  /** Only electrical, or only plumbing fixtures (for services layouts). */
  fixtureFilter?: 'all' | 'electrical' | 'plumbing' | 'none';
}

export const ELECTRICAL = new Set(['socket', 'socket-double', 'light', 'switch', 'db', 'isolator', 'stove', 'data', 'smoke-detector', 'extractor']);
export const FIRE = new Set(['extinguisher', 'hose-reel']);

const ellipsePts = (cx: number, cy: number, rx: number, ry: number, n = 28): Vec2[] =>
  Array.from({ length: n }, (_, i) => {
    const a = (i / n) * Math.PI * 2;
    return { x: cx + rx * Math.cos(a), y: cy + ry * Math.sin(a) };
  });

/** Half-disc on the room side (+y) of a wall-mounted point, centred at (cx, 0). */
const semi = (cx: number, r: number, n = 12): Vec2[] =>
  Array.from({ length: n + 1 }, (_, i) => {
    const a = (i / n) * Math.PI;
    return { x: cx + r * Math.cos(a), y: r * Math.sin(a) };
  });

const rectPts = (x: number, y: number, w: number, h: number): Vec2[] => [
  { x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h },
];

function arcPath(center: Vec2, from: Vec2, to: Vec2, r: number): string {
  const sweep = cross(sub(from, center), sub(to, center)) > 0 ? 1 : 0;
  return `M${from.x} ${from.y} A${r} ${r} 0 0 ${sweep} ${to.x} ${to.y}`;
}

function readableAngle(deg: number): number {
  let a = deg;
  while (a > 90) a -= 180;
  while (a <= -90) a += 180;
  return a;
}

/** Symbol for a fixture in local coordinates (mm, y towards the room, wall at negative y). */
function fixtureSymbol(f: Fixture): Prim[] {
  const local: Prim[] = [];
  const P = (pts: Vec2[], closed = true, cls = 'fx') => local.push({ t: 'poly', pts, closed, cls });
  const C = (x: number, y: number, r: number, cls = 'fx') => local.push({ t: 'circle', c: { x, y }, r, cls });
  const T = (x: number, y: number, text: string, size = 1.6) => local.push({ t: 'text', at: { x, y }, text, size, cls: 'fx-text' });
  switch (f.kind) {
    case 'wc': P(rectPts(-225, -330, 450, 170)); P(ellipsePts(0, 40, 190, 240)); break;
    case 'basin': P(rectPts(-250, -200, 500, 380)); P(ellipsePts(0, 0, 170, 120)); break;
    case 'shower': P(rectPts(-450, -450, 900, 900)); P([{ x: -450, y: -450 }, { x: 450, y: 450 }], false); P([{ x: 450, y: -450 }, { x: -450, y: 450 }], false); C(0, 0, 45); break;
    case 'bath': P(rectPts(-850, -350, 1700, 700)); P(rectPts(-780, -280, 1560, 560)); C(-690, 0, 35); break;
    case 'sink': P(rectPts(-500, -250, 1000, 480)); P(rectPts(-450, -200, 420, 380)); P(rectPts(30, -200, 420, 380)); break;
    case 'urinal': P(rectPts(-200, -220, 400, 120)); P(ellipsePts(0, 0, 160, 130)); break;
    case 'geyser': C(0, 0, 280); T(0, 0, f.geyserType === 'heat-pump' ? 'HP' : f.geyserType === 'solar' || f.geyserType === 'solar-electric' ? 'SWH' : f.geyserType === 'gas' ? 'GAS' : 'GEY', 1.5); break;
    case 'washing-machine': P(rectPts(-300, -300, 600, 600)); C(0, 0, 200); break;
    case 'dishwasher': P(rectPts(-300, -300, 600, 600)); T(0, 0, 'DW'); break;
    case 'gully': P(rectPts(-150, -150, 300, 300)); P([{ x: -150, y: 0 }, { x: 150, y: 0 }], false); P([{ x: 0, y: -150 }, { x: 0, y: 150 }], false); T(0, 300, 'G', 1.5); break;
    case 'rodding-eye': C(0, 0, 110); T(0, 0, 'RE', 1.2); break;
    case 'inspection-eye': C(0, 0, 110); T(0, 0, 'IE', 1.2); break;
    case 'vent-valve': C(0, 0, 110); T(0, 0, 'VV', 1.2); break;
    case 'sewer-connection': C(0, 0, 160); C(0, 0, 100); T(0, 320, 'SEWER', 1.5); break;
    case 'stopcock': P([{ x: -150, y: -90 }, { x: 150, y: 90 }, { x: 150, y: -90 }, { x: -150, y: 90 }]); T(0, 260, 'SC', 1.4); break;
    case 'tap': C(0, 0, 60); P([{ x: 0, y: -60 }, { x: 0, y: -200 }], false); break;
    case 'socket': P(semi(0, 120), true, 'fx-elec'); P([{ x: 0, y: 120 }, { x: 0, y: 220 }], false, 'fx-elec'); break;
    case 'socket-double':
      P(semi(-140, 110), true, 'fx-elec');
      P(semi(140, 110), true, 'fx-elec');
      P([{ x: -140, y: 110 }, { x: -140, y: 200 }], false, 'fx-elec'); P([{ x: 140, y: 110 }, { x: 140, y: 200 }], false, 'fx-elec');
      break;
    case 'light': C(0, 0, 150, 'fx-elec'); P([{ x: -106, y: -106 }, { x: 106, y: 106 }], false, 'fx-elec'); P([{ x: 106, y: -106 }, { x: -106, y: 106 }], false, 'fx-elec'); break;
    case 'switch': C(0, 0, 55, 'fx-elec'); P([{ x: 40, y: -40 }, { x: 180, y: -180 }], false, 'fx-elec'); break;
    case 'db': P(rectPts(-300, -120, 600, 240), true, 'fx-elec'); P(rectPts(-300, -120, 300, 240), true, 'fx-solid'); T(0, 280, 'DB', 1.5); break;
    case 'isolator': P(rectPts(-120, -120, 240, 240), true, 'fx-elec'); T(0, 0, 'I', 1.4); break;
    case 'stove': P(rectPts(-300, -300, 600, 600), true, 'fx-elec'); for (const [x, y] of [[-140, -140], [140, -140], [-140, 140], [140, 140]]) C(x, y, 70, 'fx-elec'); break;
    case 'data': P([{ x: 0, y: -130 }, { x: 130, y: 110 }, { x: -130, y: 110 }], true, 'fx-elec'); T(0, 20, 'D', 1.2); break;
    case 'smoke-detector': C(0, 0, 130, 'fx-elec'); T(0, 0, 'S', 1.3); break;
    case 'extractor': C(0, 0, 160, 'fx-elec'); T(0, 0, 'EF', 1.2); break;
    case 'extinguisher': P(rectPts(-110, -200, 220, 400), true, 'fx-fire'); T(0, 330, 'FE', 1.4); break;
    case 'hose-reel': C(0, 0, 250, 'fx-fire'); T(0, 0, 'HR', 1.4); break;
    default: C(0, 0, 120); break;
  }
  const tf = (pt: Vec2) => add(rotate(pt, f.rotation), f.at);
  return local.map((pr) => {
    switch (pr.t) {
      case 'poly': return { ...pr, pts: pr.pts.map(tf), id: f.id };
      case 'circle': return { ...pr, c: tf(pr.c), id: f.id };
      case 'text': return { ...pr, at: tf(pr.at), id: f.id };
      default: return { ...pr, id: f.id };
    }
  });
}

function doorPrims(o: WallOutline, op: Opening): Prim[] {
  const out: Prim[] = [];
  const s0 = Math.max(0, op.offset - op.width / 2);
  const s1 = Math.min(o.length, op.offset + op.width / 2);
  const f: 1 | -1 = op.flip ? -1 : 1;
  const nf = scale(o.n, f);
  const id = op.id;
  if (op.doorKind === 'hinged' || op.doorKind === 'double') {
    const leaves: [number, number, number][] = op.doorKind === 'double'
      ? [[s0, (s0 + s1) / 2, (s1 - s0) / 2], [s1, (s0 + s1) / 2, (s1 - s0) / 2]]
      : [op.hingeRight ? [s1, s0, s1 - s0] : [s0, s1, s1 - s0]];
    for (const [sh, so, w] of leaves) {
      const H = pointOnSide(o, sh, f);
      const L = add(H, scale(nf, w));
      const J = pointOnSide(o, so, f);
      out.push({ t: 'poly', pts: [H, L], closed: false, cls: 'door-leaf', id });
      out.push({ t: 'path', d: arcPath(H, L, J, w), cls: 'door-swing', id });
    }
  } else if (op.doorKind === 'sliding') {
    const a = pointOnSide(o, s0, 0);
    const b = pointOnSide(o, s1, 0);
    const d = norm(sub(b, a));
    const m = op.offset;
    const off = scale(o.n, 25);
    const c = add(o.wall.a, scale(o.dir, m));
    out.push({ t: 'poly', pts: [add(a, off), add(add(c, scale(d, 60)), off)], closed: false, cls: 'door-leaf', id });
    out.push({ t: 'poly', pts: [sub(add(c, scale(d, -60)), off), sub(b, off)], closed: false, cls: 'door-leaf', id });
  } else if (op.doorKind === 'garage') {
    out.push({ t: 'poly', pts: [pointOnSide(o, s0, 0), pointOnSide(o, s1, 0)], closed: false, cls: 'door-garage', id });
  } else {
    out.push({ t: 'poly', pts: [pointOnSide(o, s0, 0), pointOnSide(o, s1, 0)], closed: false, cls: 'opening-head', id });
  }
  return out;
}

function windowPrims(o: WallOutline, op: Opening): Prim[] {
  const s0 = Math.max(0, op.offset - op.width / 2);
  const s1 = Math.min(o.length, op.offset + op.width / 2);
  const id = op.id;
  const g = Math.min(20, o.wall.thickness / 6) / (o.wall.thickness / 2);
  const line = (k: number) => ({ t: 'poly' as const, pts: [pointOnSide(o, s0, 0), pointOnSide(o, s1, 0)].map((pt) => add(pt, scale(o.n, (k * o.wall.thickness) / 2))), closed: false, cls: 'window', id });
  return [
    { t: 'poly', pts: [pointOnSide(o, s0, 1), pointOnSide(o, s1, 1), pointOnSide(o, s1, -1), pointOnSide(o, s0, -1)], closed: true, cls: 'window-bg', id },
    line(1), line(-1), line(g), line(-g),
  ];
}

function stairPrims(s: Stair, units: UnitSystem): Prim[] {
  const out: Prim[] = [];
  const tf = (x: number, y: number) => add(rotate({ x, y }, s.rotation), s.at);
  const hw = s.width / 2;
  out.push({ t: 'poly', pts: [tf(0, -hw), tf(s.run, -hw), tf(s.run, hw), tf(0, hw)], closed: true, cls: 'stair', id: s.id });
  const treads = Math.max(1, s.risers - 1);
  for (let i = 1; i < treads; i++) {
    const x = (s.run / treads) * i;
    out.push({ t: 'poly', pts: [tf(x, -hw), tf(x, hw)], closed: false, cls: 'stair-line', id: s.id });
  }
  out.push({ t: 'poly', pts: [tf(150, 0), tf(s.run - 150, 0)], closed: false, cls: 'stair-arrow', id: s.id });
  out.push({ t: 'poly', pts: [tf(s.run - 350, -120), tf(s.run - 150, 0), tf(s.run - 350, 120)], closed: false, cls: 'stair-arrow', id: s.id });
  out.push({ t: 'text', at: tf(s.run / 2, -hw - 250), text: `UP ${s.risers}R`, size: 2, cls: 'note', id: s.id, angle: readableAngle(s.rotation), sub: fmtLength(s.width, units) });
  return out;
}

export function dimensionPrims(dm: Dimension, units: UnitSystem, cls = 'dim'): Prim[] {
  const d = norm(sub(dm.b, dm.a));
  if (!d.x && !d.y) return [];
  const n = perp(d);
  const a2 = add(dm.a, scale(n, dm.offset));
  const b2 = add(dm.b, scale(n, dm.offset));
  const sgn = Math.sign(dm.offset) || 1;
  const over = scale(n, 120 * sgn);
  const tick = scale(norm(add(d, n)), 90);
  const id = dm.id || undefined;
  const txtPos = add(mid(a2, b2), scale(n, 130 * sgn));
  return [
    { t: 'poly', pts: [add(dm.a, scale(n, 60 * sgn)), add(a2, over)], closed: false, cls: `${cls}-ext`, id },
    { t: 'poly', pts: [add(dm.b, scale(n, 60 * sgn)), add(b2, over)], closed: false, cls: `${cls}-ext`, id },
    { t: 'poly', pts: [a2, b2], closed: false, cls, id },
    { t: 'poly', pts: [sub(a2, tick), add(a2, tick)], closed: false, cls: `${cls}-tick`, id },
    { t: 'poly', pts: [sub(b2, tick), add(b2, tick)], closed: false, cls: `${cls}-tick`, id },
    { t: 'text', at: txtPos, text: units === 'metric' ? String(Math.round(dist(dm.a, dm.b))) : fmtLength(dist(dm.a, dm.b), units), size: 2.2, cls: 'dim-text', angle: readableAngle(angleDeg(d)), id },
  ];
}

export interface PlanResult {
  prims: Prim[];
  bounds: Bounds;
  outlines: Map<Id, WallOutline>;
}

export function buildPlan(p: Project, o: PlanOptions): PlanResult {
  const prims: Prim[] = [];
  const els = Object.values(p.elements).filter((e) => e.levelId === o.levelId);
  const walls = els.filter((e): e is Wall => e.type === 'wall');
  const openings = els.filter((e): e is Opening => e.type === 'door' || e.type === 'window');
  const outlines = computeWallOutlines(walls);
  const units = o.units;

  // site and building lines
  if (o.showSite !== false && p.site.boundary.length >= 3) {
    const b = p.site.boundary;
    prims.push({ t: 'poly', pts: b, closed: true, cls: 'site', id: 'site' });
    const z = p.site.zoning;
    const d = polygonEdges(b).map((_, i) => {
      const k = p.site.edgeKinds[i] ?? 'side';
      return -(k === 'street' ? z.streetSetback : k === 'rear' ? z.rearSetback : z.sideSetback);
    });
    if (d.some((x) => x !== 0)) prims.push({ t: 'poly', pts: offsetPolygon(b, d), closed: true, cls: 'buildline' });
    polygonEdges(b).forEach(([a, c], i) => {
      const k = p.site.edgeKinds[i] ?? 'side';
      const m = mid(a, c);
      const inward = scale(perp(norm(sub(c, a))), 500);
      const inside = { x: m.x + inward.x, y: m.y + inward.y };
      const cen = centroid(b);
      const toward = dist(inside, cen) < dist(m, cen) ? inside : sub(m, inward);
      prims.push({ t: 'text', at: toward, text: `${k.toUpperCase()} ${fmtLength(dist(a, c), units, { metres: true })}`, size: 2, cls: 'site-text', angle: readableAngle(angleDeg(sub(c, a))) });
    });
  }

  // underlay: walls of the level below
  if (o.showUnderlay) {
    const levels = sortedLevels(p);
    const idx = levels.findIndex((l) => l.id === o.levelId);
    if (idx > 0) {
      const below = Object.values(p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === levels[idx - 1].id);
      for (const ol of computeWallOutlines(below).values()) prims.push({ t: 'poly', pts: [ol.a1, ol.b1, ol.b2, ol.a2], closed: true, cls: 'underlay' });
    }
  }

  for (const s of els.filter((e): e is Slab => e.type === 'slab')) prims.push({ t: 'poly', pts: s.points, closed: true, cls: s.groundBearing ? 'slab' : 'slab slab-susp', id: s.id });

  if (o.showRooms !== false) {
    for (const r of els.filter((e): e is Room => e.type === 'room')) {
      prims.push({ t: 'poly', pts: r.points, closed: true, cls: `room room-${r.usage}`, id: r.id });
    }
  }

  for (const c of els.filter((e): e is Column => e.type === 'column')) {
    const pts = rectPts(-c.width / 2, -c.depth / 2, c.width, c.depth).map((pt) => add(rotate(pt, c.rotation), c.at));
    prims.push({ t: 'poly', pts, closed: true, cls: `column column-${c.material}`, id: c.id });
  }
  for (const s of els.filter((e): e is Stair => e.type === 'stair')) prims.push(...stairPrims(s, units));

  // walls: all outlines first, then fills, so overlapping junctions merge visually
  const strokes: Prim[] = [];
  const fills: Prim[] = [];
  for (const ol of outlines.values()) {
    const pieces = wallPieces(ol, openings).filter((pc) => pc.kind === 'solid');
    for (const pc of pieces) {
      strokes.push({ t: 'poly', pts: pc.poly, closed: true, cls: 'wall-stroke', id: ol.wall.id });
      fills.push({ t: 'poly', pts: pc.poly, closed: true, cls: ol.wall.external ? 'wall-fill' : 'wall-fill wall-int', id: ol.wall.id });
    }
  }
  prims.push(...strokes, ...fills);

  for (const op of openings) {
    const ol = outlines.get(op.wallId);
    if (!ol) continue;
    prims.push(...(op.type === 'door' ? doorPrims(ol, op) : windowPrims(ol, op)));
    if (op.name && op.doorKind !== 'opening') {
      const f = op.flip ? -1 : 1;
      const c = add(ol.wall.a, scale(ol.dir, op.offset));
      const side = op.type === 'window' ? 1 : -f;
      prims.push({ t: 'text', at: add(c, scale(ol.n, side * (ol.wall.thickness / 2 + 280))), text: op.name, size: 1.8, cls: 'tag', id: op.id });
    }
  }

  if (o.showRoof) {
    for (const r of els.filter((e): e is Roof => e.type === 'roof')) {
      prims.push({ t: 'poly', pts: roofEavesFootprint(r), closed: true, cls: 'roof', id: r.id });
      if (o.roofLines !== false) for (const [a, b] of roofPlanLines(r)) prims.push({ t: 'poly', pts: [a, b], closed: false, cls: 'roof-line', id: r.id });
    }
  }

  if (o.showPipes !== false) {
    for (const pp of els.filter((e): e is Pipe => e.type === 'pipe')) {
      prims.push({ t: 'poly', pts: pp.points, closed: false, cls: `pipe pipe-${pp.kind}`, id: pp.id });
      // label on the longest segment
      let best = 0;
      for (let i = 1; i < pp.points.length - 1; i++) if (dist(pp.points[i], pp.points[i + 1]) > dist(pp.points[best], pp.points[best + 1])) best = i;
      if (pp.points.length >= 2 && dist(pp.points[best], pp.points[best + 1]) > 1500) {
        const a = pp.points[best];
        const b = pp.points[best + 1];
        const n = perp(norm(sub(b, a)));
        prims.push({ t: 'text', at: add(mid(a, b), scale(n, 180)), text: `${pp.kind.toUpperCase()} Ø${pp.diameter}${pp.gradient ? ` 1:${pp.gradient}` : ''}`, size: 1.6, cls: `pipe-text pipe-text-${pp.kind}`, angle: readableAngle(angleDeg(sub(b, a))), id: pp.id });
      }
    }
  }

  if (o.showFixtures !== false) {
    const filter = o.fixtureFilter ?? 'all';
    for (const f of els.filter((e): e is Fixture => e.type === 'fixture')) {
      const elec = ELECTRICAL.has(f.kind);
      if (filter === 'none') continue;
      if (filter === 'electrical' && !elec) continue;
      if (filter === 'plumbing' && (elec || FIRE.has(f.kind))) continue;
      prims.push(...fixtureSymbol(f));
    }
  }

  // room labels after fixtures so they sit on top
  if (o.showRooms !== false) {
    for (const r of els.filter((e): e is Room => e.type === 'room')) {
      const rb = bounds(r.points);
      prims.push({ t: 'text', at: centroid(r.points), text: r.name || r.usage, size: 2.5, cls: 'room-text', sub: fmtArea(area(r.points) / 1e6, units, 1), id: r.id, maxW: rb.maxX - rb.minX });
    }
  }

  if (o.showDims !== false) {
    for (const dm of els.filter((e): e is Dimension => e.type === 'dimension')) prims.push(...dimensionPrims(dm, units));
  }
  if (o.showLabels !== false) {
    for (const l of els.filter((e): e is Label => e.type === 'label')) prims.push({ t: 'text', at: l.at, text: l.text, size: l.size, cls: 'label', id: l.id, anchor: 'start' });
  }

  const pts: Vec2[] = [];
  for (const pr of prims) {
    if (pr.t === 'poly') pts.push(...pr.pts);
    else if (pr.t === 'circle') pts.push({ x: pr.c.x - pr.r, y: pr.c.y - pr.r }, { x: pr.c.x + pr.r, y: pr.c.y + pr.r });
    else if (pr.t === 'text') pts.push(pr.at);
  }
  return { prims, bounds: bounds(pts), outlines };
}

/** Bounding box of a single element (for marquee selection and framing). */
export function elementBounds(p: Project, id: Id): Bounds | null {
  const e = p.elements[id];
  if (!e) return null;
  switch (e.type) {
    case 'wall': return bounds([e.a, e.b]);
    case 'room': case 'slab': case 'pipe': return bounds(e.points);
    case 'roof': return bounds(roofEavesFootprint(e));
    case 'column': case 'fixture': case 'label': return bounds([{ x: e.at.x - 300, y: e.at.y - 300 }, { x: e.at.x + 300, y: e.at.y + 300 }]);
    case 'stair': return bounds([e.at, add(e.at, rotate({ x: e.run, y: 0 }, e.rotation))]);
    case 'dimension': return bounds([e.a, e.b]);
    case 'door': case 'window': {
      const w = p.elements[e.wallId];
      if (!w || w.type !== 'wall') return null;
      const d = norm(sub(w.b, w.a));
      const c = add(w.a, scale(d, e.offset));
      return bounds([add(c, scale(d, -e.width / 2)), add(c, scale(d, e.width / 2))]);
    }
  }
}
