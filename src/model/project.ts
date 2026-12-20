// Project creation, element factories and file normalisation.
import type {
  Column, Dimension, Fixture, FixtureKind, Id, Label, Level, Opening, Pipe, PipeKind, Project, Roof, Room, RoomUsage,
  Slab, Stair, Vec2, Wall,
} from './types';
import { DEFAULT_ASSEMBLIES, DEFAULT_MATERIALS, DEFAULT_MIXES, toRecord } from '../materials/defaults';
import { DEFAULT_ZAR_PER_UNIT } from './currency';

export const FILE_VERSION = 1;

let counter = 0;
export function uid(prefix = 'e'): Id {
  counter = (counter + 1) % 1e6;
  const rnd =
    typeof crypto !== 'undefined' && 'randomUUID' in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}${counter.toString(36)}`;
}

export function nowIso(): string {
  return new Date().toISOString();
}

export function newLevel(name: string, elevation: number, height = 3000): Level {
  return { id: uid('lvl'), name, elevation, height };
}

export function createBlankProject(name = 'Untitled project'): Project {
  const ground = newLevel('Ground floor', 0, 3000);
  return {
    format: 'erfzero',
    version: FILE_VERSION,
    meta: {
      name,
      description: '',
      buildingType: 'Dwelling house',
      occupancyClass: 'H4',
      workType: 'new',
      erfNumber: '',
      township: '',
      streetAddress: '',
      municipality: '',
      province: '',
      titleDeed: '',
      sgDiagram: '',
      zoning: '',
      ownerName: '',
      designerName: '',
      designerCompany: '',
      sacapRegNo: '',
      sacapCategory: '',
      engineerName: '',
      drawingPrefix: 'A',
      revision: 'A',
      createdAt: nowIso(),
      modifiedAt: nowIso(),
    },
    settings: {
      units: 'metric',
      currency: 'ZAR',
      zarPerUnit: { ...DEFAULT_ZAR_PER_UNIT },
      ratesUpdated: '',
      ratesSource: 'Indicative defaults - update before costing in another currency',
      vatRate: 0.15,
      pricesIncludeVat: true,
      contingencyPct: 10,
      climaticZone: 4,
    },
    site: {
      boundary: [],
      edgeKinds: [],
      northAngle: 0,
      floorAboveGround: 150,
      zoning: {
        maxCoveragePct: 50,
        maxFar: 1,
        maxHeight: 8000,
        maxStoreys: 2,
        streetSetback: 4500,
        sideSetback: 1500,
        rearSetback: 3000,
      },
    },
    levels: [ground],
    elements: {},
    materials: toRecord(DEFAULT_MATERIALS),
    mixes: toRecord(DEFAULT_MIXES),
    assemblies: toRecord(DEFAULT_ASSEMBLIES),
    extras: [],
    compliance: { params: {}, waived: {} },
  };
}

// ---------------------------------------------------------------------------
// Element factories
// ---------------------------------------------------------------------------

export function newWall(levelId: Id, a: Vec2, b: Vec2, o: Partial<Wall> = {}): Wall {
  const external = o.external ?? true;
  return {
    id: uid('w'),
    type: 'wall',
    levelId,
    name: '',
    a: { ...a },
    b: { ...b },
    thickness: external ? 230 : 110,
    height: 2700,
    baseOffset: 0,
    assemblyId: external ? 'wa-230-plastered' : 'wa-110-internal',
    foundationId: external ? 'fd-strip-600' : 'fd-strip-400',
    external,
    loadBearing: external,
    ...o,
  };
}

export function newOpening(type: 'door' | 'window', wallId: Id, levelId: Id, offset: number, o: Partial<Opening> = {}): Opening {
  const isDoor = type === 'door';
  return {
    id: uid(isDoor ? 'd' : 'win'),
    type,
    levelId,
    name: '',
    wallId,
    offset,
    width: isDoor ? 900 : 1200,
    height: isDoor ? 2100 : 1200,
    sill: isDoor ? 0 : 900,
    doorKind: 'hinged',
    windowKind: 'casement',
    hingeRight: false,
    flip: false,
    glazing: isDoor ? 'none' : 'standard',
    openableFraction: isDoor ? 0 : 0.5,
    glazedFraction: isDoor ? 0 : 0.85,
    materialId: isDoor ? 'door-int' : 'window-steel',
    isExit: false,
    ...o,
  };
}

export function newRoom(levelId: Id, points: Vec2[], o: Partial<Room> = {}): Room {
  return {
    id: uid('r'),
    type: 'room',
    levelId,
    name: 'Room',
    points: points.map((p) => ({ ...p })),
    usage: 'living',
    ceilingHeight: 2600,
    ceilingId: 'ca-gypsum-insulated',
    mechanicalVentilation: false,
    floorFinish: '',
    ...o,
  };
}

export function newSlab(levelId: Id, points: Vec2[], o: Partial<Slab> = {}): Slab {
  return {
    id: uid('s'),
    type: 'slab',
    levelId,
    name: 'Floor slab',
    points: points.map((p) => ({ ...p })),
    assemblyId: 'fa-bed-tiled',
    topOffset: 0,
    groundBearing: true,
    ...o,
  };
}

export function newRoof(levelId: Id, center: Vec2, length: number, span: number, o: Partial<Roof> = {}): Roof {
  return {
    id: uid('rf'),
    type: 'roof',
    levelId,
    name: 'Roof',
    center: { ...center },
    length,
    span,
    rotation: 0,
    shape: 'hip',
    pitch: 30,
    overhang: 600,
    plateHeight: 2700,
    assemblyId: 'ra-concrete-tile',
    ...o,
  };
}

export function newColumn(levelId: Id, at: Vec2, o: Partial<Column> = {}): Column {
  return {
    id: uid('col'), type: 'column', levelId, name: 'Column', at: { ...at }, width: 230, depth: 230, height: 2700,
    rotation: 0, material: 'concrete', ...o,
  };
}

export function newStair(levelId: Id, at: Vec2, o: Partial<Stair> = {}): Stair {
  return {
    id: uid('st'), type: 'stair', levelId, name: 'Stair', at: { ...at }, rotation: 0, width: 900, run: 4250, rise: 3000,
    risers: 18, ...o,
  };
}

const FIXTURE_HEIGHTS: Partial<Record<FixtureKind, number>> = {
  socket: 300, 'socket-double': 300, switch: 1200, light: 2600, db: 1600, isolator: 1500, stove: 600, data: 300,
  'smoke-detector': 2600, extractor: 2300, geyser: 2700, extinguisher: 1200, 'hose-reel': 1500,
};

export function newFixture(levelId: Id, kind: FixtureKind, at: Vec2, o: Partial<Fixture> = {}): Fixture {
  return {
    id: uid('fx'),
    type: 'fixture',
    levelId,
    name: '',
    kind,
    at: { ...at },
    rotation: 0,
    mountHeight: FIXTURE_HEIGHTS[kind] ?? 0,
    circuit: '',
    geyserType: 'heat-pump',
    dripTray: true,
    vacuumBreakers: true,
    pressureValve: true,
    earthLeakage: true,
    accessible: false,
    materialId: null,
    ...o,
  };
}

export const PIPE_DEFAULTS: Record<PipeKind, { diameter: number; gradient: number }> = {
  soil: { diameter: 110, gradient: 60 },
  waste: { diameter: 50, gradient: 40 },
  vent: { diameter: 110, gradient: 0 },
  storm: { diameter: 110, gradient: 100 },
  cold: { diameter: 22, gradient: 0 },
  hot: { diameter: 22, gradient: 0 },
};

export function newPipe(levelId: Id, points: Vec2[], kind: PipeKind = 'soil', o: Partial<Pipe> = {}): Pipe {
  return {
    id: uid('p'), type: 'pipe', levelId, name: '', points: points.map((p) => ({ ...p })), kind,
    diameter: PIPE_DEFAULTS[kind].diameter, gradient: PIPE_DEFAULTS[kind].gradient, materialId: null, ...o,
  };
}

export function newDimension(levelId: Id, a: Vec2, b: Vec2, offset = 600): Dimension {
  return { id: uid('dim'), type: 'dimension', levelId, name: '', a: { ...a }, b: { ...b }, offset };
}

export function newLabel(levelId: Id, at: Vec2, text: string): Label {
  return { id: uid('lbl'), type: 'label', levelId, name: '', at: { ...at }, text, size: 3.5 };
}

export const ROOM_USAGES: { value: RoomUsage; label: string }[] = [
  { value: 'living', label: 'Living room' },
  { value: 'dining', label: 'Dining room' },
  { value: 'kitchen', label: 'Kitchen' },
  { value: 'bedroom', label: 'Bedroom' },
  { value: 'study', label: 'Study' },
  { value: 'bathroom', label: 'Bathroom' },
  { value: 'toilet', label: 'Toilet / WC' },
  { value: 'laundry', label: 'Laundry' },
  { value: 'scullery', label: 'Scullery' },
  { value: 'passage', label: 'Passage' },
  { value: 'entrance', label: 'Entrance hall' },
  { value: 'garage', label: 'Garage' },
  { value: 'store', label: 'Store' },
  { value: 'office', label: 'Office' },
  { value: 'classroom', label: 'Classroom' },
  { value: 'hall', label: 'Hall / assembly' },
  { value: 'retail', label: 'Shop / retail' },
  { value: 'restaurant', label: 'Restaurant' },
  { value: 'plant', label: 'Plant room' },
  { value: 'stair', label: 'Stairwell' },
  { value: 'patio', label: 'Patio / veranda' },
  { value: 'other', label: 'Other' },
];

// ---------------------------------------------------------------------------
// Loading files
// ---------------------------------------------------------------------------

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Validate and upgrade a parsed project file. Unknown or missing fields get defaults; built-in
 * library items missing from older files are added so assemblies keep working.
 */
export function normalizeProject(raw: unknown): Project {
  if (!isObj(raw) || raw.format !== 'erfzero') throw new Error('This is not an ErfZero project file.');
  if (typeof raw.version === 'number' && raw.version > FILE_VERSION) {
    throw new Error(`This file was saved by a newer version of ErfZero (format ${raw.version}).`);
  }
  const base = createBlankProject();
  const p = raw as unknown as Partial<Project>;
  const levels = Array.isArray(p.levels) && p.levels.length ? p.levels : base.levels;
  const out: Project = {
    ...base,
    meta: { ...base.meta, ...(isObj(p.meta) ? p.meta : {}) },
    settings: {
      ...base.settings,
      ...(isObj(p.settings) ? p.settings : {}),
      zarPerUnit: { ...base.settings.zarPerUnit, ...(isObj(p.settings?.zarPerUnit) ? p.settings!.zarPerUnit : {}) },
    },
    site: {
      ...base.site,
      ...(isObj(p.site) ? p.site : {}),
      zoning: { ...base.site.zoning, ...(isObj(p.site?.zoning) ? p.site!.zoning : {}) },
    },
    levels: levels.map((l) => ({ ...l })),
    elements: {},
    materials: { ...base.materials, ...(isObj(p.materials) ? p.materials : {}) },
    mixes: { ...base.mixes, ...(isObj(p.mixes) ? p.mixes : {}) },
    assemblies: { ...base.assemblies, ...(isObj(p.assemblies) ? p.assemblies : {}) },
    extras: Array.isArray(p.extras) ? p.extras : [],
    compliance: {
      params: isObj(p.compliance?.params) ? (p.compliance!.params as Record<string, number>) : {},
      waived: isObj(p.compliance?.waived) ? (p.compliance!.waived as Record<string, string>) : {},
    },
    version: FILE_VERSION,
    format: 'erfzero',
  };
  const levelIds = new Set(out.levels.map((l) => l.id));
  const fallbackLevel = out.levels[0].id;
  if (isObj(p.elements)) {
    for (const [id, el] of Object.entries(p.elements)) {
      if (!isObj(el) || typeof el.type !== 'string') continue;
      const e = { ...el, id } as unknown as Project['elements'][string];
      if (!levelIds.has(e.levelId)) e.levelId = fallbackLevel;
      out.elements[id] = e;
    }
  }
  // drop openings whose wall no longer exists
  for (const e of Object.values(out.elements)) {
    if ((e.type === 'door' || e.type === 'window') && out.elements[e.wallId]?.type !== 'wall') delete out.elements[e.id];
  }
  if (!out.site.edgeKinds || out.site.edgeKinds.length !== out.site.boundary.length) {
    out.site.edgeKinds = out.site.boundary.map((_, i) => out.site.edgeKinds?.[i] ?? (i === 0 ? 'street' : 'side'));
  }
  return out;
}

export function serializeProject(p: Project): string {
  return JSON.stringify({ ...p, meta: { ...p.meta, modifiedAt: nowIso() } }, null, 1);
}
