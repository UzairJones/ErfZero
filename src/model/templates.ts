// Starter projects: a 3-bedroom house, a community hall and a classroom block.
import type { FixtureKind, Id, Opening, Project, RoomUsage, Vec2, Wall } from './types';
import {
  createBlankProject, newColumn, newFixture, newOpening, newPipe, newRoof, newRoom, newSlab, newWall,
} from './project';
import { buildingOutlines, detectRoomAt } from '../geometry/graph';
import { centroid } from '../geometry/geom';

export type TemplateId = 'blank' | 'house' | 'hall' | 'school';

export const TEMPLATES: { id: TemplateId; name: string; description: string }[] = [
  { id: 'blank', name: 'Blank project', description: 'An empty ground floor with South African defaults (ZAR, metric, SANS 10400).' },
  { id: 'house', name: '3-bedroom house', description: 'A 131 m² single-storey house on a 600 m² erf with drainage, electrical points and a hipped tiled roof.' },
  { id: 'hall', name: 'Community hall', description: 'A 24 × 14 m public assembly hall (occupancy A1) with toilets and a sheeted roof.' },
  { id: 'school', name: 'Classroom block', description: 'Three classrooms and a store with a covered veranda (occupancy A3).' },
];

interface Builder {
  p: Project;
  level: Id;
  wall: (a: Vec2, b: Vec2, o?: Partial<Wall>) => Wall;
  open: (w: Wall, type: 'door' | 'window', offset: number, o?: Partial<Opening>) => Opening;
  room: (seed: Vec2, name: string, usage: RoomUsage) => void;
  fx: (kind: FixtureKind, x: number, y: number, o?: Parameters<typeof newFixture>[3]) => void;
}

function builder(p: Project): Builder {
  const level = p.levels[0].id;
  const walls = () => Object.values(p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === level);
  return {
    p,
    level,
    wall: (a, b, o = {}) => {
      const w = newWall(level, a, b, o);
      p.elements[w.id] = w;
      return w;
    },
    open: (w, type, offset, o = {}) => {
      const op = newOpening(type, w.id, level, offset, o);
      p.elements[op.id] = op;
      return op;
    },
    room: (seed, name, usage) => {
      const pts = detectRoomAt(walls(), seed);
      if (!pts) return;
      const r = newRoom(level, pts, {
        name,
        usage,
        ceilingId: usage === 'patio' ? null : 'ca-gypsum-insulated',
        ceilingHeight: usage === 'patio' ? 2700 : 2600,
      });
      p.elements[r.id] = r;
    },
    fx: (kind, x, y, o = {}) => {
      const f = newFixture(level, kind, { x, y }, o);
      p.elements[f.id] = f;
    },
  };
}

function lightsInRooms(b: Builder, circuitFor: (i: number) => string) {
  const rooms = Object.values(b.p.elements).filter((e) => e.type === 'room');
  rooms.forEach((r, i) => {
    if (r.type !== 'room') return;
    const c = centroid(r.points);
    b.fx('light', c.x, c.y, { circuit: circuitFor(i) });
  });
}

function slabFromOutline(b: Builder, assemblyId: string) {
  const walls = Object.values(b.p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === b.level);
  for (const pts of buildingOutlines(walls)) {
    const s = newSlab(b.level, pts, { assemblyId, name: 'Ground floor slab' });
    b.p.elements[s.id] = s;
  }
}

function rect(x0: number, y0: number, x1: number, y1: number): Vec2[] {
  return [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
}

// ---------------------------------------------------------------------------

function house(): Project {
  const p = createBlankProject('Sample 3-bedroom house');
  Object.assign(p.meta, {
    description: 'Single-storey three-bedroom house with open-plan living and kitchen.',
    buildingType: 'Dwelling house', occupancyClass: 'H4', workType: 'new', erfNumber: '1234',
    township: 'Example Township', streetAddress: '12 Example Street', municipality: 'Example Local Municipality',
    province: 'Western Cape', zoning: 'Single Residential', ownerName: 'A. Homeowner', designerName: 'Your Name',
  });
  p.site.boundary = rect(0, 0, 20000, 30000);
  p.site.edgeKinds = ['street', 'side', 'rear', 'side'];
  const b = builder(p);
  const ext = { external: true } as const;
  const int = { external: false } as const;
  const N = b.wall({ x: 3000, y: 6000 }, { x: 17000, y: 6000 }, { ...ext, name: 'North wall' });
  const E = b.wall({ x: 17000, y: 6000 }, { x: 17000, y: 15000 }, { ...ext, name: 'East wall' });
  const S = b.wall({ x: 17000, y: 15000 }, { x: 3000, y: 15000 }, { ...ext, name: 'South wall' });
  const W = b.wall({ x: 3000, y: 15000 }, { x: 3000, y: 6000 }, { ...ext, name: 'West wall' });
  const i1 = b.wall({ x: 3000, y: 10500 }, { x: 9000, y: 10500 }, int);
  const i2 = b.wall({ x: 9000, y: 10500 }, { x: 17000, y: 10500 }, int);
  const i3 = b.wall({ x: 3000, y: 11700 }, { x: 17000, y: 11700 }, int);
  const i4 = b.wall({ x: 9000, y: 6000 }, { x: 9000, y: 10500 }, int);
  b.wall({ x: 12500, y: 6000 }, { x: 12500, y: 10500 }, int);
  b.wall({ x: 6500, y: 11700 }, { x: 6500, y: 15000 }, int);
  b.wall({ x: 10000, y: 11700 }, { x: 10000, y: 15000 }, int);
  b.wall({ x: 12500, y: 11700 }, { x: 12500, y: 15000 }, int);
  b.wall({ x: 14500, y: 11700 }, { x: 14500, y: 15000 }, int);

  const extDoor = { materialId: 'door-ext', isExit: true };
  b.open(N, 'door', 1000, { ...extDoor, name: 'Front door' });
  b.open(N, 'window', 3700, { width: 2400, height: 1500, sill: 600, name: 'W1' });
  b.open(N, 'window', 7750, { width: 1800, height: 1200, sill: 1000, name: 'W2' });
  b.open(N, 'window', 11750, { width: 1800, height: 1200, sill: 900, name: 'W3' });
  b.open(E, 'window', 2250, { width: 1200, height: 1200, sill: 900, name: 'W4' });
  b.open(E, 'door', 7350, { ...extDoor, name: 'Back door' });
  b.open(S, 'window', 1250, { width: 900, height: 900, sill: 1200, name: 'W5' });
  b.open(S, 'window', 3500, { width: 900, height: 900, sill: 1200, name: 'W6' });
  b.open(S, 'window', 5750, { width: 900, height: 900, sill: 1200, name: 'W7' });
  b.open(S, 'window', 8750, { width: 1500, height: 1200, sill: 900, name: 'W8' });
  b.open(S, 'window', 12250, { width: 1500, height: 1200, sill: 900, name: 'W9' });
  b.open(W, 'window', 6750, { width: 1800, height: 1500, sill: 600, name: 'W10' });
  b.open(i1, 'door', 3000, { width: 2400, doorKind: 'opening', materialId: null, name: 'Opening' });
  b.open(i4, 'door', 2250, { width: 1500, doorKind: 'opening', materialId: null, name: 'Opening' });
  b.open(i2, 'door', 1750, { width: 1200, doorKind: 'opening', materialId: null, name: 'Opening' });
  b.open(i2, 'door', 4300, { name: 'D1' });
  b.open(i3, 'door', 2500, { name: 'D2', hingeRight: true });
  b.open(i3, 'door', 5000, { name: 'D3' });
  b.open(i3, 'door', 8000, { name: 'D4' });
  b.open(i3, 'door', 10300, { name: 'D5', width: 800 });
  b.open(i3, 'door', 12500, { name: 'D6' });

  b.room({ x: 6000, y: 8000 }, 'Living', 'living');
  b.room({ x: 10750, y: 8250 }, 'Kitchen', 'kitchen');
  b.room({ x: 14750, y: 8250 }, 'Main bedroom', 'bedroom');
  b.room({ x: 10000, y: 11100 }, 'Passage', 'passage');
  b.room({ x: 4750, y: 13350 }, 'Bedroom 2', 'bedroom');
  b.room({ x: 8250, y: 13350 }, 'Bedroom 3', 'bedroom');
  b.room({ x: 11250, y: 13350 }, 'Bathroom', 'bathroom');
  b.room({ x: 13500, y: 13350 }, 'Shower room', 'bathroom');
  b.room({ x: 15750, y: 13350 }, 'Laundry', 'laundry');
  for (const e of Object.values(p.elements)) if (e.type === 'room') e.floorFinish = 'Porcelain tiles';

  slabFromOutline(b, 'fa-bed-tiled');
  const roof = newRoof(b.level, { x: 10000, y: 10500 }, 14000, 9000, { shape: 'hip', pitch: 30, name: 'Main roof' });
  p.elements[roof.id] = roof;

  // plumbing
  b.fx('bath', 11250, 14450, { rotation: 0 });
  b.fx('wc', 10400, 12350);
  b.fx('basin', 12100, 12250);
  b.fx('shower', 13950, 14350);
  b.fx('wc', 12950, 14450);
  b.fx('basin', 14100, 12250);
  b.fx('sink', 10750, 6450);
  b.fx('washing-machine', 15400, 14500);
  b.fx('geyser', 16500, 12300, { geyserType: 'heat-pump', name: 'Heat pump geyser' });
  b.fx('gully', 15400, 15700);
  b.fx('gully', 10750, 5300);
  b.fx('stopcock', 2000, 800);
  b.fx('rodding-eye', 17800, 16000);
  b.fx('rodding-eye', 10400, 16000);
  b.fx('rodding-eye', 17800, 5300);
  b.fx('inspection-eye', 17800, 29000);
  b.fx('sewer-connection', 17800, 29600);
  const soil = (pts: [number, number][]) => {
    const pp = newPipe(b.level, pts.map(([x, y]) => ({ x, y })), 'soil');
    p.elements[pp.id] = pp;
  };
  soil([[10400, 12350], [10400, 16000], [17800, 16000], [17800, 29600]]);
  soil([[12950, 14450], [12950, 16000]]);
  soil([[10750, 5300], [17800, 5300], [17800, 16000]]);
  const waste = newPipe(b.level, [{ x: 15400, y: 14500 }, { x: 15400, y: 15700 }, { x: 15400, y: 16000 }], 'waste');
  p.elements[waste.id] = waste;
  const sinkWaste = newPipe(b.level, [{ x: 10750, y: 6450 }, { x: 10750, y: 5300 }], 'waste');
  p.elements[sinkWaste.id] = sinkWaste;
  const vent = newPipe(b.level, [{ x: 10400, y: 15300 }, { x: 10400, y: 15600 }], 'vent');
  p.elements[vent.id] = vent;
  const water = newPipe(b.level, [{ x: 2000, y: 800 }, { x: 2000, y: 5600 }, { x: 16500, y: 5600 }, { x: 16500, y: 12300 }], 'cold');
  p.elements[water.id] = water;

  // electrical
  b.fx('db', 3400, 11100, { name: 'DB' });
  b.fx('isolator', 16500, 11950, { name: 'Geyser isolator' });
  b.fx('stove', 12050, 6450);
  b.fx('isolator', 12250, 6900, { name: 'Stove isolator' });
  b.fx('smoke-detector', 10000, 11100);
  const sockets: [number, number, string][] = [
    [3300, 7200, 'P1'], [8700, 9800, 'P1'], [5000, 10250, 'P1'], [9400, 6450, 'P2'], [12200, 9000, 'P2'],
    [12900, 6600, 'P3'], [16700, 9500, 'P3'], [3300, 12600, 'P3'], [6200, 14600, 'P3'], [6800, 12600, 'P4'],
    [9700, 14600, 'P4'], [15000, 12100, 'P4'],
  ];
  sockets.forEach(([x, y, c]) => b.fx('socket-double', x, y, { circuit: c }));
  lightsInRooms(b, (i) => (i < 5 ? 'L1' : 'L2'));
  return p;
}

function hall(): Project {
  const p = createBlankProject('Community hall');
  Object.assign(p.meta, {
    description: 'Single-volume community hall with stage end, toilets and kitchenette.',
    buildingType: 'Community hall', occupancyClass: 'A1', workType: 'new', erfNumber: '5678',
    township: 'Example Township', streetAddress: '1 Civic Road', municipality: 'Example Local Municipality',
    province: 'Gauteng', zoning: 'Community', ownerName: 'Example Community Trust', designerName: 'Your Name',
  });
  p.settings.climaticZone = 1;
  p.site.boundary = rect(0, 0, 40000, 50000);
  p.site.edgeKinds = ['street', 'side', 'rear', 'side'];
  Object.assign(p.site.zoning, { maxCoveragePct: 60, maxFar: 1.5, maxHeight: 12000, maxStoreys: 3, streetSetback: 5000, sideSetback: 3000, rearSetback: 3000 });
  const b = builder(p);
  const H = 4500;
  const ext = { external: true, height: H, assemblyId: 'wa-230-face', foundationId: 'fd-strip-600' } as const;
  const int = { external: false, height: 2700, assemblyId: 'wa-110-internal' } as const;
  const x0 = 8000, x1 = 32000, y0 = 10000, y1 = 24000;
  const N = b.wall({ x: x0, y: y0 }, { x: x1, y: y0 }, { ...ext, name: 'North wall' });
  const E = b.wall({ x: x1, y: y0 }, { x: x1, y: y1 }, { ...ext, name: 'East wall' });
  const S = b.wall({ x: x1, y: y1 }, { x: x0, y: y1 }, { ...ext, name: 'South wall' });
  const W = b.wall({ x: x0, y: y1 }, { x: x0, y: y0 }, { ...ext, name: 'West wall' });
  // toilet block at the east end
  const tx = 27000;
  const t1 = b.wall({ x: tx, y: y0 }, { x: tx, y: y1 }, {
    external: false, height: H, thickness: 230, assemblyId: 'wa-230-plastered', loadBearing: true,
    foundationId: 'fd-strip-600', name: 'Toilet block wall',
  });
  const t2 = b.wall({ x: tx, y: 14500 }, { x: x1, y: 14500 }, int);
  const t3 = b.wall({ x: tx, y: 19500 }, { x: x1, y: 19500 }, int);
  const dbl = { width: 1800, doorKind: 'double' as const, materialId: 'door-double', isExit: true };
  b.open(N, 'door', 6000, { ...dbl, name: 'Main entrance' });
  b.open(S, 'door', 14000, { ...dbl, name: 'Exit 1' });
  b.open(W, 'door', 7000, { ...dbl, name: 'Exit 2' });
  const high = { width: 2400, height: 1500, sill: 2000, materialId: 'window-alu' };
  for (const off of [2500, 9500, 12500, 15500]) b.open(N, 'window', off, high);
  for (const off of [6500, 9500, 17500, 20500]) b.open(S, 'window', off, high);
  for (const off of [3000, 11000]) b.open(W, 'window', off, high);
  b.open(N, 'window', 21500, { width: 1200, height: 900, sill: 1800 });
  b.open(E, 'window', 7000, { width: 1200, height: 900, sill: 1800 });
  b.open(S, 'window', 2500, { width: 1200, height: 900, sill: 1800 });
  b.open(t1, 'door', 2250, { name: 'Ladies' });
  b.open(t1, 'door', 7000, { name: 'Accessible WC', width: 1000 });
  b.open(t1, 'door', 11750, { name: 'Gents' });
  void t2; void t3;
  b.room({ x: 17000, y: 17000 }, 'Hall', 'hall');
  b.room({ x: 29500, y: 12000 }, 'Ladies', 'toilet');
  b.room({ x: 29500, y: 17000 }, 'Accessible WC', 'toilet');
  b.room({ x: 29500, y: 22000 }, 'Gents', 'toilet');
  for (const e of Object.values(p.elements)) {
    if (e.type === 'room') {
      e.ceilingHeight = e.usage === 'hall' ? 4400 : 2600;
      if (e.usage === 'toilet') e.mechanicalVentilation = true;
    }
  }
  slabFromOutline(b, 'fa-bed-floated');
  const roof = newRoof(b.level, { x: 20000, y: 17000 }, 24000, 14000, {
    shape: 'gable', pitch: 10, plateHeight: H, assemblyId: 'ra-ibr', name: 'Hall roof',
  });
  p.elements[roof.id] = roof;
  b.fx('wc', 28000, 11000); b.fx('wc', 30500, 11000); b.fx('basin', 31400, 13600);
  b.fx('wc', 30800, 16200, { accessible: true }); b.fx('basin', 31400, 18500);
  b.fx('wc', 28000, 23200); b.fx('urinal', 30500, 23400); b.fx('basin', 31400, 20300);
  b.fx('extractor', 29500, 12000); b.fx('extractor', 29500, 17000); b.fx('extractor', 29500, 22000);
  b.fx('gully', 33000, 21000); b.fx('stopcock', 2000, 800); b.fx('sewer-connection', 34000, 49000);
  for (const [x, y] of [[34000, 25000], [28000, 9000], [34000, 9000], [30500, 25000], [33000, 16200], [33000, 21000]]) {
    b.fx('rodding-eye', x, y);
  }
  b.fx('inspection-eye', 34000, 48400);
  const soil = newPipe(b.level, [{ x: 28000, y: 11000 }, { x: 28000, y: 9000 }, { x: 34000, y: 9000 }, { x: 34000, y: 25000 }, { x: 34000, y: 49000 }], 'soil');
  p.elements[soil.id] = soil;
  const soil2 = newPipe(b.level, [{ x: 30500, y: 23400 }, { x: 30500, y: 25000 }, { x: 34000, y: 25000 }], 'soil');
  p.elements[soil2.id] = soil2;
  const soil3 = newPipe(b.level, [{ x: 30800, y: 16200 }, { x: 33000, y: 16200 }, { x: 33000, y: 21000 }, { x: 34000, y: 21000 }], 'soil');
  p.elements[soil3.id] = soil3;
  const vent = newPipe(b.level, [{ x: 28000, y: 9300 }, { x: 28000, y: 9600 }], 'vent');
  p.elements[vent.id] = vent;
  b.fx('db', 8400, 12000, { name: 'DB' });
  b.fx('extinguisher', 9000, 10400); b.fx('extinguisher', 26500, 23600);
  b.fx('hose-reel', 8500, 23500);
  for (let x = 11000; x <= 25000; x += 4000) for (const y of [13500, 20500]) b.fx('light', x, y, { circuit: x < 18000 ? 'L1' : 'L2' });
  for (const [x, y] of [[29500, 12000], [29500, 17000], [29500, 22000]]) b.fx('light', x, y, { circuit: 'L3' });
  for (const [x, y] of [[8400, 15000], [8400, 20000], [12000, 23800], [20000, 23800], [20000, 10200], [26700, 17000]]) b.fx('socket-double', x, y, { circuit: 'P1' });
  return p;
}

function school(): Project {
  const p = createBlankProject('Classroom block');
  Object.assign(p.meta, {
    description: 'Block of three classrooms and a store with a covered veranda on the north side.',
    buildingType: 'School classroom block', occupancyClass: 'A3', workType: 'new', erfNumber: '910',
    township: 'Example Township', streetAddress: '5 School Lane', municipality: 'Example Local Municipality',
    province: 'KwaZulu-Natal', zoning: 'Education', ownerName: 'Example School Governing Body', designerName: 'Your Name',
  });
  p.settings.climaticZone = 5;
  p.site.boundary = rect(0, 0, 45000, 30000);
  p.site.edgeKinds = ['street', 'side', 'rear', 'side'];
  Object.assign(p.site.zoning, { maxCoveragePct: 50, maxFar: 1, maxHeight: 10000, maxStoreys: 2, streetSetback: 5000, sideSetback: 3000, rearSetback: 3000 });
  const b = builder(p);
  const H = 3000;
  const ext = { external: true, height: H } as const;
  const int = { external: false, height: H, loadBearing: true, foundationId: 'fd-strip-600', thickness: 230, assemblyId: 'wa-230-plastered' } as const;
  const x0 = 6000, y0 = 10000, y1 = 17000;
  const xs = [x0, 14000, 22000, 30000, 33000];
  const N = b.wall({ x: x0, y: y0 }, { x: xs[4], y: y0 }, { ...ext, name: 'North wall' });
  const E = b.wall({ x: xs[4], y: y0 }, { x: xs[4], y: y1 }, { ...ext, name: 'East wall' });
  const S = b.wall({ x: xs[4], y: y1 }, { x: x0, y: y1 }, { ...ext, name: 'South wall' });
  const W = b.wall({ x: x0, y: y1 }, { x: x0, y: y0 }, { ...ext, name: 'West wall' });
  for (const x of xs.slice(1, 4)) b.wall({ x, y: y0 }, { x, y: y1 }, int);
  void W; void E;
  xs.slice(0, 3).forEach((x, i) => {
    const off = x - x0;
    b.open(N, 'door', off + 1200, { width: 900, materialId: 'door-ext', isExit: true, name: `Classroom ${i + 1} door` });
    b.open(N, 'window', off + 3600, { width: 1800, height: 1200, sill: 900 });
    b.open(N, 'window', off + 6300, { width: 1800, height: 1200, sill: 900 });
    const so = xs[4] - x - 8000;
    for (const k of [1600, 4000, 6400]) b.open(S, 'window', so + k, { width: 2000, height: 1500, sill: 900 });
  });
  b.open(N, 'door', 25500, { width: 900, materialId: 'door-ext', isExit: true, name: 'Store door' });
  ['Classroom 1', 'Classroom 2', 'Classroom 3'].forEach((n, i) => b.room({ x: xs[i] + 4000, y: 13500 }, n, 'classroom'));
  b.room({ x: 31500, y: 13500 }, 'Store', 'store');
  const ver = newRoom(b.level, rect(x0 - 115, 7600, xs[4] + 115, y0 - 115), { name: 'Veranda', usage: 'patio', ceilingId: null, ceilingHeight: 2700 });
  p.elements[ver.id] = ver;
  slabFromOutline(b, 'fa-bed-screed');
  const vslab = newSlab(b.level, rect(x0 - 115, 7500, xs[4] + 115, y0 - 115), { assemblyId: 'fa-bed-floated', name: 'Veranda slab' });
  p.elements[vslab.id] = vslab;
  for (let x = x0; x <= xs[4]; x += 3000) {
    const col = newColumn(b.level, { x, y: 7700 }, { height: 2700 });
    p.elements[col.id] = col;
  }
  const roof = newRoof(b.level, { x: (x0 + xs[4]) / 2, y: (7600 + y1) / 2 }, xs[4] - x0, y1 - 7600, {
    shape: 'mono', pitch: 7, plateHeight: H, assemblyId: 'ra-ibr', overhang: 600, rotation: 180, name: 'Main roof',
  });
  p.elements[roof.id] = roof;
  b.fx('db', 31000, 10500, { name: 'DB' });
  b.fx('extinguisher', 13700, 10400); b.fx('extinguisher', 29700, 10400);
  lightsInRooms(b, (i) => `L${1 + Math.floor(i / 2)}`);
  xs.slice(0, 3).forEach((x, i) => {
    b.fx('socket-double', x + 400, 12000, { circuit: `P${i + 1}` });
    b.fx('socket-double', x + 7600, 15500, { circuit: `P${i + 1}` });
    b.fx('light', x + 2000, 13500, { circuit: `L${i + 1}` });
    b.fx('light', x + 6000, 13500, { circuit: `L${i + 1}` });
  });
  return p;
}

export function createFromTemplate(id: TemplateId): Project {
  switch (id) {
    case 'house': return house();
    case 'hall': return hall();
    case 'school': return school();
    default: return createBlankProject();
  }
}
