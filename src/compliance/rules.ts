// Plan checks against the National Building Regulations (SANS 10400 deemed-to-satisfy rules),
// SANS 10142-1 (electrical), SANS 10252-1 / 10254 (plumbing, water heating) and the municipal zoning
// parameters entered for the site. They help prepare a submission; they do not replace the
// building control officer, the competent person or a professional engineer.
import type {
  Assembly, Fixture, Id, Opening, Pipe, Project, Roof, Room, RoomUsage, Slab, Stair, Vec2, Wall,
} from '../model/types';
import {
  angleDeg, area, centroid, dist, distToSegment, pointInPolygon, polygonEdges, rectCorners, segmentDistance, sub,
} from '../geometry/geom';
import { computeWallOutlines, openingFrame, outlinePolygon, type WallOutline } from '../geometry/walls';
import { roofEavesFootprint, roofWallFootprint } from '../geometry/roof';
import { assemblyRValue } from '../materials/calc';
import {
  buildingHeight, coveragePct, erfArea, floorAreaRatio, grossFloorArea, levelFloorArea, netFloorArea, sortedLevels,
  storeyCount,
} from '../model/areas';
import { fmtNumber } from '../model/units';
import { OCCUPANCY, isDwelling, param } from './params';
import { MAX_STRIP_STOREYS, footingHeightLimit, footingText, gableTop, requiredFooting, undersizedFootings, wallsOnFootings } from './footings';

export type Severity = 'error' | 'warning' | 'info';

export type Category =
  | 'Site & zoning'
  | 'Submission (Part A)'
  | 'Dimensions (Part C)'
  | 'Foundations (Part H)'
  | 'Floors (Part J)'
  | 'Walls (Part K)'
  | 'Roofs (Part L)'
  | 'Stairs (Part M)'
  | 'Glazing (Part N)'
  | 'Lighting & ventilation (Part O)'
  | 'Drainage & plumbing (Part P)'
  | 'Water heating (SANS 10254 / XA)'
  | 'Electrical (SANS 10142-1)'
  | 'Fire (Part T / W)'
  | 'Accessibility (Part S)'
  | 'Energy efficiency (Part XA)';

export const CATEGORIES: Category[] = [
  'Site & zoning', 'Submission (Part A)', 'Dimensions (Part C)', 'Foundations (Part H)', 'Floors (Part J)',
  'Walls (Part K)', 'Roofs (Part L)', 'Stairs (Part M)', 'Glazing (Part N)', 'Lighting & ventilation (Part O)',
  'Drainage & plumbing (Part P)', 'Water heating (SANS 10254 / XA)', 'Electrical (SANS 10142-1)', 'Fire (Part T / W)',
  'Accessibility (Part S)', 'Energy efficiency (Part XA)',
];

/** Which approval area a category belongs to (structure, plumbing, electrical, ...). */
export const DISCIPLINE: Record<Category, string> = {
  'Site & zoning': 'Town planning',
  'Submission (Part A)': 'Submission',
  'Dimensions (Part C)': 'Architectural',
  'Foundations (Part H)': 'Structural',
  'Floors (Part J)': 'Structural',
  'Walls (Part K)': 'Structural',
  'Roofs (Part L)': 'Structural',
  'Stairs (Part M)': 'Architectural',
  'Glazing (Part N)': 'Architectural',
  'Lighting & ventilation (Part O)': 'Architectural',
  'Drainage & plumbing (Part P)': 'Plumbing & drainage',
  'Water heating (SANS 10254 / XA)': 'Plumbing & drainage',
  'Electrical (SANS 10142-1)': 'Electrical',
  'Fire (Part T / W)': 'Fire',
  'Accessibility (Part S)': 'Architectural',
  'Energy efficiency (Part XA)': 'Energy',
};

export interface Finding {
  severity: Severity;
  message: string;
  elementIds: Id[];
}

export interface RuleDef {
  id: string;
  category: Category;
  title: string;
  ref: string;
  check: (c: Ctx) => Finding[] | 'na';
}

export type RuleStatus = 'pass' | 'fail' | 'warn' | 'info' | 'na' | 'waived';

export interface RuleResult {
  rule: RuleDef;
  status: RuleStatus;
  findings: Finding[];
  waivedReason?: string;
}

export interface ComplianceReport {
  results: RuleResult[];
  errors: number;
  warnings: number;
  passed: number;
  applicable: number;
  generatedAt: string;
}

// ---------------------------------------------------------------------------
// Context
// ---------------------------------------------------------------------------

const HABITABLE: RoomUsage[] = ['living', 'dining', 'bedroom', 'study', 'office', 'classroom', 'hall'];
const LIT_ROOMS: RoomUsage[] = ['living', 'dining', 'bedroom', 'study', 'office', 'classroom', 'hall', 'kitchen'];
const WET_ROOMS: RoomUsage[] = ['bathroom', 'toilet', 'laundry', 'scullery'];
const WET_FIXTURES = ['wc', 'basin', 'shower', 'bath', 'sink', 'washing-machine', 'dishwasher', 'urinal'];

export interface Ctx {
  p: Project;
  walls: Wall[];
  openings: Opening[];
  rooms: Room[];
  slabs: Slab[];
  roofs: Roof[];
  fixtures: Fixture[];
  pipes: Pipe[];
  stairs: Stair[];
  outlines: Map<Id, WallOutline>;
  groundId: Id;
  storeys: number;
  dwelling: boolean;
  wallById: Map<Id, Wall>;
  levelElevation: (levelId: Id) => number;
  /** Openings in the walls around a room (computed once per check run). */
  roomOpenings: (room: Room) => Opening[];
}

function buildCtx(p: Project): Ctx {
  const els = Object.values(p.elements);
  const walls = els.filter((e): e is Wall => e.type === 'wall');
  const outlines = new Map<Id, WallOutline>();
  for (const level of p.levels) {
    const lw = walls.filter((w) => w.levelId === level.id);
    for (const [id, o] of computeWallOutlines(lw)) outlines.set(id, o);
  }
  const levels = sortedLevels(p);
  let byRoom: Map<Id, Opening[]> | null = null;
  const ctx: Ctx = {
    p,
    walls,
    openings: els.filter((e): e is Opening => e.type === 'door' || e.type === 'window'),
    rooms: els.filter((e): e is Room => e.type === 'room'),
    slabs: els.filter((e): e is Slab => e.type === 'slab'),
    roofs: els.filter((e): e is Roof => e.type === 'roof'),
    fixtures: els.filter((e): e is Fixture => e.type === 'fixture'),
    pipes: els.filter((e): e is Pipe => e.type === 'pipe'),
    stairs: els.filter((e): e is Stair => e.type === 'stair'),
    outlines,
    groundId: levels[0]?.id ?? '',
    storeys: Math.max(1, storeyCount(p)),
    dwelling: isDwelling(p.meta.occupancyClass),
    wallById: new Map(walls.map((w) => [w.id, w])),
    levelElevation: (id) => p.levels.find((l) => l.id === id)?.elevation ?? 0,
    roomOpenings: (room) => {
      if (!byRoom) {
        byRoom = new Map();
        for (const op of ctx.openings) {
          for (const r of roomsOfOpening(ctx, op)) byRoom.set(r.id, [...(byRoom.get(r.id) ?? []), op]);
        }
      }
      return byRoom.get(room.id) ?? [];
    },
  };
  return ctx;
}

const m = (mm: number) => `${fmtNumber(mm / 1000, 2)} m`;
const roomName = (r: Room) => r.name || r.usage;
const F = (severity: Severity, message: string, elementIds: Id[] = []): Finding => ({ severity, message, elementIds });

/** Rooms on each side of an opening (points just beyond each wall face). */
function roomsOfOpening(c: Ctx, op: Opening): Room[] {
  const wall = c.wallById.get(op.wallId);
  if (!wall) return [];
  const fr = openingFrame(wall, op);
  const d = wall.thickness / 2 + 150;
  const pts = [
    { x: fr.center.x + fr.n.x * d, y: fr.center.y + fr.n.y * d },
    { x: fr.center.x - fr.n.x * d, y: fr.center.y - fr.n.y * d },
  ];
  return c.rooms.filter((r) => r.levelId === wall.levelId && pts.some((pt) => pointInPolygon(pt, r.points)));
}

function glazedArea(op: Opening): number {
  if (op.glazing === 'none') return 0;
  return ((op.width * op.height) / 1e6) * op.glazedFraction;
}

function openableArea(op: Opening): number {
  if (op.type !== 'window') return 0;
  return ((op.width * op.height) / 1e6) * op.openableFraction;
}

/** Minimum width of a polygon (rotating-calipers estimate over edge directions). */
function minWidth(pts: Vec2[]): number {
  let best = Infinity;
  for (const [a, b] of polygonEdges(pts)) {
    const L = dist(a, b);
    if (L < 1) continue;
    const nx = -(b.y - a.y) / L;
    const ny = (b.x - a.x) / L;
    let lo = Infinity;
    let hi = -Infinity;
    for (const q of pts) {
      const s = (q.x - a.x) * nx + (q.y - a.y) * ny;
      lo = Math.min(lo, s);
      hi = Math.max(hi, s);
    }
    best = Math.min(best, hi - lo);
  }
  return best;
}

function fixturesInRoom(c: Ctx, r: Room, kinds?: string[]): Fixture[] {
  return c.fixtures.filter(
    (f) => f.levelId === r.levelId && (!kinds || kinds.includes(f.kind)) && pointInPolygon(f.at, r.points),
  );
}

function pipeDistance(pt: Vec2, pipes: Pipe[]): number {
  let best = Infinity;
  for (const pp of pipes) {
    for (let i = 0; i < pp.points.length - 1; i++) best = Math.min(best, distToSegment(pt, pp.points[i], pp.points[i + 1]));
  }
  return best;
}

const engineerOnRecord = (c: Ctx) => (c.p.meta.engineerName ? ` Engineer on record: ${c.p.meta.engineerName}.` : '');

function concreteThickness(c: Ctx, asm: Assembly | undefined): number {
  let t = 0;
  for (const comp of asm?.components ?? []) {
    if (comp.kind === 'layer' && comp.mixId && c.p.mixes[comp.mixId]?.kind === 'concrete') t = Math.max(t, comp.thickness);
  }
  return t;
}

function hasMaterialPrefix(asm: Assembly | undefined, prefix: string): boolean {
  return !!asm?.components.some((x) => 'materialId' in x && typeof x.materialId === 'string' && x.materialId.startsWith(prefix));
}

// ---------------------------------------------------------------------------
// Rules
// ---------------------------------------------------------------------------

export const RULES: RuleDef[] = [
  // ---- Site & zoning -----------------------------------------------------
  {
    id: 'SITE-01', category: 'Site & zoning', title: 'Erf boundary is drawn', ref: 'Municipal zoning scheme; SANS 10400-A (site plan)',
    check: (c) => (c.p.site.boundary.length >= 3 ? [] : [F('warning', 'Draw the erf boundary with the Site tool so the site plan, building lines, coverage and floor area ratio can be checked.')]),
  },
  {
    id: 'SITE-02', category: 'Site & zoning', title: 'Building is inside the erf boundary', ref: 'Municipal zoning scheme',
    check: (c) => {
      const b = c.p.site.boundary;
      if (b.length < 3) return 'na';
      const out: Finding[] = [];
      for (const o of c.outlines.values()) {
        if (outlinePolygon(o).some((pt) => !pointInPolygon(pt, b))) out.push(F('error', `Wall "${o.wall.name || 'wall'}" extends outside the erf boundary.`, [o.wall.id]));
      }
      return out;
    },
  },
  {
    id: 'SITE-03', category: 'Site & zoning', title: 'Building lines (street, side and rear spaces)', ref: 'Municipal zoning scheme',
    check: (c) => {
      const b = c.p.site.boundary;
      if (b.length < 3) return 'na';
      const z = c.p.site.zoning;
      const out: Finding[] = [];
      polygonEdges(b).forEach(([e0, e1], i) => {
        const kind = c.p.site.edgeKinds[i] ?? 'side';
        const need = kind === 'street' ? z.streetSetback : kind === 'rear' ? z.rearSetback : z.sideSetback;
        if (!need) return;
        for (const o of c.outlines.values()) {
          const poly = outlinePolygon(o);
          let dmin = Infinity;
          for (const [a, bb] of polygonEdges(poly)) dmin = Math.min(dmin, segmentDistance(a, bb, e0, e1));
          if (dmin < need - 1) {
            out.push(F('error', `Wall "${o.wall.name || 'wall'}" is ${m(dmin)} from the ${kind} boundary; the building line is ${m(need)}.`, [o.wall.id]));
          }
        }
      });
      return out;
    },
  },
  {
    id: 'SITE-04', category: 'Site & zoning', title: 'Coverage', ref: 'Municipal zoning scheme',
    check: (c) => {
      if (c.p.site.boundary.length < 3 || !c.p.site.zoning.maxCoveragePct) return 'na';
      const cov = coveragePct(c.p);
      return cov > c.p.site.zoning.maxCoveragePct
        ? [F('error', `Coverage is ${fmtNumber(cov, 1)}% of the ${fmtNumber(erfArea(c.p), 0)} m² erf; the maximum is ${c.p.site.zoning.maxCoveragePct}%.`)]
        : [];
    },
  },
  {
    id: 'SITE-05', category: 'Site & zoning', title: 'Floor area ratio (bulk)', ref: 'Municipal zoning scheme',
    check: (c) => {
      if (c.p.site.boundary.length < 3 || !c.p.site.zoning.maxFar) return 'na';
      const far = floorAreaRatio(c.p);
      return far > c.p.site.zoning.maxFar
        ? [F('error', `Floor area ratio is ${fmtNumber(far, 2)} (${fmtNumber(grossFloorArea(c.p), 1)} m² floor area); the maximum is ${c.p.site.zoning.maxFar}.`)]
        : [];
    },
  },
  {
    id: 'SITE-06', category: 'Site & zoning', title: 'Building height', ref: 'Municipal zoning scheme',
    check: (c) => {
      const max = c.p.site.zoning.maxHeight;
      if (!max) return 'na';
      const h = buildingHeight(c.p);
      return h > max ? [F('error', `The highest point is ${m(h)} above natural ground; the height limit is ${m(max)}.`)] : [];
    },
  },
  {
    id: 'SITE-07', category: 'Site & zoning', title: 'Number of storeys', ref: 'Municipal zoning scheme',
    check: (c) => {
      const max = c.p.site.zoning.maxStoreys;
      if (!max) return 'na';
      return c.storeys > max ? [F('error', `The building has ${c.storeys} storeys; the zoning allows ${max}.`)] : [];
    },
  },

  // ---- Submission (Part A) -----------------------------------------------
  {
    id: 'A-01', category: 'Submission (Part A)', title: 'Title block details complete', ref: 'SANS 10400-A; municipal submission requirements',
    check: (c) => {
      const mt = c.p.meta;
      const missing = [
        ['erf number', mt.erfNumber], ['township / suburb', mt.township], ['street address', mt.streetAddress],
        ['municipality', mt.municipality], ['owner', mt.ownerName], ['designer', mt.designerName],
      ].filter(([, v]) => !String(v ?? '').trim()).map(([k]) => k);
      return missing.length ? [F('warning', `Add the ${missing.join(', ')} in Project details; they appear in the title block.`)] : [];
    },
  },
  {
    id: 'A-02', category: 'Submission (Part A)', title: 'Plans by a SACAP-registered person', ref: 'Architectural Profession Act 44 of 2000; SANS 10400-A',
    check: (c) => (c.p.meta.sacapRegNo.trim() ? [] : [F('warning', 'Enter the designer\'s SACAP registration number and category. Municipalities only accept plans from a registered person.')]),
  },
  {
    id: 'A-03', category: 'Submission (Part A)', title: 'Rational design / engineer appointment', ref: 'SANS 10400-A (Form 2), SANS 10400-B',
    check: (c) => {
      const reasons: string[] = [];
      const ids: Id[] = [];
      if (c.storeys > 2) reasons.push(`${c.storeys} storeys`);
      const susp = c.slabs.filter((s) => !s.groundBearing);
      if (susp.length) { reasons.push('suspended concrete slabs'); ids.push(...susp.map((s) => s.id)); }
      const bigRoofs = c.roofs.filter((r) => r.span > param(c.p, 'maxRoofSpan'));
      if (bigRoofs.length) { reasons.push(`roof span over ${m(param(c.p, 'maxRoofSpan'))}`); ids.push(...bigRoofs.map((r) => r.id)); }
      const wide = c.openings.filter((o) => o.width > param(c.p, 'maxOpeningWidth'));
      if (wide.length) { reasons.push(`openings wider than ${m(param(c.p, 'maxOpeningWidth'))}`); ids.push(...wide.map((o) => o.id)); }
      if (c.stairs.length) reasons.push('stairs and upper floors');
      if (!c.dwelling && grossFloorArea(c.p) > 500) reasons.push(`a ${OCCUPANCY[c.p.meta.occupancyClass].name.toLowerCase()} building over 500 m²`);
      if (!reasons.length) return [];
      return [F('warning', `Appoint a professional engineer (Form 2) for the rational design of: ${reasons.join('; ')}.${engineerOnRecord(c)}`, ids)];
    },
  },
  {
    id: 'A-04', category: 'Submission (Part A)', title: 'Drainage layout shown', ref: 'SANS 10400-A; SANS 10400-P',
    check: (c) => {
      const wet = c.fixtures.filter((f) => WET_FIXTURES.includes(f.kind));
      if (!wet.length) return 'na';
      return c.pipes.some((pp) => pp.kind === 'soil' || pp.kind === 'waste') ? [] : [F('warning', 'Draw the drainage layout (Pipe tool: soil and waste drains) to the sewer connection.')];
    },
  },
  {
    id: 'A-05', category: 'Submission (Part A)', title: 'Rooms named with their use', ref: 'SANS 10400-A',
    check: (c) => (c.walls.length && !c.rooms.length ? [F('warning', 'Add rooms (Room tool) so names and areas appear on the plans and the room checks can run.')] : []),
  },
  {
    id: 'A-06', category: 'Submission (Part A)', title: 'NHBRC home enrolment', ref: 'Housing Consumers Protection Measures Act 95 of 1998',
    check: (c) => (c.p.meta.occupancyClass === 'H4' && c.p.meta.workType === 'new'
      ? [F('info', 'New homes must be enrolled with the NHBRC by a registered home builder at least 15 days before construction starts.')]
      : 'na'),
  },

  // ---- Dimensions (Part C) -----------------------------------------------
  {
    id: 'C-01', category: 'Dimensions (Part C)', title: 'Habitable room sizes', ref: 'SANS 10400-C',
    check: (c) => {
      const minA = param(c.p, 'habitableMinArea');
      const minD = param(c.p, 'habitableMinDim');
      const out: Finding[] = [];
      for (const r of c.rooms.filter((x) => HABITABLE.includes(x.usage))) {
        const a = area(r.points) / 1e6;
        const w = minWidth(r.points);
        if (a < minA) out.push(F('error', `${roomName(r)} is ${fmtNumber(a, 1)} m²; habitable rooms need at least ${minA} m².`, [r.id]));
        if (w < minD) out.push(F('error', `${roomName(r)} is only ${m(w)} wide; the minimum dimension is ${m(minD)}.`, [r.id]));
      }
      return out;
    },
  },
  {
    id: 'C-02', category: 'Dimensions (Part C)', title: 'Ceiling heights', ref: 'SANS 10400-C',
    check: (c) => {
      const out: Finding[] = [];
      for (const r of c.rooms) {
        const need = LIT_ROOMS.includes(r.usage) ? param(c.p, 'habitableMinHeight') : r.usage === 'patio' || r.usage === 'garage' ? 0 : param(c.p, 'otherMinHeight');
        if (need && r.ceilingHeight < need) out.push(F('error', `${roomName(r)} ceiling is ${fmtNumber(r.ceilingHeight)} mm; the minimum is ${fmtNumber(need)} mm.`, [r.id]));
      }
      return out;
    },
  },
  {
    id: 'C-03', category: 'Dimensions (Part C)', title: 'Dwelling has a habitable room and a toilet room', ref: 'SANS 10400-C',
    check: (c) => {
      if (!c.dwelling) return 'na';
      const out: Finding[] = [];
      if (!c.rooms.some((r) => HABITABLE.includes(r.usage))) out.push(F('error', 'A dwelling unit needs at least one habitable room.'));
      const wcRoom = c.rooms.some((r) => (r.usage === 'bathroom' || r.usage === 'toilet') && fixturesInRoom(c, r, ['wc']).length);
      if (!wcRoom) out.push(F('error', 'A dwelling unit needs a separate room containing a WC (bathroom or toilet with a WC fixture).'));
      return out;
    },
  },

  // ---- Foundations (Part H) ----------------------------------------------
  {
    id: 'H-01', category: 'Foundations (Part H)', title: 'Foundations under load-bearing walls', ref: 'SANS 10400-H',
    check: (c) => {
      const walls = c.walls.filter((w) => w.levelId === c.groundId && (w.loadBearing || w.external));
      if (!walls.length) return 'na';
      return walls.filter((w) => !w.foundationId || !c.p.assemblies[w.foundationId])
        .map((w) => F('error', `Wall "${w.name || 'wall'}" is load-bearing but has no foundation assigned.`, [w.id]));
    },
  },
  {
    id: 'H-02', category: 'Foundations (Part H)', title: 'Strip footing size', ref: 'SANS 10400-H',
    check: (c) => {
      const walls = wallsOnFootings(c.p);
      if (c.storeys > MAX_STRIP_STOREYS) {
        return [F('warning', `The building has ${c.storeys} storeys. Strip footing sizes only cover one and two storeys, so a professional engineer must design the foundations (Form 2). Costs use the footings as drawn until you enter the engineer's sizes.${engineerOnRecord(c)}`, walls.map((w) => w.id))];
      }
      if (!walls.length) return 'na';
      const bad = new Map<string, Id[]>();
      for (const { wall, size } of undersizedFootings(c.p, c.storeys)) {
        const key = footingText(size);
        bad.set(key, [...(bad.get(key) ?? []), wall.id]);
      }
      const need = footingText(requiredFooting(c.p, c.storeys));
      return [...bad].map(([size, ids]) => F('warning', `${ids.length} load-bearing wall(s) sit on ${size} footings; ${c.storeys >= 2 ? 'double' : 'single'}-storey work needs at least ${need} on normal soils.`, ids));
    },
  },
  {
    id: 'H-03', category: 'Foundations (Part H)', title: 'Site class confirmed', ref: 'SANS 10400-H',
    check: (c) => (c.walls.length ? [F('info', 'Footing sizes assume stable soil. Have the site class confirmed; expansive, collapsible or compressible soils need engineer-designed foundations.')] : 'na'),
  },
  {
    id: 'H-04', category: 'Foundations (Part H)', title: 'Wall height on strip footings', ref: 'SANS 10400-H; SANS 10400-K',
    check: (c) => {
      // from three storeys H-02 already asks for an engineer
      if (c.storeys > MAX_STRIP_STOREYS || !wallsOnFootings(c.p).length) return 'na';
      const max = footingHeightLimit(c.p, c.storeys);
      const ground = c.levelElevation(c.groundId);
      const above = (levelId: Id, z: number) => c.levelElevation(levelId) - ground + z;
      const cover = `Strip footing sizes cover ${c.storeys >= 2 ? 'double' : 'single'}-storey walls up to ${m(max)}, gable included. Have an engineer design the foundations.${engineerOnRecord(c)}`;
      const out: Finding[] = [];

      const tops = c.walls.filter((w) => w.external || w.loadBearing)
        .map((w) => ({ id: w.id, top: above(w.levelId, w.baseOffset + w.height) })).filter((w) => w.top > max);
      if (tops.length) out.push(F('warning', `${tops.length} wall(s) reach ${m(Math.max(...tops.map((w) => w.top)))} above the ground floor. ${cover}`, tops.map((w) => w.id)));

      for (const r of c.roofs) {
        const gable = gableTop(r);
        if (gable === null || above(r.levelId, gable) <= max) continue;
        // a roof on columns (a carport, a veranda) puts no gable on the walls
        const footprint = rectCorners(r.center, r.length + 600, r.span + 600, r.rotation);
        if (!c.walls.some((w) => w.levelId === r.levelId && pointInPolygon({ x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 }, footprint))) continue;
        out.push(F('warning', `The gable of "${r.name || 'roof'}" reaches ${m(above(r.levelId, gable))} above the ground floor. ${cover}`, [r.id]));
      }
      return out;
    },
  },

  // ---- Floors (Part J) ----------------------------------------------------
  {
    id: 'J-01', category: 'Floors (Part J)', title: 'Surface bed thickness', ref: 'SANS 10400-J',
    check: (c) => {
      const min = param(c.p, 'slabMinThk');
      const slabs = c.slabs.filter((s) => s.groundBearing);
      if (!slabs.length) return 'na';
      return slabs.filter((s) => concreteThickness(c, c.p.assemblies[s.assemblyId]) < min)
        .map((s) => F('error', `Floor slab "${s.name || 'slab'}" has less than ${min} mm of concrete.`, [s.id]));
    },
  },
  {
    id: 'J-02', category: 'Floors (Part J)', title: 'Damp-proof membrane under surface beds', ref: 'SANS 10400-J',
    check: (c) => {
      const slabs = c.slabs.filter((s) => s.groundBearing);
      if (!slabs.length) return 'na';
      return slabs.filter((s) => {
        const asm = c.p.assemblies[s.assemblyId];
        return !(asm?.hasDpm || hasMaterialPrefix(asm, 'dpm'));
      }).map((s) => F('error', `Floor slab "${s.name || 'slab'}" has no damp-proof membrane in its assembly.`, [s.id]));
    },
  },
  {
    id: 'J-03', category: 'Floors (Part J)', title: 'Floor level above natural ground', ref: 'SANS 10400-J; municipal by-laws',
    check: (c) => {
      const min = param(c.p, 'floorAboveGroundMin');
      return c.p.site.floorAboveGround < min
        ? [F('warning', `Finished floor is ${c.p.site.floorAboveGround} mm above natural ground; provide at least ${min} mm (Project › Site).`)]
        : [];
    },
  },
  {
    id: 'J-04', category: 'Floors (Part J)', title: 'Ground floor slab provided', ref: 'SANS 10400-J',
    check: (c) => {
      const rooms = c.rooms.filter((r) => r.levelId === c.groundId);
      if (!rooms.length) return 'na';
      const slabs = c.slabs.filter((s) => s.levelId === c.groundId);
      const uncovered = rooms.filter((r) => !slabs.some((s) => pointInPolygon(centroid(r.points), s.points)));
      return uncovered.map((r) => F('warning', `${roomName(r)} has no floor slab under it. Use the Slab tool (from outline).`, [r.id]));
    },
  },

  // ---- Walls (Part K) -----------------------------------------------------
  {
    id: 'K-01', category: 'Walls (Part K)', title: 'External wall thickness', ref: 'SANS 10400-K',
    check: (c) => {
      const out: Finding[] = [];
      for (const w of c.walls.filter((x) => x.external)) {
        const asm = c.p.assemblies[w.assemblyId];
        if (asm && asm.masonry === false) continue;
        const twoStoreyGround = c.storeys >= 2 && w.levelId === c.groundId;
        const min = param(c.p, twoStoreyGround ? 'extWallMinThk2' : 'extWallMinThk1');
        if (w.thickness < min) out.push(F('error', `External wall "${w.name || 'wall'}" is ${w.thickness} mm thick; at least ${min} mm is required${twoStoreyGround ? ' under an upper storey' : ''}.`, [w.id]));
      }
      return out;
    },
  },
  {
    id: 'K-02', category: 'Walls (Part K)', title: 'Wall height to thickness', ref: 'SANS 10400-K',
    check: (c) => {
      const max = param(c.p, 'maxSlenderness');
      return c.walls.filter((w) => w.height / Math.max(1, w.thickness) > max)
        .map((w) => F('warning', `Wall "${w.name || 'wall'}" is ${fmtNumber(w.height)} mm high and ${w.thickness} mm thick (ratio ${fmtNumber(w.height / w.thickness, 1)} > ${max}). Add piers or returns, or have it designed.`, [w.id]));
    },
  },
  {
    id: 'K-03', category: 'Walls (Part K)', title: 'Damp-proof course in ground floor walls', ref: 'SANS 10400-K',
    check: (c) => {
      const walls = c.walls.filter((w) => w.levelId === c.groundId);
      if (!walls.length) return 'na';
      return walls.filter((w) => {
        const asm = c.p.assemblies[w.assemblyId];
        if (!asm || asm.masonry === false) return false;
        return !(asm.hasDpc || hasMaterialPrefix(asm, 'dpc'));
      }).map((w) => F('error', `Wall "${w.name || 'wall'}" is masonry on the ground floor but its assembly has no DPC.`, [w.id]));
    },
  },
  {
    id: 'K-04', category: 'Walls (Part K)', title: 'Wide openings', ref: 'SANS 10400-K',
    check: (c) => {
      const max = param(c.p, 'maxOpeningWidth');
      return c.openings.filter((o) => o.width > max)
        .map((o) => F('warning', `${o.type === 'door' ? 'Door' : 'Window'} "${o.name || o.type}" is ${fmtNumber(o.width)} mm wide; openings over ${fmtNumber(max)} mm need an engineer-designed lintel or beam.`, [o.id]));
    },
  },
  {
    id: 'K-05', category: 'Walls (Part K)', title: 'Masonry between openings and wall ends', ref: 'SANS 10400-K (good practice)',
    check: (c) => {
      const min = param(c.p, 'minPier');
      const out: Finding[] = [];
      for (const o of c.openings) {
        const w = c.wallById.get(o.wallId);
        if (!w || !w.external) continue;
        const L = dist(w.a, w.b);
        const left = o.offset - o.width / 2;
        const right = L - (o.offset + o.width / 2);
        const near = Math.min(left, right) - w.thickness / 2;
        if (near < min && o.doorKind !== 'garage') out.push(F('warning', `"${o.name || o.type}" is ${fmtNumber(Math.max(0, near))} mm from the end of wall "${w.name || 'wall'}"; keep at least ${min} mm of masonry.`, [o.id]));
      }
      return out;
    },
  },

  // ---- Roofs (Part L) -----------------------------------------------------
  {
    id: 'L-01', category: 'Roofs (Part L)', title: 'Roof pitch suits the covering', ref: 'SANS 10400-L; manufacturer',
    check: (c) => {
      if (!c.roofs.length) return 'na';
      const out: Finding[] = [];
      for (const r of c.roofs) {
        const asm = c.p.assemblies[r.assemblyId];
        const cov = asm?.roofCovering;
        if (!cov) continue;
        if (cov === 'membrane') {
          if (r.pitch > param(c.p, 'maxFlatPitch')) out.push(F('warning', `Membrane roof "${r.name || 'roof'}" at ${r.pitch}° is steeper than ${param(c.p, 'maxFlatPitch')}°.`, [r.id]));
          continue;
        }
        let min = 0;
        if (cov === 'concrete-tile' || cov === 'clay-tile') {
          const underlay = hasMaterialPrefix(asm, 'underlay');
          min = param(c.p, underlay ? 'pitchTileUnderlay' : 'pitchTileNoUnderlay');
        } else if (cov === 'metal-sheet') min = param(c.p, 'pitchMetal');
        else if (cov === 'fibre-cement') min = param(c.p, 'pitchFibreCement');
        else if (cov === 'thatch') min = param(c.p, 'pitchThatch');
        else if (cov === 'slate') min = param(c.p, 'pitchSlate');
        if (r.shape !== 'flat' && r.pitch < min) out.push(F('error', `Roof "${r.name || 'roof'}" is pitched at ${r.pitch}°; ${cov.replace('-', ' ')} needs at least ${min}°.`, [r.id]));
        if (r.shape === 'flat' && cov !== 'metal-sheet') out.push(F('error', `Roof "${r.name || 'roof'}" is flat but covered with ${cov.replace('-', ' ')}. Use a membrane assembly or a pitched shape.`, [r.id]));
      }
      return out;
    },
  },
  {
    id: 'L-02', category: 'Roofs (Part L)', title: 'Truss spacing', ref: 'SANS 10400-L; truss supplier',
    check: (c) => {
      if (!c.roofs.length) return 'na';
      const out: Finding[] = [];
      for (const r of c.roofs) {
        const asm = c.p.assemblies[r.assemblyId];
        const truss = asm?.components.find((x) => x.kind === 'members' && x.spacedAlong === 'length');
        if (!truss || truss.kind !== 'members') continue;
        const tiles = asm?.roofCovering === 'concrete-tile' || asm?.roofCovering === 'clay-tile' || asm?.roofCovering === 'slate';
        const max = param(c.p, tiles ? 'trussSpacingTile' : 'trussSpacingSheet');
        if (truss.spacing > max) out.push(F('warning', `Roof "${r.name || 'roof'}" has trusses at ${truss.spacing} mm centres; ${tiles ? 'tiled' : 'sheeted'} roofs normally need ${max} mm or less.`, [r.id]));
      }
      return out;
    },
  },
  {
    id: 'L-03', category: 'Roofs (Part L)', title: 'Every room is roofed', ref: 'SANS 10400-L',
    check: (c) => {
      if (!c.rooms.length) return 'na';
      const out: Finding[] = [];
      for (const r of c.rooms) {
        if (r.usage === 'patio') continue;
        const pt = centroid(r.points);
        const el = c.levelElevation(r.levelId);
        const roofed = c.roofs.some((rf) => c.levelElevation(rf.levelId) >= el && pointInPolygon(pt, roofEavesFootprint(rf)))
          || c.slabs.some((s) => c.levelElevation(s.levelId) > el && pointInPolygon(pt, s.points));
        if (!roofed) out.push(F('warning', `${roomName(r)} is not under a roof or an upper floor.`, [r.id]));
      }
      return out;
    },
  },
  {
    id: 'L-04', category: 'Roofs (Part L)', title: 'Roof span within deemed-to-satisfy limits', ref: 'SANS 10400-L; SANS 10243',
    check: (c) => {
      if (!c.roofs.length) return 'na';
      const max = param(c.p, 'maxRoofSpan');
      return c.roofs.filter((r) => r.span > max).map((r) => F('warning', `Roof "${r.name || 'roof'}" spans ${m(r.span)}; spans over ${m(max)} need a truss design by a competent person.`, [r.id]));
    },
  },
  {
    id: 'L-05', category: 'Roofs (Part L)', title: 'Roof anchorage', ref: 'SANS 10400-L',
    check: (c) => (c.roofs.length ? [F('info', 'Anchor every truss or rafter to the walls with straps or wire built into the brickwork, as set out in SANS 10400-L.', c.roofs.map((r) => r.id))] : 'na'),
  },

  // ---- Stairs (Part M) ----------------------------------------------------
  {
    id: 'M-01', category: 'Stairs (Part M)', title: 'Stair risers, goings and width', ref: 'SANS 10400-M',
    check: (c) => {
      if (!c.stairs.length) return 'na';
      const out: Finding[] = [];
      for (const s of c.stairs) {
        const riser = s.rise / Math.max(1, s.risers);
        const going = s.run / Math.max(1, s.risers - 1);
        const minW = param(c.p, c.dwelling ? 'stairMinWidthDwelling' : 'stairMinWidthOther');
        if (riser > param(c.p, 'stairMaxRiser')) out.push(F('error', `Stair "${s.name || 'stair'}": riser ${fmtNumber(riser)} mm exceeds ${param(c.p, 'stairMaxRiser')} mm. Add risers.`, [s.id]));
        if (going < param(c.p, 'stairMinGoing')) out.push(F('error', `Stair "${s.name || 'stair'}": going ${fmtNumber(going)} mm is less than ${param(c.p, 'stairMinGoing')} mm. Lengthen the run.`, [s.id]));
        if (s.width < minW) out.push(F('error', `Stair "${s.name || 'stair'}" is ${s.width} mm wide; at least ${minW} mm is required.`, [s.id]));
        const blondel = 2 * riser + going;
        if (blondel < 550 || blondel > 700) out.push(F('warning', `Stair "${s.name || 'stair'}": 2 × riser + going = ${fmtNumber(blondel)} mm (comfortable range 550–700 mm).`, [s.id]));
      }
      return out;
    },
  },

  // ---- Glazing (Part N) ---------------------------------------------------
  {
    id: 'N-01', category: 'Glazing (Part N)', title: 'Safety glazing', ref: 'SANS 10400-N',
    check: (c) => {
      const sill = param(c.p, 'safetyGlazingSill');
      const out: Finding[] = [];
      for (const o of c.openings) {
        if (o.glazing === 'safety' || o.glazing === 'none') continue;
        if (o.type === 'window' && o.sill < sill) out.push(F('error', `Window "${o.name || 'window'}" has a ${o.sill} mm sill; glazing below ${sill} mm must be safety glass.`, [o.id]));
        if (o.type === 'door' && o.glazedFraction > 0) out.push(F('error', `Door "${o.name || 'door'}" is glazed; glazing in doors must be safety glass.`, [o.id]));
      }
      return out;
    },
  },

  // ---- Lighting & ventilation (Part O) -----------------------------------
  {
    id: 'O-01', category: 'Lighting & ventilation (Part O)', title: 'Natural lighting', ref: 'SANS 10400-O',
    check: (c) => {
      const pct = param(c.p, 'lightingPct');
      const rooms = c.rooms.filter((r) => LIT_ROOMS.includes(r.usage));
      if (!rooms.length) return 'na';
      const out: Finding[] = [];
      for (const r of rooms) {
        const fa = area(r.points) / 1e6;
        const glazed = c.roomOpenings(r).reduce((s, o) => s + glazedArea(o), 0);
        const need = Math.max(fa * (pct / 100), param(c.p, 'minOpenable'));
        if (glazed + 1e-6 < need) out.push(F('error', `${roomName(r)}: ${fmtNumber(glazed, 2)} m² of glazing for ${fmtNumber(fa, 1)} m²; needs ${fmtNumber(need, 2)} m² (${pct}% of floor area).`, [r.id]));
      }
      return out;
    },
  },
  {
    id: 'O-02', category: 'Lighting & ventilation (Part O)', title: 'Natural ventilation of habitable rooms', ref: 'SANS 10400-O',
    check: (c) => {
      const pct = param(c.p, 'ventilationPct');
      const rooms = c.rooms.filter((r) => LIT_ROOMS.includes(r.usage));
      if (!rooms.length) return 'na';
      const out: Finding[] = [];
      for (const r of rooms) {
        if (r.mechanicalVentilation) continue;
        const fa = area(r.points) / 1e6;
        const open = c.roomOpenings(r).reduce((s, o) => s + openableArea(o), 0);
        const need = Math.max(fa * (pct / 100), param(c.p, 'minOpenable'));
        if (open + 1e-6 < need) out.push(F('error', `${roomName(r)}: ${fmtNumber(open, 2)} m² openable for ${fmtNumber(fa, 1)} m²; needs ${fmtNumber(need, 2)} m², or mark it mechanically ventilated.`, [r.id]));
      }
      return out;
    },
  },
  {
    id: 'O-03', category: 'Lighting & ventilation (Part O)', title: 'Bathroom, toilet and laundry ventilation', ref: 'SANS 10400-O',
    check: (c) => {
      const rooms = c.rooms.filter((r) => WET_ROOMS.includes(r.usage));
      if (!rooms.length) return 'na';
      const pct = param(c.p, 'ventilationPct');
      const out: Finding[] = [];
      for (const r of rooms) {
        if (r.mechanicalVentilation || fixturesInRoom(c, r, ['extractor']).length) continue;
        const fa = area(r.points) / 1e6;
        const open = c.roomOpenings(r).reduce((s, o) => s + openableArea(o), 0);
        const need = Math.max(fa * (pct / 100), param(c.p, 'minOpenable'));
        if (open + 1e-6 < need) out.push(F('error', `${roomName(r)} needs ${fmtNumber(need, 2)} m² openable window (has ${fmtNumber(open, 2)} m²) or an extractor fan.`, [r.id]));
      }
      return out;
    },
  },

  // ---- Drainage & plumbing (Part P) ----------------------------------------
  {
    id: 'P-01', category: 'Drainage & plumbing (Part P)', title: 'Drainage for sanitary fixtures', ref: 'SANS 10400-P',
    check: (c) => {
      const wet = c.fixtures.filter((f) => WET_FIXTURES.includes(f.kind));
      if (!wet.length) return 'na';
      return c.pipes.some((pp) => pp.kind === 'soil' || pp.kind === 'waste') ? [] : [F('error', `${wet.length} sanitary fixture(s) but no soil or waste drains drawn.`, wet.map((f) => f.id))];
    },
  },
  {
    id: 'P-02', category: 'Drainage & plumbing (Part P)', title: 'Fixtures connected to drains', ref: 'SANS 10400-P',
    check: (c) => {
      const drains = c.pipes.filter((pp) => pp.kind === 'soil' || pp.kind === 'waste');
      const wet = c.fixtures.filter((f) => WET_FIXTURES.includes(f.kind));
      if (!wet.length || !drains.length) return 'na';
      const max = param(c.p, 'fixtureToDrainMax');
      return wet.filter((f) => pipeDistance(f.at, drains) > max)
        .map((f) => F('warning', `${f.kind.toUpperCase()} is more than ${m(max)} from any drain; draw its branch drain.`, [f.id]));
    },
  },
  {
    id: 'P-03', category: 'Drainage & plumbing (Part P)', title: 'Soil drain diameter', ref: 'SANS 10400-P',
    check: (c) => {
      const soil = c.pipes.filter((pp) => pp.kind === 'soil');
      if (!soil.length) return 'na';
      const min = param(c.p, 'soilDrainMinDia');
      return soil.filter((pp) => pp.diameter < min).map((pp) => F('error', `Soil drain is Ø${pp.diameter} mm; soil drains must be at least ${min} mm nominal.`, [pp.id]));
    },
  },
  {
    id: 'P-04', category: 'Drainage & plumbing (Part P)', title: 'Drain gradients', ref: 'SANS 10400-P',
    check: (c) => {
      const gravity = c.pipes.filter((pp) => pp.kind === 'soil' || pp.kind === 'waste' || pp.kind === 'storm');
      if (!gravity.length) return 'na';
      const out: Finding[] = [];
      for (const pp of gravity) {
        const max = pp.diameter >= 150 ? param(c.p, 'drainMaxGradient150') : param(c.p, 'drainMaxGradient100');
        if (!pp.gradient || pp.gradient <= 0) out.push(F('error', `${pp.kind} drain has no fall set. Enter the gradient (e.g. 1:${max}).`, [pp.id]));
        else if (pp.diameter >= 100 && pp.gradient > max) out.push(F('error', `${pp.kind} drain Ø${pp.diameter} at 1:${pp.gradient} is flatter than the 1:${max} minimum fall.`, [pp.id]));
      }
      return out;
    },
  },
  {
    id: 'P-05', category: 'Drainage & plumbing (Part P)', title: 'Drain ventilation', ref: 'SANS 10400-P',
    check: (c) => {
      if (!c.fixtures.some((f) => f.kind === 'wc' || f.kind === 'urinal')) return 'na';
      const vented = c.pipes.some((pp) => pp.kind === 'vent') || c.fixtures.some((f) => f.kind === 'vent-valve');
      return vented ? [] : [F('error', 'Provide a vent pipe at the head of the drain (or an approved vent valve).')];
    },
  },
  {
    id: 'P-06', category: 'Drainage & plumbing (Part P)', title: 'Access at bends (rodding / inspection eyes)', ref: 'SANS 10400-P',
    check: (c) => {
      const soil = c.pipes.filter((pp) => pp.kind === 'soil' || pp.kind === 'waste');
      if (!soil.length) return 'na';
      const access = c.fixtures.filter((f) => f.kind === 'rodding-eye' || f.kind === 'inspection-eye');
      let missing = 0;
      const ids: Id[] = [];
      for (const pp of soil) {
        for (let i = 1; i < pp.points.length - 1; i++) {
          const a1 = angleDeg(sub(pp.points[i], pp.points[i - 1]));
          const a2 = angleDeg(sub(pp.points[i + 1], pp.points[i]));
          let turn = Math.abs(a2 - a1) % 360;
          if (turn > 180) turn = 360 - turn;
          if (turn < 10) continue;
          if (!access.some((f) => dist(f.at, pp.points[i]) <= 1000)) {
            missing++;
            if (!ids.includes(pp.id)) ids.push(pp.id);
          }
        }
      }
      return missing ? [F('warning', `${missing} drain bend(s) without a rodding eye or inspection eye within 1 m.`, ids)] : [];
    },
  },
  {
    id: 'P-07', category: 'Drainage & plumbing (Part P)', title: 'Connection to the sewer', ref: 'SANS 10400-P / Q',
    check: (c) => {
      if (!c.pipes.some((pp) => pp.kind === 'soil')) return 'na';
      return c.fixtures.some((f) => f.kind === 'sewer-connection') ? [] : [F('warning', 'Show the connection to the municipal sewer (or the septic / conservancy tank) with a Sewer connection point.')];
    },
  },
  {
    id: 'P-08', category: 'Drainage & plumbing (Part P)', title: 'Gully for waste water', ref: 'SANS 10400-P',
    check: (c) => {
      const waste = c.fixtures.filter((f) => ['sink', 'washing-machine', 'dishwasher', 'bath', 'shower', 'basin'].includes(f.kind));
      if (!waste.length) return 'na';
      return c.fixtures.some((f) => f.kind === 'gully') ? [] : [F('warning', 'Waste water fixtures normally discharge through a gully. Add a gully on the drainage layout.')];
    },
  },
  {
    id: 'P-09', category: 'Drainage & plumbing (Part P)', title: 'Water supply isolating valve', ref: 'SANS 10252-1',
    check: (c) => {
      if (!c.fixtures.some((f) => WET_FIXTURES.includes(f.kind) || f.kind === 'geyser')) return 'na';
      return c.fixtures.some((f) => f.kind === 'stopcock') ? [] : [F('warning', 'Show the stopcock (isolating valve) on the incoming water supply.')];
    },
  },

  // ---- Water heating ---------------------------------------------------------
  {
    id: 'W-01', category: 'Water heating (SANS 10254 / XA)', title: 'Geyser safety devices', ref: 'SANS 10254',
    check: (c) => {
      const g = c.fixtures.filter((f) => f.kind === 'geyser');
      if (!g.length) return 'na';
      const out: Finding[] = [];
      for (const f of g) {
        const missing = [!f.dripTray && 'drip tray with drain', !f.vacuumBreakers && 'vacuum breakers', !f.pressureValve && 'pressure control valve'].filter(Boolean);
        if (missing.length) out.push(F('error', `Water heater "${f.name || 'geyser'}" is missing: ${missing.join(', ')}.`, [f.id]));
      }
      return out;
    },
  },
  {
    id: 'W-02', category: 'Water heating (SANS 10254 / XA)', title: 'At least 50% of hot water from non-resistance heating', ref: 'SANS 10400-XA (XA2)',
    check: (c) => {
      const g = c.fixtures.filter((f) => f.kind === 'geyser');
      if (!g.length) return 'na';
      const share = (g.filter((f) => f.geyserType !== 'electric').length / g.length) * 100;
      const need = param(c.p, 'hotWaterNonResistancePct');
      return share + 1e-6 >= need ? [] : [F('error', `${fmtNumber(100 - share, 0)}% of water heaters are plain electric. At least ${need}% of hot water must come from solar, heat pump, gas or heat recovery.`, g.filter((f) => f.geyserType === 'electric').map((f) => f.id))];
    },
  },
  {
    id: 'W-03', category: 'Water heating (SANS 10254 / XA)', title: 'Hot water pipe insulation', ref: 'SANS 10400-XA',
    check: (c) => (c.fixtures.some((f) => f.kind === 'geyser') ? [F('info', 'Insulate hot water pipes as required by SANS 10400-XA, and note it on the drawings.')] : 'na'),
  },

  // ---- Electrical ------------------------------------------------------------
  {
    id: 'E-01', category: 'Electrical (SANS 10142-1)', title: 'Distribution board', ref: 'SANS 10142-1',
    check: (c) => {
      if (!c.rooms.length && !c.fixtures.length) return 'na';
      return c.fixtures.some((f) => f.kind === 'db') ? [] : [F('error', 'Show the distribution board (DB) position.')];
    },
  },
  {
    id: 'E-02', category: 'Electrical (SANS 10142-1)', title: 'Earth leakage protection (30 mA)', ref: 'SANS 10142-1',
    check: (c) => {
      const dbs = c.fixtures.filter((f) => f.kind === 'db');
      if (!dbs.length) return 'na';
      return dbs.filter((f) => !f.earthLeakage).map((f) => F('error', 'Socket-outlet circuits must be protected by a 30 mA earth leakage device. Tick "Earth leakage" on the DB.', [f.id]));
    },
  },
  {
    id: 'E-03', category: 'Electrical (SANS 10142-1)', title: 'Artificial lighting in every room', ref: 'NBR O1(3); SANS 10142-1',
    check: (c) => {
      if (!c.rooms.length) return 'na';
      return c.rooms.filter((r) => r.usage !== 'patio' && !fixturesInRoom(c, r, ['light']).length)
        .map((r) => F('warning', `${roomName(r)} has no light point.`, [r.id]));
    },
  },
  {
    id: 'E-04', category: 'Electrical (SANS 10142-1)', title: 'Socket outlets away from water', ref: 'SANS 10142-1',
    check: (c) => {
      const d = param(c.p, 'socketWetDistance');
      const wet = c.fixtures.filter((f) => ['bath', 'shower', 'basin'].includes(f.kind));
      const sockets = c.fixtures.filter((f) => f.kind === 'socket' || f.kind === 'socket-double');
      if (!wet.length || !sockets.length) return 'na';
      const out: Finding[] = [];
      for (const s of sockets) {
        const near = wet.find((w) => w.levelId === s.levelId && dist(w.at, s.at) < d);
        if (near) out.push(F('warning', `Socket outlet is ${fmtNumber(dist(near.at, s.at))} mm from a ${near.kind}; keep at least ${d} mm and check bathroom zones with the electrician.`, [s.id, near.id]));
      }
      return out;
    },
  },
  {
    id: 'E-05', category: 'Electrical (SANS 10142-1)', title: 'Points per circuit', ref: 'SANS 10142-1',
    check: (c) => {
      const pts = c.fixtures.filter((f) => ['socket', 'socket-double', 'light'].includes(f.kind));
      if (!pts.length) return 'na';
      const max = param(c.p, 'maxPointsPerCircuit');
      const byCircuit = new Map<string, Fixture[]>();
      let unassigned = 0;
      for (const f of pts) {
        if (!f.circuit.trim()) { unassigned++; continue; }
        byCircuit.set(f.circuit.trim(), [...(byCircuit.get(f.circuit.trim()) ?? []), f]);
      }
      const out: Finding[] = [];
      for (const [circ, list] of byCircuit) {
        if (list.length > max) out.push(F('warning', `Circuit ${circ} has ${list.length} points (more than ${max}).`, list.map((f) => f.id)));
      }
      if (unassigned) out.push(F('info', `${unassigned} light/socket point(s) have no circuit assigned. Assign circuits to check the loading.`));
      return out;
    },
  },
  {
    id: 'E-06', category: 'Electrical (SANS 10142-1)', title: 'Isolators for geysers and stoves', ref: 'SANS 10142-1',
    check: (c) => {
      const fixed = c.fixtures.filter((f) => f.kind === 'geyser' || f.kind === 'stove');
      if (!fixed.length) return 'na';
      const iso = c.fixtures.filter((f) => f.kind === 'isolator');
      return fixed.filter((f) => !iso.some((i) => i.levelId === f.levelId && dist(i.at, f.at) <= 3000))
        .map((f) => F('warning', `${f.kind === 'geyser' ? 'Geyser' : 'Stove'} has no isolator within 3 m.`, [f.id]));
    },
  },
  {
    id: 'E-07', category: 'Electrical (SANS 10142-1)', title: 'Certificate of Compliance', ref: 'Electrical Installation Regulations, 2009',
    check: (c) => (c.fixtures.some((f) => ELECTRICAL_LIKE.includes(f.kind)) ? [F('info', 'A registered electrician must issue a Certificate of Compliance (CoC) for the installation.')] : 'na'),
  },

  // ---- Fire ------------------------------------------------------------------
  {
    id: 'T-01', category: 'Fire (Part T / W)', title: 'Travel distance to an exit', ref: 'SANS 10400-T',
    check: (c) => {
      if (c.dwelling || !c.rooms.length) return 'na';
      const max = param(c.p, 'travelDistanceMax');
      const out: Finding[] = [];
      for (const level of c.p.levels) {
        const exits = c.openings.filter((o) => {
          const w = c.wallById.get(o.wallId);
          return o.type === 'door' && w?.levelId === level.id && (o.isExit || w.external);
        });
        const rooms = c.rooms.filter((r) => r.levelId === level.id);
        if (!rooms.length) continue;
        if (!exits.length) {
          out.push(F('error', `${level.name} has no exit doors (mark external doors, or tick "Escape / exit door").`, rooms.map((r) => r.id)));
          continue;
        }
        const exitPts = exits.map((o) => openingFrame(c.wallById.get(o.wallId)!, o).center);
        for (const r of rooms) {
          const far = Math.max(...r.points.map((pt) => Math.min(...exitPts.map((e) => dist(pt, e)))));
          if (far > max) out.push(F('error', `${roomName(r)}: about ${m(far)} to the nearest exit (straight line); the limit is ${m(max)}.`, [r.id]));
        }
      }
      return out;
    },
  },
  {
    id: 'T-02', category: 'Fire (Part T / W)', title: 'Number of exits', ref: 'SANS 10400-T; SANS 10400-A population',
    check: (c) => {
      if (c.dwelling) return 'na';
      const occ = OCCUPANCY[c.p.meta.occupancyClass];
      if (!occ.m2PerPerson) return 'na';
      const out: Finding[] = [];
      for (const level of c.p.levels) {
        const nfa = netFloorArea(c.p, level.id);
        if (!nfa) continue;
        const pop = Math.ceil(nfa / occ.m2PerPerson);
        const exits = c.openings.filter((o) => {
          const w = c.wallById.get(o.wallId);
          return o.type === 'door' && w?.levelId === level.id && (o.isExit || w.external);
        });
        if (pop > param(c.p, 'twoExitsPopulation') && exits.length < 2) {
          out.push(F('warning', `${level.name}: estimated population ${pop} (${occ.m2PerPerson} m²/person) with ${exits.length} exit door(s). Provide at least two independent exits.`));
        }
      }
      return out;
    },
  },
  {
    id: 'T-03', category: 'Fire (Part T / W)', title: 'Portable fire extinguishers', ref: 'SANS 10400-T / W',
    check: (c) => {
      if (c.dwelling) return 'na';
      const gfa = grossFloorArea(c.p);
      if (!gfa) return 'na';
      const need = Math.max(1, Math.ceil(gfa / param(c.p, 'extinguisherArea')));
      const have = c.fixtures.filter((f) => f.kind === 'extinguisher').length;
      return have >= need ? [] : [F('warning', `${have} fire extinguisher(s) shown; about ${need} are expected for ${fmtNumber(gfa, 0)} m² (1 per ${param(c.p, 'extinguisherArea')} m²).`)];
    },
  },
  {
    id: 'T-04', category: 'Fire (Part T / W)', title: 'Smoke detection in dwellings', ref: 'SANS 10400-T (recommended practice)',
    check: (c) => {
      if (!c.dwelling || !c.rooms.length) return 'na';
      return c.fixtures.some((f) => f.kind === 'smoke-detector') ? [] : [F('info', 'Consider smoke detectors in passages outside bedrooms.')];
    },
  },
  {
    id: 'T-05', category: 'Fire (Part T / W)', title: 'Fire protection plan', ref: 'SANS 10400-T',
    check: (c) => {
      if (c.dwelling) return 'na';
      return grossFloorArea(c.p) > 500 ? [F('info', 'Buildings of this size and class usually need a fire protection plan (rational design by a fire engineer) and fire department comment.')] : [];
    },
  },

  // ---- Accessibility ----------------------------------------------------------
  {
    id: 'S-01', category: 'Accessibility (Part S)', title: 'Accessible toilet', ref: 'SANS 10400-S',
    check: (c) => {
      if (c.dwelling) return 'na';
      const wcs = c.fixtures.filter((f) => f.kind === 'wc');
      if (!wcs.length) return 'na';
      return wcs.some((f) => f.accessible) ? [] : [F('error', 'Provide at least one accessible WC (tick "Accessible" on a WC fixture and size the room for wheelchair use).')];
    },
  },
  {
    id: 'S-02', category: 'Accessibility (Part S)', title: 'Entrance door clear width', ref: 'SANS 10400-S',
    check: (c) => {
      if (c.dwelling) return 'na';
      const min = param(c.p, 'accessibleDoorClear');
      const doors = c.openings.filter((o) => o.type === 'door' && (o.isExit || c.wallById.get(o.wallId)?.external));
      if (!doors.length) return 'na';
      return doors.filter((o) => o.doorKind !== 'garage' && o.width - 100 < min)
        .map((o) => F('warning', `Entrance "${o.name || 'door'}" gives about ${fmtNumber(o.width - 100)} mm clear opening; at least ${min} mm is needed.`, [o.id]));
    },
  },
  {
    id: 'S-03', category: 'Accessibility (Part S)', title: 'Level or ramped access', ref: 'SANS 10400-S',
    check: (c) => {
      if (c.dwelling) return 'na';
      const h = c.p.site.floorAboveGround;
      if (h <= 0) return [];
      const n = param(c.p, 'rampMaxGradient');
      return [F('info', `The floor is ${h} mm above ground: show a ramp of at least ${m(h * n)} (1:${n}) or level access at the entrance.`)];
    },
  },

  // ---- Energy (XA) ---------------------------------------------------------------
  {
    id: 'X-01', category: 'Energy efficiency (Part XA)', title: 'Fenestration area', ref: 'SANS 10400-XA; SANS 204',
    check: (c) => {
      const max = param(c.p, 'fenestrationMaxPct');
      const out: Finding[] = [];
      for (const level of c.p.levels) {
        const nfa = netFloorArea(c.p, level.id) || levelFloorArea(c.p, level.id);
        if (!nfa) continue;
        const glazed = c.openings.filter((o) => c.wallById.get(o.wallId)?.levelId === level.id && c.wallById.get(o.wallId)?.external)
          .reduce((s, o) => s + glazedArea(o), 0);
        const pct = (glazed / nfa) * 100;
        if (pct > max) out.push(F('warning', `${level.name}: glazing is ${fmtNumber(pct, 1)}% of the net floor area (deemed-to-satisfy limit ${max}%). Do a fenestration calculation or specify better glazing.`));
      }
      return out;
    },
  },
  {
    id: 'X-02', category: 'Energy efficiency (Part XA)', title: 'Roof and ceiling insulation', ref: 'SANS 10400-XA 4.2.1',
    check: (c) => {
      if (!c.roofs.length) return 'na';
      const zone = Math.min(6, Math.max(1, Math.round(c.p.settings.climaticZone || 1)));
      const need = param(c.p, `roofRZone${zone}`);
      const credit = param(c.p, 'roofSpaceR');
      const byCombo = new Map<string, Finding>();
      for (const r of c.rooms) {
        if (r.usage === 'patio' || r.usage === 'garage') continue; // unconditioned spaces
        const pt = centroid(r.points);
        const el = c.levelElevation(r.levelId);
        const roof = c.roofs.find((rf) => c.levelElevation(rf.levelId) >= el && pointInPolygon(pt, roofWallFootprint(rf)));
        if (!roof) continue;
        const ceil = r.ceilingId ? c.p.assemblies[r.ceilingId] : undefined;
        const roofAsm = c.p.assemblies[roof.assemblyId];
        const rv = (ceil ? assemblyRValue(ceil, c.p.materials) : 0) + (roofAsm ? assemblyRValue(roofAsm, c.p.materials) : 0) + credit;
        if (rv + 1e-6 < need) {
          // one finding per ceiling/roof combination, listing every affected room
          const key = `${r.ceilingId ?? 'none'}|${roof.assemblyId}`;
          const existing = byCombo.get(key);
          if (existing) existing.elementIds.push(r.id);
          else byCombo.set(key, F('error', `Roof + ceiling R-value is about ${fmtNumber(rv, 2)} (${ceil ? ceil.name : 'no ceiling'} under ${roofAsm?.name ?? 'roof'}); climatic zone ${zone} needs ${need}. Add or thicken ceiling insulation.`, [r.id]));
        }
      }
      return [...byCombo.values()];
    },
  },
];

const ELECTRICAL_LIKE = ['socket', 'socket-double', 'light', 'switch', 'db', 'isolator', 'stove', 'data', 'extractor'];

export function runCompliance(p: Project): ComplianceReport {
  const c = buildCtx(p);
  const results: RuleResult[] = RULES.map((rule) => {
    let res: Finding[] | 'na';
    try {
      res = rule.check(c);
    } catch (err) {
      res = [F('warning', `This check could not run: ${(err as Error).message}`)];
    }
    if (res === 'na') return { rule, status: 'na', findings: [] };
    const waived = p.compliance.waived[rule.id];
    if (waived && res.length) return { rule, status: 'waived', findings: res, waivedReason: waived };
    const status: RuleStatus = res.some((f) => f.severity === 'error')
      ? 'fail'
      : res.some((f) => f.severity === 'warning')
        ? 'warn'
        : res.length
          ? 'info'
          : 'pass';
    return { rule, status, findings: res };
  });
  return {
    results,
    errors: results.filter((r) => r.status === 'fail').length,
    warnings: results.filter((r) => r.status === 'warn').length,
    passed: results.filter((r) => r.status === 'pass' || r.status === 'info').length,
    applicable: results.filter((r) => r.status !== 'na').length,
    generatedAt: new Date().toISOString(),
  };
}
