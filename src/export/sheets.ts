// Municipal submission drawing set (South African practice): site plan, floor plans, roof plan,
// elevations, section, drainage and electrical layouts and schedules, each on a titled sheet.
import type { Id, Opening, Project, Roof, Room, Slab, Vec2, Wall } from '../model/types';
import { buildPlan, dimensionPrims, ELECTRICAL, type Prim } from '../editor2d/prims';
import {
  add, area, bounds, boundsValid, centroid, dist, norm, perp, polygonEdges, rotate, scale, segmentIntersect, sub, type Bounds,
  closestOnSegment,
} from '../geometry/geom';
import { computeWallOutlines, wallPieces } from '../geometry/walls';
import { buildingOutlines } from '../geometry/graph';
import { roofMeasures, roofPlanes } from '../geometry/roof';
import {
  buildingHeight, coveragePct, erfArea, floorAreaRatio, grossFloorArea, levelFloorArea, netFloorArea, sortedLevels,
} from '../model/areas';
import { fmtArea, fmtLength, fmtNumber } from '../model/units';
import { OCCUPANCY } from '../compliance/params';
import { getCompliance } from '../state/derived';

export type PaperId = 'A0' | 'A1' | 'A2' | 'A3' | 'A4';
export const PAPER: Record<PaperId, { w: number; h: number }> = {
  A0: { w: 1189, h: 841 }, A1: { w: 841, h: 594 }, A2: { w: 594, h: 420 }, A3: { w: 420, h: 297 }, A4: { w: 297, h: 210 },
};

export type SheetKind = 'site' | 'plan' | 'roof' | 'elevations' | 'section' | 'drainage' | 'electrical' | 'schedules';

export interface SheetSpec {
  id: string;
  kind: SheetKind;
  title: string;
  levelId?: Id;
}

export interface SheetOptions {
  paper: PaperId;
  /** 0 = choose automatically. */
  scale: number;
  section: { axis: 'x' | 'y'; at: number } | null;
}

// up to 1:10 000, so a farm's site plan and a tower's elevations stay on the paper
const SCALES = [20, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000];

export function esc(s: string): string {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function defaultSheets(p: Project): SheetSpec[] {
  const out: SheetSpec[] = [];
  if (p.site.boundary.length >= 3) out.push({ id: 'site', kind: 'site', title: 'Site plan' });
  for (const l of sortedLevels(p)) {
    if (Object.values(p.elements).some((e) => e.levelId === l.id && e.type === 'wall')) out.push({ id: `plan-${l.id}`, kind: 'plan', title: `${l.name} plan`, levelId: l.id });
  }
  if (Object.values(p.elements).some((e) => e.type === 'roof')) out.push({ id: 'roof', kind: 'roof', title: 'Roof plan' });
  out.push({ id: 'elev', kind: 'elevations', title: 'Elevations' });
  out.push({ id: 'section', kind: 'section', title: 'Section A–A' });
  const ground = sortedLevels(p)[0]?.id;
  if (Object.values(p.elements).some((e) => e.type === 'pipe')) out.push({ id: 'drainage', kind: 'drainage', title: 'Drainage layout', levelId: ground });
  if (Object.values(p.elements).some((e) => e.type === 'fixture' && ELECTRICAL.has(e.kind))) out.push({ id: 'electrical', kind: 'electrical', title: 'Electrical layout', levelId: ground });
  out.push({ id: 'schedules', kind: 'schedules', title: 'Schedules and notes' });
  return out;
}

export function defaultSection(p: Project): { axis: 'x' | 'y'; at: number } | null {
  const walls = Object.values(p.elements).filter((e): e is Wall => e.type === 'wall');
  if (!walls.length) return null;
  const b = bounds(walls.flatMap((w) => [w.a, w.b]));
  // cut across the shorter direction so the roof profile shows
  return b.maxX - b.minX >= b.maxY - b.minY ? { axis: 'x', at: Math.round((b.minX + b.maxX) / 2 + (b.maxX - b.minX) * 0.07) } : { axis: 'y', at: Math.round((b.minY + b.maxY) / 2 + (b.maxY - b.minY) * 0.07) };
}

// ---------------------------------------------------------------------------
// Primitive rendering
// ---------------------------------------------------------------------------

interface View {
  title: string;
  prims: Prim[];
  bounds: Bounds;
  scale: number;
  note?: string;
  /** Floor levels, kept apart because the scale decides how many of them can be read. */
  marks?: LevelMark[];
}

interface LevelMark { z: number; always: boolean; prims: Prim[] }
const MARK_TEXT = 1.8; // mm on paper

/** Marks for natural ground, every floor and the top; `draw` places one of them. */
function levelMarks(p: Project, ground: number, top: number, draw: (z: number, text: string) => Prim[]): LevelMark[] {
  const mark = (z: number, label: string, always: boolean): LevelMark => ({ z, always, prims: draw(z, `${label} ${z >= 0 ? '+' : ''}${fmtNumber(z / 1000, 3)}`) });
  return [mark(ground, 'NGL', true), ...sortedLevels(p).map((l, i) => mark(l.elevation, `FFL ${l.name}`, i === 0)), mark(top, 'TOP', true)];
}

/** All the marks, or, when a tower has more floors than fit one above the other, as many as can be read. */
function readableMarks(marks: LevelMark[], den: number): Prim[] {
  const zs = marks.map((m) => m.z);
  const gap = marks.length * MARK_TEXT * den > Math.max(...zs) - Math.min(...zs) ? 1.5 * MARK_TEXT * den : 0;
  const kept = marks.filter((m) => m.always).map((m) => m.z);
  return marks.flatMap((m) => {
    if (!m.always) {
      if (kept.some((z) => Math.abs(z - m.z) < gap)) return [];
      kept.push(m.z);
    }
    return m.prims;
  });
}

const LINE: Record<string, number> = {
  'wall-stroke': 0.5, site: 0.5, buildline: 0.25, roof: 0.25, 'roof-line': 0.18, 'door-leaf': 0.25, 'door-swing': 0.13,
  'door-garage': 0.25, 'opening-head': 0.13, window: 0.18, 'window-bg': 0, fx: 0.15, 'fx-elec': 0.15, 'fx-fire': 0.18, 'fx-solid': 0.15,
  dim: 0.13, 'dim-ext': 0.13, 'dim-tick': 0.35, column: 0.35, stair: 0.18, 'stair-line': 0.13, 'stair-arrow': 0.18, underlay: 0.13,
  slab: 0.13, room: 0, pipe: 0.35, 'elev-line': 0.25, 'elev-glass': 0.13, 'elev-ground': 0.6, 'cut': 0.5, 'cut-light': 0.25,
  'sect-line': 0.6, 'ceiling-line': 0.25, 'level-line': 0.13, leader: 0.13,
};

function strokeFor(cls: string): number {
  const first = cls.split(' ')[0];
  return LINE[first] ?? 0.18;
}

/** Dashed lines: dash and gap lengths in mm on paper, like the widths above. */
const DASH: Record<string, number[]> = {
  site: [6, 1.5, 1, 1.5], buildline: [3, 1.5], roof: [3, 1.5], 'roof-edge': [3, 1.5], 'roof-line': [5, 1, 1, 1],
  'opening-head': [1.5, 1], 'ceiling-line': [2, 1], dashdot: [7, 2, 1.5, 2],
  'pipe-waste': [3, 1], 'pipe-storm': [4, 1.5], 'pipe-cold': [1, 1], 'pipe-hot': [1, 1],
};

function dashFor(cls: string, den: number): string {
  const dash = cls.split(' ').map((c) => DASH[c]).find(Boolean);
  return dash ? ` stroke-dasharray="${dash.map((n) => (n * den).toFixed(1)).join(' ')}"` : '';
}

function primsToSvg(prims: Prim[], den: number, hatchId = 'h'): string {
  const out: string[] = [];
  const fillFor = (cls: string) =>
    cls.startsWith('wall-fill') && !cls.includes('wall-int') ? ` fill="url(#${hatchId}a)"`
      : cls === 'cut-wall' ? ` fill="url(#${hatchId}a)"`
        : cls === 'cut-concrete' ? ` fill="url(#${hatchId}b)"` : '';
  const f = (n: number) => n.toFixed(1);
  for (const pr of prims) {
    const cls = pr.cls;
    const sw = strokeFor(cls) * den;
    if (pr.t === 'poly') {
      const pts = pr.pts.map((q) => `${f(q.x)},${f(q.y)}`).join(' ');
      out.push(`<${pr.closed ? 'polygon' : 'polyline'} class="${cls}" points="${pts}" stroke-width="${f(sw)}"${dashFor(cls, den)}${fillFor(cls)}/>`);
    } else if (pr.t === 'circle') {
      out.push(`<circle class="${cls}" cx="${f(pr.c.x)}" cy="${f(pr.c.y)}" r="${f(pr.r)}" stroke-width="${f(sw)}"/>`);
    } else if (pr.t === 'path') {
      out.push(`<path class="${cls}" d="${pr.d}" stroke-width="${f(sw)}"/>`);
    } else {
      const size = pr.size * den;
      const anchor = pr.anchor ?? 'middle';
      const rot = pr.angle ? ` transform="rotate(${f(pr.angle)} ${f(pr.at.x)} ${f(pr.at.y)})"` : '';
      const sub = pr.sub ? `<tspan x="${f(pr.at.x)}" dy="${f(size * 1.2)}" class="sub">${esc(pr.sub)}</tspan>` : '';
      out.push(`<text class="${cls.split(' ')[0]}" x="${f(pr.at.x)}" y="${f(pr.at.y)}" font-size="${f(size)}" text-anchor="${anchor}" dominant-baseline="middle"${rot}>${esc(pr.text)}${sub}</text>`);
    }
  }
  return out.join('');
}

function primBounds(prims: Prim[]): Bounds {
  const pts: Vec2[] = [];
  for (const pr of prims) {
    if (pr.t === 'poly') pts.push(...pr.pts);
    else if (pr.t === 'circle') pts.push({ x: pr.c.x - pr.r, y: pr.c.y - pr.r }, { x: pr.c.x + pr.r, y: pr.c.y + pr.r });
    else if (pr.t === 'text') pts.push(pr.at);
  }
  return bounds(pts);
}

/** Largest standard scale (smallest denominator, not below the view's minimum) at which the view fits. */
function chooseScale(b: Bounds, w: number, h: number, fixed: number, minDen: number): number {
  if (fixed) return fixed;
  const bw = b.maxX - b.minX;
  const bh = b.maxY - b.minY;
  for (const s of SCALES.filter((x) => x >= minDen)) if (bw / s <= w && bh / s <= h) return s;
  return SCALES[SCALES.length - 1];
}

// ---------------------------------------------------------------------------
// Views
// ---------------------------------------------------------------------------

function northArrow(at: Vec2, size: number, angle: number): Prim[] {
  const tf = (x: number, y: number) => add(rotate({ x, y }, angle), at);
  return [
    { t: 'circle', c: at, r: size, cls: 'cut-light' },
    { t: 'poly', pts: [tf(0, -size * 0.9), tf(size * 0.35, size * 0.5), tf(0, size * 0.25), tf(-size * 0.35, size * 0.5)], closed: true, cls: 'north-fill' },
    { t: 'text', at: tf(0, -size * 1.35), text: 'N', size: 3.5, cls: 'title' },
  ];
}

function autoDims(p: Project, levelId: Id): Prim[] {
  if (Object.values(p.elements).some((e) => e.type === 'dimension' && e.levelId === levelId)) return [];
  const walls = Object.values(p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === levelId);
  const out: Prim[] = [];
  for (const poly of buildingOutlines(walls)) {
    const c = centroid(poly);
    const b = bounds(poly);
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i];
      const bb = poly[(i + 1) % poly.length];
      if (dist(a, bb) < 400) continue;
      const n = perp(norm(sub(bb, a)));
      const m = { x: (a.x + bb.x) / 2, y: (a.y + bb.y) / 2 };
      const outward = dist(add(m, n), c) > dist(m, c) ? 1 : -1;
      out.push(...dimensionPrims({ id: '', type: 'dimension', levelId, name: '', a, b: bb, offset: 900 * outward }, 'metric'));
    }
    // overall dimensions (a rectangle's edge dimensions already are the overall ones)
    if (poly.length > 4) out.push(...dimensionPrims({ id: '', type: 'dimension', levelId, name: '', a: { x: b.minX, y: b.minY }, b: { x: b.maxX, y: b.minY }, offset: -1800 }, 'metric'));
    if (poly.length > 4) out.push(...dimensionPrims({ id: '', type: 'dimension', levelId, name: '', a: { x: b.minX, y: b.maxY }, b: { x: b.minX, y: b.minY }, offset: -1800 }, 'metric'));
  }
  return out.map((pr) => ({ ...pr, id: undefined }));
}

function sectionMarker(p: Project, sec: { axis: 'x' | 'y'; at: number } | null, b: Bounds): Prim[] {
  if (!sec || !boundsValid(b)) return [];
  const pad = 1500;
  const [a, c] = sec.axis === 'x'
    ? [{ x: sec.at, y: b.minY - pad }, { x: sec.at, y: b.maxY + pad }]
    : [{ x: b.minX - pad, y: sec.at }, { x: b.maxX + pad, y: sec.at }];
  const look = sec.axis === 'x' ? { x: -1, y: 0 } : { x: 0, y: -1 };
  const arrow = (q: Vec2): Prim[] => [
    { t: 'poly', pts: [q, add(q, scale(look, 700))], closed: false, cls: 'sect-line' },
    { t: 'poly', pts: [add(q, add(scale(look, 700), scale(perp(look), 200))), add(q, scale(look, 950)), add(q, add(scale(look, 700), scale(perp(look), -200)))], closed: true, cls: 'north-fill' },
    { t: 'text', at: add(q, scale(look, 1350)), text: 'A', size: 4, cls: 'title' },
  ];
  void p;
  return [{ t: 'poly', pts: [a, c], closed: false, cls: 'sect-line dashdot' }, ...arrow(a), ...arrow(c)];
}

function planView(p: Project, levelId: Id, title: string, opts: SheetOptions, mode: 'plan' | 'drainage' | 'electrical'): View {
  const plan = buildPlan(p, {
    levelId, units: p.settings.units, showSite: false, showUnderlay: false, showRooms: true, showRoof: mode === 'plan', roofLines: false,
    showFixtures: true, showPipes: mode === 'drainage', showDims: mode === 'plan', showLabels: true,
    fixtureFilter: mode === 'plan' ? 'all' : mode === 'drainage' ? 'plumbing' : 'electrical',
  });
  const prims = [...plan.prims];
  if (mode === 'plan') {
    prims.push(...autoDims(p, levelId));
    prims.push(...sectionMarker(p, opts.section, plan.bounds));
  }
  const b = primBounds(prims);
  prims.push(...northArrow({ x: b.maxX + 1500, y: b.minY + 800 }, 600, p.site.northAngle));
  return { title, prims, bounds: primBounds(prims), scale: 100 };
}

function siteView(p: Project): View {
  const ground = sortedLevels(p)[0]?.id ?? '';
  const plan = buildPlan(p, { levelId: ground, units: p.settings.units, showSite: true, showRooms: false, showRoof: true, roofLines: false, showFixtures: false, showPipes: true, showDims: false, showLabels: false });
  const prims: Prim[] = plan.prims.filter((pr) => !(pr.t === 'text' && pr.cls.startsWith('tag')) && pr.cls !== 'door-swing' && pr.cls !== 'door-leaf');
  // setback dimensions: from each boundary edge to the nearest building outline point
  const walls = Object.values(p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === ground);
  const outlines = buildingOutlines(walls);
  const b = p.site.boundary;
  polygonEdges(b).forEach(([e0, e1]) => {
    let best: { a: Vec2; b: Vec2; d: number } | null = null;
    for (const poly of outlines) {
      for (const q of poly) {
        const c = closestOnSegment(q, e0, e1);
        const d = dist(q, c);
        if (!best || d < best.d) best = { a: c, b: q, d };
      }
    }
    if (best && best.d > 100) prims.push(...dimensionPrims({ id: '', type: 'dimension', levelId: ground, name: '', a: best.a, b: best.b, offset: 0 }, 'metric'));
  });
  // building footprint hatch label
  for (const poly of outlines) prims.push({ t: 'text', at: centroid(poly), text: `PROPOSED ${p.meta.buildingType.toUpperCase()}`, size: 2.5, cls: 'title', sub: `${fmtArea(area(poly) / 1e6, p.settings.units, 1)} footprint` });
  const bb = primBounds(prims);
  prims.push(...northArrow({ x: bb.maxX + 2500, y: bb.minY + 1500 }, 1200, p.site.northAngle));
  return { title: 'Site plan', prims, bounds: primBounds(prims), scale: 100 };
}

function roofView(p: Project): View {
  const prims: Prim[] = [];
  for (const level of sortedLevels(p)) {
    const walls = Object.values(p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === level.id);
    for (const ol of computeWallOutlines(walls).values()) prims.push({ t: 'poly', pts: [ol.a1, ol.b1, ol.b2, ol.a2], closed: true, cls: 'underlay' });
  }
  for (const r of Object.values(p.elements).filter((e): e is Roof => e.type === 'roof')) {
    const plan = buildPlan(p, { levelId: r.levelId, units: p.settings.units, showSite: false, showRooms: false, showRoof: true, showFixtures: false, showPipes: false, showDims: false, showLabels: false });
    prims.push(...plan.prims.filter((pr) => pr.id === r.id).map((pr) => ({ ...pr, cls: pr.cls === 'roof' ? 'roof-edge' : pr.cls })));
    const asm = p.assemblies[r.assemblyId];
    const m = roofMeasures(r);
    prims.push({ t: 'text', at: r.center, text: `${r.shape.toUpperCase()} ROOF ${r.pitch}°`, size: 2.5, cls: 'title', sub: `${asm?.name ?? ''} · ${fmtArea(m.slopeArea, p.settings.units, 1)}` });
  }
  const b = primBounds(prims);
  prims.push(...northArrow({ x: b.maxX + 1500, y: b.minY + 800 }, 600, p.site.northAngle));
  return { title: 'Roof plan', prims, bounds: primBounds(prims), scale: 100 };
}

// ---- elevations and sections ------------------------------------------------

interface Face3 {
  pts: { u: number; v: number }[];
  depth: number;
  meanDepth: number;
  cls: string;
}

type Dir = 'top' | 'right' | 'bottom' | 'left';

function project3(dir: Dir, x: number, y: number) {
  // u along the view (left -> right as seen by the viewer), depth away from the viewer
  switch (dir) {
    case 'top': return { u: -x, d: y }; // viewer north of the plan, looking "down" the page
    case 'bottom': return { u: x, d: -y };
    case 'right': return { u: -y, d: -x };
    case 'left': return { u: y, d: x };
  }
}

function hull(pts: { u: number; v: number }[]) {
  const s = [...pts].sort((a, b) => a.u - b.u || a.v - b.v);
  const cr = (o: { u: number; v: number }, a: { u: number; v: number }, b: { u: number; v: number }) => (a.u - o.u) * (b.v - o.v) - (a.v - o.v) * (b.u - o.u);
  const lower: typeof s = [];
  for (const p of s) {
    while (lower.length >= 2 && cr(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: typeof s = [];
  for (const p of [...s].reverse()) {
    while (upper.length >= 2 && cr(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

function prismFace(dir: Dir, poly: Vec2[], z0: number, z1: number, cls: string): Face3 {
  const pts: { u: number; v: number }[] = [];
  const ds: number[] = [];
  for (const q of poly) {
    const pr = project3(dir, q.x, q.y);
    pts.push({ u: pr.u, v: z0 }, { u: pr.u, v: z1 });
    ds.push(pr.d);
  }
  return { pts: hull(pts), depth: Math.min(...ds), meanDepth: ds.reduce((a, b) => a + b, 0) / ds.length, cls };
}

const COMPASS = ['North', 'North-east', 'East', 'South-east', 'South', 'South-west', 'West', 'North-west'];

function elevationName(dir: Dir, northAngle: number): string {
  // direction the elevation faces, as a plan angle (0 = up the page), corrected by true north
  const base = dir === 'top' ? 0 : dir === 'right' ? 90 : dir === 'bottom' ? 180 : 270;
  const a = (((base - northAngle) % 360) + 360) % 360;
  return COMPASS[Math.round(a / 45) % 8];
}

function elevationView(p: Project, dir: Dir): View {
  const faces: Face3[] = [];
  const levels = sortedLevels(p);
  const ground = -p.site.floorAboveGround;
  for (const level of levels) {
    const els = Object.values(p.elements).filter((e) => e.levelId === level.id);
    const walls = els.filter((e): e is Wall => e.type === 'wall');
    const openings = els.filter((e): e is Opening => e.type === 'door' || e.type === 'window');
    const outlines = computeWallOutlines(walls);
    for (const ol of outlines.values()) {
      const base = level.elevation + ol.wall.baseOffset;
      for (const pc of wallPieces(ol, openings)) faces.push(prismFace(dir, pc.poly, base + pc.z0, base + pc.z1, ol.wall.external ? 'elev-wall' : 'elev-wall-int'));
    }
    for (const op of openings) {
      const ol = outlines.get(op.wallId);
      if (!ol) continue;
      const c = add(ol.wall.a, scale(ol.dir, op.offset));
      const a = add(c, scale(ol.dir, -op.width / 2));
      const b = add(c, scale(ol.dir, op.width / 2));
      const z0 = level.elevation + ol.wall.baseOffset + (op.type === 'door' ? 0 : op.sill);
      const f = prismFace(dir, [a, b], z0, z0 + op.height, op.type === 'window' ? 'elev-glass' : op.doorKind === 'opening' ? 'elev-void' : 'elev-door');
      f.depth += 1;
      faces.push(f);
    }
    for (const s of els.filter((e): e is Slab => e.type === 'slab')) {
      const t = p.assemblies[s.assemblyId]?.thickness ?? 100;
      faces.push(prismFace(dir, s.points, level.elevation + s.topOffset - t, level.elevation + s.topOffset, 'elev-slab'));
    }
    for (const r of els.filter((e): e is Roof => e.type === 'roof')) {
      for (const pl of roofPlanes(r)) {
        const pts = pl.pts.map((q) => {
          const pr = project3(dir, q.x, q.y);
          return { u: pr.u, v: q.z + level.elevation, d: pr.d };
        });
        const area2 = pts.reduce((s, q, i) => s + (q.u * pts[(i + 1) % pts.length].v - pts[(i + 1) % pts.length].u * q.v), 0);
        if (Math.abs(area2) < 1) continue; // seen edge-on
        faces.push({
          pts: pts.map(({ u, v }) => ({ u, v })),
          depth: Math.min(...pts.map((q) => q.d)),
          meanDepth: pts.reduce((s, q) => s + q.d, 0) / pts.length,
          cls: pl.kind === 'gable' ? 'elev-wall' : 'elev-roof',
        });
      }
    }
  }
  faces.sort((a, b) => b.depth - a.depth || b.meanDepth - a.meanDepth);
  const prims: Prim[] = faces.map((f) => ({ t: 'poly', pts: f.pts.map((q) => ({ x: q.u, y: -q.v })), closed: true, cls: f.cls }));
  const b = primBounds(prims);
  let marks: LevelMark[] = [];
  if (boundsValid(b)) {
    prims.push({ t: 'poly', pts: [{ x: b.minX - 1500, y: -ground }, { x: b.maxX + 1500, y: -ground }], closed: false, cls: 'elev-ground' });
    marks = levelMarks(p, ground, -b.minY, (z, text) => [
      { t: 'poly', pts: [{ x: b.maxX + 300, y: -z }, { x: b.maxX + 1400, y: -z }], closed: false, cls: 'level-line' },
      { t: 'text', at: { x: b.maxX + 1500, y: -z }, text, size: MARK_TEXT, cls: 'note', anchor: 'start' },
    ]);
  }
  return { title: `${elevationName(dir, p.site.northAngle)} elevation`, prims, marks, bounds: primBounds([...prims, ...marks.flatMap((m) => m.prims)]), scale: 100 };
}

function sectionView(p: Project, sec: { axis: 'x' | 'y'; at: number }): View {
  const prims: Prim[] = [];
  const levels = sortedLevels(p);
  const ground = -p.site.floorAboveGround;
  // the cut line, viewed looking towards -x (axis x) or -y (axis y)
  const big = 1e7;
  const A = sec.axis === 'x' ? { x: sec.at, y: -big } : { x: -big, y: sec.at };
  const B = sec.axis === 'x' ? { x: sec.at, y: big } : { x: big, y: sec.at };
  const uOf = (q: Vec2) => (sec.axis === 'x' ? q.y : -q.x);
  const cutPoly = (poly: Vec2[]): [number, number][] => {
    const us: number[] = [];
    for (const [a, b] of polygonEdges(poly)) {
      const x = segmentIntersect(a, b, A, B);
      if (x) us.push(uOf(x.p));
    }
    us.sort((a, b) => a - b);
    const out: [number, number][] = [];
    for (let i = 0; i + 1 < us.length; i += 2) if (us[i + 1] - us[i] > 1) out.push([us[i], us[i + 1]]);
    return out;
  };
  const rect = (u0: number, u1: number, z0: number, z1: number, cls: string): Prim => ({ t: 'poly', pts: [{ x: u0, y: -z0 }, { x: u1, y: -z0 }, { x: u1, y: -z1 }, { x: u0, y: -z1 }], closed: true, cls });
  const notes: { at: Vec2; text: string }[] = [];

  for (const level of levels) {
    const els = Object.values(p.elements).filter((e) => e.levelId === level.id);
    const walls = els.filter((e): e is Wall => e.type === 'wall');
    const openings = els.filter((e): e is Opening => e.type === 'door' || e.type === 'window');
    const outlines = computeWallOutlines(walls);
    for (const ol of outlines.values()) {
      const base = level.elevation + ol.wall.baseOffset;
      for (const pc of wallPieces(ol, openings)) {
        for (const [u0, u1] of cutPoly(pc.poly)) prims.push(rect(u0, u1, base + pc.z0, base + pc.z1, 'cut-wall'));
      }
      // foundations under ground floor walls
      if (level.id === levels[0].id && ol.wall.foundationId) {
        const fd = p.assemblies[ol.wall.foundationId];
        const stripC = fd?.components.find((c) => c.kind === 'layer' && c.basis === 'strip');
        const masonry = fd?.components.find((c) => c.kind === 'masonry');
        if (stripC && stripC.kind === 'layer') {
          const fh = masonry && masonry.kind === 'masonry' ? masonry.foundationHeight ?? 600 : 600;
          const top = -fh;
          for (const [u0, u1] of cutPoly([ol.a1, ol.b1, ol.b2, ol.a2])) {
            const mid = (u0 + u1) / 2;
            const w = stripC.width ?? 600;
            prims.push(rect(mid - w / 2, mid + w / 2, top - stripC.thickness, top, 'cut-concrete'));
            prims.push(rect(u0, u1, top, 0, 'cut-wall'));
          }
        }
      }
    }
    for (const s of els.filter((e): e is Slab => e.type === 'slab')) {
      const t = p.assemblies[s.assemblyId]?.thickness ?? 100;
      for (const [u0, u1] of cutPoly(s.points)) prims.push(rect(u0, u1, level.elevation + s.topOffset - t, level.elevation + s.topOffset, 'cut-concrete'));
    }
    for (const r of els.filter((e): e is Room => e.type === 'room')) {
      for (const [u0, u1] of cutPoly(r.points)) {
        const z = level.elevation + r.ceilingHeight;
        if (r.ceilingId) prims.push({ t: 'poly', pts: [{ x: u0, y: -z }, { x: u1, y: -z }], closed: false, cls: 'ceiling-line' });
        prims.push({ t: 'text', at: { x: (u0 + u1) / 2, y: -(level.elevation + 1200) }, text: (r.name || r.usage).toUpperCase(), size: 2, cls: 'note' });
      }
    }
    for (const r of els.filter((e): e is Roof => e.type === 'roof')) {
      for (const pl of roofPlanes(r)) {
        // intersect each plane polygon with the vertical cut plane
        const pts3 = pl.pts;
        const hits: { u: number; z: number }[] = [];
        for (let i = 0; i < pts3.length; i++) {
          const a = pts3[i];
          const b = pts3[(i + 1) % pts3.length];
          const da = sec.axis === 'x' ? a.x - sec.at : a.y - sec.at;
          const db = sec.axis === 'x' ? b.x - sec.at : b.y - sec.at;
          if ((da <= 0 && db > 0) || (da > 0 && db <= 0)) {
            const t = da / (da - db);
            const q = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
            hits.push({ u: uOf(q), z: a.z + (b.z - a.z) * t + level.elevation });
          }
        }
        if (hits.length >= 2) {
          hits.sort((a, b) => a.u - b.u);
          prims.push({ t: 'poly', pts: hits.map((h) => ({ x: h.u, y: -h.z })), closed: false, cls: pl.kind === 'slope' || pl.kind === 'flat' ? 'cut-roof' : 'cut-light' });
        }
      }
      const asm = p.assemblies[r.assemblyId];
      if (asm) notes.push({ at: { x: 0, y: 0 }, text: `ROOF: ${asm.name}. ${asm.description}` });
    }
  }
  const b = primBounds(prims);
  let marks: LevelMark[] = [];
  if (boundsValid(b)) {
    prims.push({ t: 'poly', pts: [{ x: b.minX - 2000, y: -ground }, { x: b.maxX + 2000, y: -ground }], closed: false, cls: 'elev-ground' });
    marks = levelMarks(p, ground, -b.minY, (z, text) => [
      { t: 'poly', pts: [{ x: b.minX - 1900, y: -z }, { x: b.minX - 300, y: -z }], closed: false, cls: 'level-line' },
      { t: 'text', at: { x: b.minX - 1950, y: -z - 150 }, text, size: MARK_TEXT, cls: 'note', anchor: 'start' },
    ]);
    // construction notes from assemblies in use
    const used = new Set<string>();
    for (const e of Object.values(p.elements)) {
      if (e.type === 'wall') { used.add(e.assemblyId); if (e.foundationId) used.add(e.foundationId); }
      if (e.type === 'slab') used.add(e.assemblyId);
      if (e.type === 'room' && e.ceilingId) used.add(e.ceilingId);
    }
    const lines = [...used].map((id) => p.assemblies[id]).filter(Boolean).map((a) => `${a!.kind.toUpperCase()}: ${a!.name}. ${a!.description}`);
    lines.unshift(...notes.map((n) => n.text));
    let y = b.minY;
    const x = b.maxX + 1500;
    for (const line of [...new Set(lines)]) {
      for (const chunk of wrap(line, 70)) {
        prims.push({ t: 'text', at: { x, y }, text: chunk, size: 1.8, cls: 'note', anchor: 'start' });
        y += 260;
      }
      y += 180;
    }
  }
  return { title: 'Section A–A', prims, marks, bounds: primBounds([...prims, ...marks.flatMap((m) => m.prims)]), scale: 100 };
}

function wrap(text: string, n: number): string[] {
  const words = text.split(/\s+/);
  const out: string[] = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > n) {
      if (cur) out.push(cur);
      cur = w;
    } else cur = (cur + ' ' + w).trim();
  }
  if (cur) out.push(cur);
  return out;
}

// ---------------------------------------------------------------------------
// Sheet layout
// ---------------------------------------------------------------------------

/** The app icon without its fine detail lines, for the title block. */
const BRAND_MARK = '<rect x="1" y="1" width="254" height="254" rx="56" fill="#F4EFE7" stroke="#E3DACC" stroke-width="2"/>'
  + '<rect x="30" y="182" width="196" height="12" rx="2" fill="#CDBFA3"/>'
  + '<polygon points="40,118 90,110 90,184 40,184" fill="#1C1C1C"/><polygon points="90,100 206,86 206,184 90,184" fill="#1C1C1C"/>'
  + '<polygon points="206,106 224,103 224,184 206,184" fill="#1C1C1C"/><polygon points="86,98 210,84 210,90 86,104" fill="#0E0E0E"/>'
  + '<rect x="50" y="136" width="30" height="34" fill="#4F5D68"/><rect x="104" y="124" width="50" height="46" fill="#4F5D68"/>'
  + '<rect x="214" y="118" width="6" height="64" fill="#4F5D68"/><rect x="158" y="118" width="42" height="5" fill="#B9793F"/>'
  + '<rect x="166" y="126" width="16" height="58" fill="#B9793F"/>';

const SHEET_CSS = `
  text { font-family: Arial, Helvetica, sans-serif; fill: #111; }
  .wall-stroke { fill: none; stroke: #111; }
  .wall-fill { stroke: none; }
  .wall-fill.wall-int { fill: #d4d4d4; }
  .window-bg { fill: #fff; stroke: none; }
  .window { stroke: #111; fill: none; }
  .door-leaf, .door-garage { stroke: #111; fill: none; }
  .door-swing { stroke: #444; fill: none; }
  .opening-head { stroke: #666; fill: none; }
  .room { fill: none; stroke: none; }
  .slab { fill: #f5f5f5; stroke: #bbb; }
  .underlay { fill: none; stroke: #bbb; }
  .site { fill: none; stroke: #b91c1c; }
  .buildline { fill: none; stroke: #d97706; }
  .roof, .roof-edge, .roof-line { fill: none; stroke: #444; }
  .pipe { fill: none; }
  .pipe-soil { stroke: #7c2d12; } .pipe-waste { stroke: #0e7490; } .pipe-vent { stroke: #15803d; }
  .pipe-storm { stroke: #1d4ed8; } .pipe-cold { stroke: #0284c7; } .pipe-hot { stroke: #dc2626; }
  .fx, .fx-elec { fill: #fff; stroke: #111; } .fx-solid { fill: #111; stroke: #111; } .fx-fire { fill: #fee2e2; stroke: #b91c1c; }
  .dim, .dim-ext, .dim-tick { stroke: #111; fill: none; }
  .column { fill: #333; stroke: #111; } .stair { fill: none; stroke: #111; } .stair-line, .stair-arrow { fill: none; stroke: #111; }
  .elev-wall { fill: #fff; stroke: #111; } .elev-wall-int { fill: #fff; stroke: #999; } .elev-slab { fill: #e5e5e5; stroke: #111; }
  .elev-roof { fill: #f1f1f1; stroke: #111; } .elev-glass { fill: #dbeafe; stroke: #111; } .elev-door { fill: #f5efe6; stroke: #111; }
  .elev-void { fill: #fff; stroke: #111; } .elev-ground { stroke: #111; fill: none; }
  .cut-wall { stroke: #111; } .cut-concrete { stroke: #111; } .cut-roof { fill: none; stroke: #111; }
  .cut-light { fill: none; stroke: #666; } .ceiling-line { stroke: #111; fill: none; } .level-line { stroke: #111; fill: none; }
  .sect-line { stroke: #111; fill: none; } .north-fill { fill: #111; stroke: none; }
  .tb-line { stroke: #111; fill: none; } .tb-label { font-size: 2px; fill: #555; } .tb-value { fill: #111; } .tb-title { font-weight: bold; }
  .frame { fill: none; stroke: #111; }
  .room-text { font-weight: bold; } .sub { font-weight: normal; fill: #333; }
  .title { font-weight: bold; } .view-title { font-weight: bold; text-decoration: underline; }
  .fx-text { fill: #111; } .tag { fill: #111; } .dim-text { fill: #111; } .note { fill: #111; } .site-text { fill: #7f1d1d; }
  .pipe-text { fill: #333; } .label { fill: #111; }
  .tbl-line { stroke: #111; fill: none; } .tbl-head { font-weight: bold; }
`;

let hatchSeq = 0;

function hatchDefs(den: number, id: string) {
  const s = 1.6 * den;
  return `<defs>
    <pattern id="${id}a" patternUnits="userSpaceOnUse" width="${s}" height="${s}" patternTransform="rotate(45)"><rect width="${s}" height="${s}" fill="#fff"/><line x1="0" y1="0" x2="0" y2="${s}" stroke="#555" stroke-width="${0.13 * den}"/></pattern>
    <pattern id="${id}b" patternUnits="userSpaceOnUse" width="${s}" height="${s}" patternTransform="rotate(45)"><rect width="${s}" height="${s}" fill="#eee"/><line x1="0" y1="0" x2="0" y2="${s}" stroke="#777" stroke-width="${0.1 * den}"/><line x1="0" y1="0" x2="${s}" y2="0" stroke="#777" stroke-width="${0.1 * den}"/></pattern>
  </defs>`;
}

interface Cell {
  x: number;
  y: number;
  w: number;
  h: number;
}

function renderViews(views: View[], cell: Cell, opts: SheetOptions, cols: number): { svg: string; scales: number[] } {
  const rows = Math.ceil(views.length / cols);
  const cw = cell.w / cols;
  const ch = cell.h / rows;
  // one common scale for multi-view sheets (elevations), chosen to fit the largest
  let common = 0;
  if (views.length > 1) {
    for (const v of views) common = Math.max(common, chooseScale(v.bounds, cw - 10, ch - 22, opts.scale, v.scale));
  }
  const out: string[] = [];
  const scales: number[] = [];
  views.forEach((v, i) => {
    if (!boundsValid(v.bounds)) return;
    const den = common || chooseScale(v.bounds, cw - 10, ch - 22, opts.scale, v.scale);
    scales.push(den);
    const cx = cell.x + (i % cols) * cw;
    const cy = cell.y + Math.floor(i / cols) * ch;
    const bw = (v.bounds.maxX - v.bounds.minX) / den;
    const bh = (v.bounds.maxY - v.bounds.minY) / den;
    const ox = cx + (cw - bw) / 2;
    const oy = cy + (ch - 16 - bh) / 2;
    const hid = `ht${++hatchSeq}`;
    out.push(`<g transform="translate(${ox.toFixed(2)} ${oy.toFixed(2)}) scale(${(1 / den).toFixed(6)}) translate(${(-v.bounds.minX).toFixed(1)} ${(-v.bounds.minY).toFixed(1)})">${hatchDefs(den, hid)}${primsToSvg([...v.prims, ...readableMarks(v.marks ?? [], den)], den, hid)}</g>`);
    const ty = Math.min(cy + ch - 6, oy + bh + 9);
    out.push(`<text class="view-title" x="${(cx + cw / 2).toFixed(1)}" y="${ty.toFixed(1)}" font-size="4" text-anchor="middle">${esc(v.title.toUpperCase())}</text>`);
    out.push(`<text x="${(cx + cw / 2).toFixed(1)}" y="${(ty + 4.5).toFixed(1)}" font-size="2.6" text-anchor="middle">SCALE 1:${den}</text>`);
  });
  return { svg: out.join(''), scales };
}

function titleBlock(p: Project, spec: SheetSpec, index: number, total: number, paper: { w: number; h: number }, x: number, scaleText: string, paperId: PaperId): string {
  const m = p.meta;
  const w = paper.w - 10 - x;
  const y0 = 10;
  const h = paper.h - 20;
  const s = Math.max(0.75, Math.min(1.2, paper.w / 841));
  const lines: string[] = [];
  let y = y0;
  const label = (t: string) => {
    lines.push(`<text class="tb-label" x="${x + 2}" y="${(y + 3 * s).toFixed(1)}" font-size="${(2 * s).toFixed(2)}">${esc(t)}</text>`);
  };
  const value = (t: string, size = 3, bold = false) => {
    for (const chunk of wrap(t || '-', Math.floor(w / (size * s * 0.55)))) {
      y += size * s * 1.35;
      lines.push(`<text class="tb-value${bold ? ' tb-title' : ''}" x="${x + 2}" y="${(y + 3 * s).toFixed(1)}" font-size="${(size * s).toFixed(2)}">${esc(chunk)}</text>`);
    }
  };
  const rule = () => {
    y += 6 * s;
    lines.push(`<line class="tb-line" x1="${x}" y1="${y.toFixed(1)}" x2="${x + w}" y2="${y.toFixed(1)}" stroke-width="0.25"/>`);
    y += 1;
  };
  label('PROJECT');
  value(m.name, 4, true);
  if (m.description) value(m.description, 2.4);
  rule();
  label('ERF / SITE');
  value(`Erf ${m.erfNumber || '____'} ${m.township}`, 3);
  value(m.streetAddress, 2.6);
  value(`${m.municipality}${m.province ? `, ${m.province}` : ''}`, 2.6);
  value(`Zoning: ${m.zoning || '-'} · Occupancy ${m.occupancyClass} (${OCCUPANCY[m.occupancyClass].name})`, 2.4);
  rule();
  label('OWNER');
  value(m.ownerName, 3);
  y += 7 * s;
  lines.push(`<line class="tb-line" x1="${x + 2}" y1="${y.toFixed(1)}" x2="${x + w - 2}" y2="${y.toFixed(1)}" stroke-width="0.18" stroke-dasharray="1 1"/>`);
  label('Signature / date');
  y += 3 * s;
  rule();
  label('DESIGNER (SACAP)');
  value(m.designerName, 3);
  if (m.designerCompany) value(m.designerCompany, 2.6);
  value(`${m.sacapCategory || 'Category ____'} · Reg. no. ${m.sacapRegNo || '________'}`, 2.4);
  y += 7 * s;
  lines.push(`<line class="tb-line" x1="${x + 2}" y1="${y.toFixed(1)}" x2="${x + w - 2}" y2="${y.toFixed(1)}" stroke-width="0.18" stroke-dasharray="1 1"/>`);
  label('Signature / date');
  y += 3 * s;
  if (m.engineerName) {
    rule();
    label('ENGINEER');
    value(m.engineerName, 3);
  }
  rule();
  label('DRAWING');
  value(spec.title, 4.2, true);
  value(`Scale ${scaleText} @ ${paperId}`, 2.8);
  value(`Date ${new Date().toISOString().slice(0, 10)} · Rev ${m.revision || '-'}`, 2.8);
  value(`Drawing no. ${m.drawingPrefix || 'A'}-${String(index + 1).padStart(2, '0')} (sheet ${index + 1} of ${total})`, 2.8);
  rule();
  label('NOTES');
  for (const n of [
    'Do not scale from drawing. Check all dimensions on site.',
    'All work to comply with the National Building Regulations (SANS 10400) and municipal by-laws.',
    'Dimensions in millimetres, levels in metres, unless noted.',
  ]) value(n, 2.2);
  // council stamp box at the bottom
  const boxH = Math.min(70 * s, h * 0.22);
  const by = y0 + h - boxH - 8 * s;
  lines.push(`<rect class="tb-line" x="${x + 2}" y="${by.toFixed(1)}" width="${(w - 4).toFixed(1)}" height="${boxH.toFixed(1)}" stroke-width="0.25"/>`);
  lines.push(`<text class="tb-label" x="${x + 4}" y="${(by + 4 * s).toFixed(1)}" font-size="${(2 * s).toFixed(2)}">FOR MUNICIPAL APPROVAL STAMP</text>`);
  const mark = 5.5 * s;
  lines.push(`<svg x="${(x + 2).toFixed(1)}" y="${(y0 + h - mark - 1.5).toFixed(1)}" width="${mark.toFixed(1)}" height="${mark.toFixed(1)}" viewBox="0 0 256 256">${BRAND_MARK}</svg>`);
  lines.push(`<text class="tb-label" x="${(x + 3.5 + mark).toFixed(1)}" y="${(y0 + h - 1.5 - mark / 2 + 0.7).toFixed(1)}" font-size="${(1.8 * s).toFixed(2)}">Prepared with ErfZero</text>`);
  return `<line class="tb-line" x1="${x}" y1="${y0}" x2="${x}" y2="${y0 + h}" stroke-width="0.5"/>${lines.join('')}`;
}

function scheduleView(p: Project, cell: Cell): string {
  const units = p.settings.units;
  const out: string[] = [];
  const fs = Math.max(2.2, Math.min(3, cell.w / 200));
  let col = 0;
  const colW = cell.w / 2 - 6;
  let y = cell.y + 6;
  const x0 = () => cell.x + col * (colW + 12);
  const heading = (t: string) => {
    out.push(`<text class="tbl-head" x="${x0()}" y="${y.toFixed(1)}" font-size="${(fs * 1.4).toFixed(2)}">${esc(t)}</text>`);
    y += fs * 2;
  };
  const table = (head: string[], widths: number[], rows: string[][]) => {
    const total = widths.reduce((a, b) => a + b, 0);
    const ws = widths.map((w) => (w / total) * colW);
    const row = (cells: string[], bold: boolean) => {
      let x = x0();
      cells.forEach((c, i) => {
        out.push(`<text${bold ? ' class="tbl-head"' : ''} x="${(x + 1).toFixed(1)}" y="${y.toFixed(1)}" font-size="${fs.toFixed(2)}">${esc(c)}</text>`);
        x += ws[i];
      });
      out.push(`<line class="tbl-line" x1="${x0()}" y1="${(y + fs * 0.5).toFixed(1)}" x2="${(x0() + colW).toFixed(1)}" y2="${(y + fs * 0.5).toFixed(1)}" stroke-width="${bold ? 0.3 : 0.1}"/>`);
      y += fs * 1.6;
      if (y > cell.y + cell.h - 10 && col === 0) {
        col = 1;
        y = cell.y + 6;
      }
    };
    row(head, true);
    for (const r of rows) row(r, false);
    y += fs * 1.5;
  };

  const openings = Object.values(p.elements).filter((e): e is Opening => e.type === 'door' || e.type === 'window');
  const groupKey = (o: Opening) => `${o.type}|${o.doorKind}|${o.windowKind}|${o.width}|${o.height}|${o.sill}|${o.glazing}`;
  const groups = new Map<string, Opening[]>();
  for (const o of openings) groups.set(groupKey(o), [...(groups.get(groupKey(o)) ?? []), o]);
  heading('DOOR AND WINDOW SCHEDULE');
  table(['Tags', 'Type', 'Size W × H', 'Sill', 'Glazing', 'Qty'], [3, 2.4, 2.2, 1, 1.6, 0.7],
    [...groups.values()].map((list) => {
      const o = list[0];
      return [list.map((x) => x.name || '-').join(', ').slice(0, 40), o.type === 'door' ? `Door: ${o.doorKind}` : `Window: ${o.windowKind}`, `${o.width} × ${o.height}`, o.type === 'door' ? '-' : String(o.sill), o.glazing, String(list.length)];
    }));

  heading('ROOM SCHEDULE');
  const rooms = Object.values(p.elements).filter((e): e is Room => e.type === 'room');
  table(['Room', 'Use', 'Area', 'Ceiling', 'Finish'], [2.6, 1.8, 1.4, 1.2, 2],
    rooms.map((r) => [r.name || r.usage, r.usage, fmtArea(area(r.points) / 1e6, units, 1), `${r.ceilingHeight}`, r.floorFinish || '-']));

  heading('AREA SCHEDULE');
  const levelRows = sortedLevels(p).map((l) => [l.name, fmtArea(levelFloorArea(p, l.id), units, 1), fmtArea(netFloorArea(p, l.id), units, 1)]);
  table(['Level', 'Gross floor area', 'Net (rooms)'], [2, 2, 2], [
    ...levelRows,
    ['Total', fmtArea(grossFloorArea(p), units, 1), fmtArea(netFloorArea(p), units, 1)],
    ['Erf area', fmtArea(erfArea(p), units, 1), ''],
    ['Coverage', `${fmtNumber(coveragePct(p), 1)}% (max ${p.site.zoning.maxCoveragePct}%)`, ''],
    ['Floor area ratio', `${fmtNumber(floorAreaRatio(p), 2)} (max ${p.site.zoning.maxFar})`, ''],
    ['Height', `${fmtLength(buildingHeight(p), units, { metres: true })} (max ${fmtLength(p.site.zoning.maxHeight, units, { metres: true })})`, ''],
  ]);

  heading('GENERAL NOTES');
  const notes = [
    'All building work to comply with the National Building Regulations and Building Standards Act 103 of 1977 and SANS 10400.',
    'Structural work outside the deemed-to-satisfy rules to be designed by a registered professional engineer (Form 2 / Form 4).',
    'Foundations to SANS 10400-H; founding conditions to be confirmed on site.',
    'Surface beds on 250 µm DPM; all masonry walls with DPC at floor level (SANS 10400-J, K).',
    'Roof construction and anchorage to SANS 10400-L; trusses designed by the supplier (SANS 10243).',
    'Glazing to SANS 10400-N; safety glass in doors and low-level panes.',
    'Lighting and ventilation to SANS 10400-O.',
    'Drainage to SANS 10400-P and SANS 10252-2; water supply to SANS 10252-1; water heaters to SANS 10254.',
    'Electrical installation to SANS 10142-1; Certificate of Compliance on completion.',
    'Energy efficiency to SANS 10400-XA: insulation, fenestration and at least 50% of hot water from non-resistance heating.',
    'Fire protection to SANS 10400-T and W. Facilities for persons with disabilities to SANS 10400-S where applicable.',
  ];
  for (const n of notes) {
    for (const chunk of wrap(n, Math.floor(colW / (fs * 0.52)))) {
      out.push(`<text x="${x0()}" y="${y.toFixed(1)}" font-size="${(fs * 0.95).toFixed(2)}">${esc(chunk)}</text>`);
      y += fs * 1.35;
    }
    y += fs * 0.4;
    if (y > cell.y + cell.h - 10 && col === 0) {
      col = 1;
      y = cell.y + 6;
    }
  }

  y += fs;
  const rep = getCompliance(p);
  heading('COMPLIANCE SUMMARY (ERFZERO PLAN CHECK)');
  table(['Status', 'Count'], [3, 1], [
    ['Failing checks', String(rep.errors)], ['Checks needing attention', String(rep.warnings)], ['Passed / applicable', `${rep.passed} / ${rep.applicable}`],
  ]);
  return out.join('');
}

export function renderSheet(p: Project, spec: SheetSpec, index: number, total: number, opts: SheetOptions): string {
  const paper = PAPER[opts.paper];
  const tbW = Math.max(62, Math.min(105, paper.w * 0.13));
  const tbX = paper.w - 10 - tbW;
  const cell: Cell = { x: 20 + 4, y: 10 + 4, w: tbX - 24 - 4, h: paper.h - 20 - 8 };
  let body = '';
  let scaleText = 'as shown';
  const ground = sortedLevels(p)[0]?.id ?? '';
  const sec = opts.section ?? defaultSection(p);
  const one = (v: View) => {
    const r = renderViews([v], cell, opts, 1);
    body = r.svg;
    scaleText = r.scales[0] ? `1:${r.scales[0]}` : 'NTS';
  };
  switch (spec.kind) {
    case 'site': one(siteView(p)); break;
    case 'plan': one(planView(p, spec.levelId ?? ground, spec.title, opts, 'plan')); break;
    case 'drainage': one(planView(p, spec.levelId ?? ground, spec.title, opts, 'drainage')); break;
    case 'electrical': one(planView(p, spec.levelId ?? ground, spec.title, opts, 'electrical')); break;
    case 'roof': one(roofView(p)); break;
    case 'elevations': {
      const views = (['top', 'right', 'bottom', 'left'] as Dir[]).map((d) => elevationView(p, d)).filter((v) => boundsValid(v.bounds));
      const r = renderViews(views, cell, opts, 2);
      body = r.svg;
      scaleText = r.scales[0] ? `1:${r.scales[0]}` : 'NTS';
      break;
    }
    case 'section':
      if (sec) one(sectionView(p, sec));
      break;
    case 'schedules':
      body = scheduleView(p, cell);
      scaleText = 'NTS';
      break;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${paper.w}mm" height="${paper.h}mm" viewBox="0 0 ${paper.w} ${paper.h}">
<style>${SHEET_CSS}</style>
<rect width="${paper.w}" height="${paper.h}" fill="#fff"/>
<rect class="frame" x="20" y="10" width="${paper.w - 30}" height="${paper.h - 20}" stroke-width="0.7"/>
${body}
${titleBlock(p, spec, index, total, paper, tbX, scaleText, opts.paper)}
</svg>`;
}

/** Printable HTML with one sheet per page, for Electron's PDF export. */
export function sheetsToHtml(svgs: string[], paperId: PaperId, title: string): string {
  const paper = PAPER[paperId];
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<style>@page { size: ${paper.w}mm ${paper.h}mm; margin: 0; } html, body { margin: 0; padding: 0; }
.sheet { width: ${paper.w}mm; height: ${paper.h}mm; page-break-after: always; break-after: page; overflow: hidden; }
.sheet:last-child { page-break-after: auto; break-after: auto; } .sheet svg { display: block; width: ${paper.w}mm; height: ${paper.h}mm; }</style>
</head><body>${svgs.map((s) => `<div class="sheet">${s}</div>`).join('')}</body></html>`;
}
