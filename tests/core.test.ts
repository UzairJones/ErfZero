import { describe, expect, it } from 'vitest';
import { fmtFeetInches, fmtLength, parseLength, fmtNumber } from '../src/model/units';
import { convert, parseEcbXml, allCurrencyCodes, fmtMoney } from '../src/model/currency';
import { area, offsetPolygon, signedArea } from '../src/geometry/geom';
import { computeWallOutlines, wallPieces } from '../src/geometry/walls';
import { detectRoomAt, buildingOutlines } from '../src/geometry/graph';
import { roofMeasures } from '../src/geometry/roof';
import { masonryRates, calcAssembly, wallMeasures } from '../src/materials/calc';
import { bestPrice, cutToStandardLengths, purchase } from '../src/materials/pricing';
import { computeBoq, computeTakeoff } from '../src/materials/boq';
import { runCompliance } from '../src/compliance/rules';
import { footingUpgrade } from '../src/compliance/footings';
import { createBlankProject, newColumn, newLevel, newOpening, newRoof, newSlab, newWall, normalizeProject, serializeProject } from '../src/model/project';
import { createFromTemplate } from '../src/model/templates';
import { buildingHeight, coveragePct, grossFloorArea, plannedStoreys, storeyCount } from '../src/model/areas';
import type { Element, Project, Wall } from '../src/model/types';

describe('units', () => {
  it('formats and parses metric and imperial lengths', () => {
    expect(fmtLength(3200, 'metric')).toBe('3 200 mm');
    expect(fmtLength(3200, 'metric', { metres: true })).toBe('3.20 m');
    expect(fmtFeetInches(3200)).toBe(`10' 6"`);
    expect(parseLength('3.2m', 'metric')).toBeCloseTo(3200);
    expect(parseLength('3200', 'metric')).toBe(3200);
    expect(parseLength('320 cm', 'metric')).toBe(3200);
    expect(parseLength(`10'6"`, 'imperial')).toBeCloseTo(3200.4, 1);
    expect(parseLength('10ft 6in', 'metric')).toBeCloseTo(3200.4, 1);
    expect(parseLength('6 1/2"', 'metric')).toBeCloseTo(165.1, 1);
    expect(parseLength('10', 'imperial')).toBeCloseTo(3048);
    expect(parseLength('abc', 'metric')).toBeNull();
    expect(fmtNumber(1234567.891, 2)).toBe('1 234 567.89');
  });
});

describe('currency', () => {
  it('converts via ZAR and parses ECB rates', () => {
    const rates = { ZAR: 1, USD: 18, EUR: 20 };
    expect(convert(100, 'USD', 'ZAR', rates)).toBe(1800);
    expect(convert(1800, 'ZAR', 'USD', rates)).toBe(100);
    expect(convert(100, 'EUR', 'USD', rates)).toBeCloseTo(111.11, 2);
    expect(Number.isNaN(convert(1, 'XYZ', 'ZAR', rates))).toBe(true);
    const xml = `<Cube time='2026-12-18'><Cube currency='USD' rate='1.16'/><Cube currency='ZAR' rate='20.50'/></Cube>`;
    const r = parseEcbXml(xml)!;
    expect(r.date).toBe('2026-12-18');
    expect(r.zarPerUnit.EUR).toBeCloseTo(20.5);
    expect(r.zarPerUnit.USD).toBeCloseTo(20.5 / 1.16);
    expect(allCurrencyCodes()[0]).toBe('ZAR');
    expect(allCurrencyCodes().length).toBeGreaterThan(100);
    expect(fmtMoney(1234.5, 'ZAR')).toMatch(/R\s?1\s?234[.,]50/);
  });
});

describe('geometry', () => {
  it('mitres an L corner and keeps T junctions square', () => {
    const lvl = 'L';
    const w1 = newWall(lvl, { x: 0, y: 0 }, { x: 4000, y: 0 }, { thickness: 200 });
    const w2 = newWall(lvl, { x: 4000, y: 0 }, { x: 4000, y: 3000 }, { thickness: 200 });
    const o = computeWallOutlines([w1, w2]);
    const a = o.get(w1.id)!;
    // corner at (4000,0): outside corner (4100,-100), inside corner (3900,100)
    const ends = [a.b1, a.b2].map((p) => `${Math.round(p.x)},${Math.round(p.y)}`).sort();
    expect(ends).toEqual(['3900,100', '4100,-100']);
  });

  it('splits walls around openings', () => {
    const w = newWall('L', { x: 0, y: 0 }, { x: 5000, y: 0 }, { thickness: 230, height: 2700 });
    const win = newOpening('window', w.id, 'L', 2500, { width: 1200, height: 1200, sill: 900 });
    const o = computeWallOutlines([w]).get(w.id)!;
    const pieces = wallPieces(o, [win]);
    expect(pieces.filter((p) => p.kind === 'solid')).toHaveLength(2);
    expect(pieces.find((p) => p.kind === 'sill')!.z1).toBe(900);
    expect(pieces.find((p) => p.kind === 'head')!.z0).toBe(2100);
  });

  it('detects a room and the building outline from walls', () => {
    const pts = [{ x: 0, y: 0 }, { x: 5000, y: 0 }, { x: 5000, y: 4000 }, { x: 0, y: 4000 }];
    const walls: Wall[] = pts.map((p, i) => newWall('L', p, pts[(i + 1) % 4], { thickness: 200 }));
    const room = detectRoomAt(walls, { x: 2500, y: 2000 })!;
    expect(area(room) / 1e6).toBeCloseTo(4.8 * 3.8, 3);
    const outline = buildingOutlines(walls)[0];
    expect(area(outline) / 1e6).toBeCloseTo(5.2 * 4.2, 3);
    expect(detectRoomAt(walls, { x: 9000, y: 9000 })).toBeNull();
  });

  it('offsets polygons outward regardless of winding', () => {
    const sq = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    expect(area(offsetPolygon(sq, 1))).toBeCloseTo(144);
    expect(area(offsetPolygon([...sq].reverse(), 1))).toBeCloseTo(144);
    expect(signedArea(sq)).toBeGreaterThan(0);
  });

  it('keeps a room inside the house where a wall carries on in line at another thickness', () => {
    // An L-shaped house: the 230 mm outside wall at y = 2600 runs on as a 110 mm inside wall. The split
    // points are rounded, which used to leave the two a hair off parallel and put a corner 60 km away.
    const v = (x: number, y: number) => ({ x, y });
    for (const at of [2600, 3100, 4700]) {
      const pts = [v(0, 0), v(9500, 0), v(9500, at), v(5000, at), v(5000, 7300), v(0, 7300)];
      const walls = pts.map((a, i) => newWall('L', a, pts[(i + 1) % pts.length]));
      walls.push(newWall('L', v(0, at), v(5000, at), { external: false }));
      const room = detectRoomAt(walls, v(4000, at / 2))!;
      // 230 mm walls all round, but the first 5 m of the far wall is only 110 mm thick
      expect(area(room) / 1e6).toBeCloseTo((9.27 * (at - 230) + (5 - 0.115) * 60) / 1000, 2);
      expect(Math.max(...room.map((q) => q.x))).toBeCloseTo(9385, 0);
      expect(Math.min(...room.map((q) => q.x))).toBeCloseTo(115, 0);
    }
  });

  it('steps between two offsets on a straight run', () => {
    const sq = [{ x: 0, y: 0 }, { x: 5, y: 1e-6 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }];
    // the top edge moves out 1 for its first half and 3 for the second: 100 + 5 + 15
    expect(area(offsetPolygon(sq, [1, 3, 0, 0, 0]))).toBeCloseTo(120, 3);
  });

  it('measures roofs', () => {
    const r = newRoof('L', { x: 0, y: 0 }, 10000, 8000, { shape: 'gable', pitch: 30, overhang: 0 });
    const m = roofMeasures(r);
    expect(m.planArea).toBeCloseTo(80);
    expect(m.slopeArea).toBeCloseTo(80 / Math.cos(Math.PI / 6));
    expect(m.ridge).toBeCloseTo(10);
    const hip = roofMeasures({ ...r, shape: 'hip' });
    expect(hip.ridge).toBeCloseTo(2);
    expect(hip.eaves).toBeCloseTo(36);
  });
});

describe('materials', () => {
  it('derives bricks and mortar per m² from the unit size', () => {
    const r = masonryRates({ length: 222, width: 106, height: 73 }, 10);
    expect(r.perM2).toBeCloseTo(51.93, 1);
    expect(r.mortarPerM2).toBeCloseTo(0.0167, 3);
  });

  it('calculates a 230 mm plastered wall', () => {
    const p = createBlankProject();
    const w = newWall(p.levels[0].id, { x: 0, y: 0 }, { x: 10000, y: 0 }, { height: 2500 });
    const res = calcAssembly(p.assemblies['wa-230-plastered'], wallMeasures(w, []), { materials: p.materials, mixes: p.mixes });
    const bricks = res.lines.find((l) => l.materialId === 'brick-clay-stock')!;
    expect(bricks.qty).toBeCloseTo(25 * 51.93 * 2, 0); // 25 m² double skin
    const cement = res.lines.filter((l) => l.materialId === 'cement-32').reduce((s, l) => s + l.qty, 0);
    expect(cement).toBeGreaterThan(5);
    const brickforce = res.lines.find((l) => l.materialId === 'brickforce-150')!;
    expect(brickforce.qty).toBeCloseTo((10 * 7) / 20, 5); // 7 rows of 10 m on 20 m rolls
  });

  it('chooses the cheapest mix of single and bulk prices', () => {
    const r = bestPrice(1200, 2.95, 1, [{ label: 'Pallet (500)', qty: 500, price: 1350 }]);
    expect(r.cost).toBeCloseTo(2 * 1350 + 200 * 2.95);
    // 480 bricks: a pallet (1350) is cheaper than 480 singles (1416)
    expect(bestPrice(480, 2.95, 1, [{ label: 'Pallet', qty: 500, price: 1350 }]).cost).toBe(1350);
    // paint: 23 L in 5 L increments -> one 20 L tin + one 5 L
    const paint = bestPrice(23, 76, 5, [{ label: '20 L', qty: 20, price: 1250 }]);
    expect(paint.cost).toBeCloseTo(1250 + 380);
  });

  it('cuts members from standard lengths', () => {
    const cut = cutToStandardLengths([3.4, 3.4, 3.4, 1.1, 1.1], [3.0, 3.6, 4.2, 4.8, 5.4, 6.0, 6.6]);
    const total = [...cut.pieces.entries()].reduce((s, [l, n]) => s + l * n, 0);
    expect(total).toBeLessThanOrEqual(13.2 + 1e-9);
    const long = cutToStandardLengths([14.2], [3.0, 3.6, 4.2, 4.8, 5.4, 6.0, 6.6]);
    expect([...long.pieces.values()].reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('purchases sand in half-cubes with trucks', () => {
    const p = createBlankProject();
    const res = purchase(p.materials['sand-building'], [{ qty: 6.8, wastePct: 0 }]);
    expect(res.purchaseQty).toBeCloseTo(7);
  });
});

describe('floor area', () => {
  const v = (x: number, y: number) => ({ x, y });
  const ring = (p: Project, x: number, y: number, w: number, d: number) => {
    const pts = [v(x, y), v(x + w, y), v(x + w, y + d), v(x, y + d)];
    pts.forEach((a, i) => { const e = newWall(p.levels[0].id, a, pts[(i + 1) % 4]); p.elements[e.id] = e; });
  };
  it('counts walls standing free inside other walls once, and separate buildings each', () => {
    const p = createBlankProject('Areas');
    ring(p, 5000, 5000, 12000, 10000);
    expect(grossFloorArea(p)).toBeCloseTo(12.23 * 10.23, 6);
    const core = structuredClone(p);
    ring(core, 9000, 8000, 3000, 2500); // a service core that touches nothing
    expect(grossFloorArea(core)).toBeCloseTo(12.23 * 10.23, 6);
    const two = structuredClone(core);
    ring(two, 17230, 5000, 6000, 10000); // the house next door, wall against wall
    expect(grossFloorArea(two)).toBeCloseTo((12.23 + 6.23) * 10.23, 6);
  });

  it('counts slabs on top of each other once when there are no walls', () => {
    const p = createBlankProject('Slabs');
    const sq = (m: number) => [v(m, m), v(9000 - m, m), v(9000 - m, 9000 - m), v(m, 9000 - m)];
    for (const m of [0, 0, 500, 1000]) { const s = newSlab(p.levels[0].id, sq(m)); p.elements[s.id] = s; }
    expect(grossFloorArea(p)).toBeCloseTo(81, 6);
  });
});

describe('foundations', () => {
  const put = (p: Project, ...els: Element[]) => { for (const e of els) p.elements[e.id] = e; };
  /** An 8 × 6 m masonry box with the given number of storeys on 600 × 200 footings. */
  const block = (storeys: number, o: Partial<Wall> = {}): Project => {
    const p = createBlankProject();
    for (let i = 1; i < storeys; i++) p.levels.push(newLevel(`Level ${i}`, i * 3000));
    const pts = [{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 6000 }, { x: 0, y: 6000 }];
    p.levels.forEach((l, i) => put(p, ...pts.map((a, k) => newWall(l.id, a, pts[(k + 1) % 4], { ...(i ? { foundationId: null } : {}), ...o }))));
    return p;
  };
  const check = (p: Project, id: string) => runCompliance(p).results.find((r) => r.rule.id === id)!;
  const upgrade = (p: Project) => {
    const up = footingUpgrade(p)!;
    for (const id of up.wallIds) (p.elements[id] as Wall).foundationId = up.to!.id;
  };

  it('accepts 600 × 200 under one storey and asks for 700 × 250 under two', () => {
    expect(check(block(1), 'H-02').status).toBe('pass');
    const two = check(block(2), 'H-02');
    expect(two.status).toBe('warn');
    expect(two.findings[0].message).toContain('4 load-bearing wall(s) sit on 600 × 200 mm footings; double-storey work needs at least 700 × 250 mm');
    expect(two.findings[0].elementIds).toHaveLength(4);
  });

  it('calls for an engineer from three storeys, whatever the footings', () => {
    for (const storeys of [3, 8]) {
      const p = block(storeys);
      for (const e of Object.values(p.elements)) if (e.type === 'wall' && e.foundationId) e.foundationId = 'fd-strip-700';
      const r = check(p, 'H-02');
      expect(r.status).toBe('warn');
      expect(r.findings).toHaveLength(1);
      expect(r.findings[0].message).toMatch(new RegExp(`has ${storeys} storeys.*professional engineer must design the foundations`));
      expect(footingUpgrade(p)).toBeNull();
      p.meta.engineerName = 'T. Nkosi Pr Eng';
      expect(check(p, 'H-02').findings[0].message).toContain('Engineer on record: T. Nkosi Pr Eng.');
    }
  });

  it('counts a frame of columns as storeys, and its height', () => {
    const p = createBlankProject();
    for (let i = 1; i < 4; i++) p.levels.push(newLevel(`Level ${i}`, i * 3000));
    for (const l of p.levels) put(p, newColumn(l.id, { x: 0, y: 0 }, { height: 3000 }), newColumn(l.id, { x: 6000, y: 0 }, { height: 3000 }));
    expect(storeyCount(p)).toBe(4);
    expect(buildingHeight(p)).toBe(12000 + p.site.floorAboveGround);
    expect(check(p, 'H-02').status).toBe('warn');
  });

  it('upgrades every undersized load-bearing footing and nothing else', () => {
    const p = block(2);
    const ground = p.levels[0].id;
    const inner = newWall(ground, { x: 4000, y: 0 }, { x: 4000, y: 6000 }, { external: false });
    const strong = newWall(ground, { x: 0, y: 3000 }, { x: 4000, y: 3000 }, { external: false, loadBearing: true, foundationId: 'fd-strip-700' });
    put(p, inner, strong);
    const up = footingUpgrade(p)!;
    expect(up.to!.id).toBe('fd-strip-700');
    expect(up.wallIds).toHaveLength(4);
    expect(up.wallIds).not.toContain(inner.id);
    expect(up.wallIds).not.toContain(strong.id);
    upgrade(p);
    expect(check(p, 'H-02').status).toBe('pass');
    expect(footingUpgrade(p)).toBeNull();
    expect((p.elements[inner.id] as Wall).foundationId).toBe('fd-strip-400');
  });

  it('follows the project\'s own sizes, and offers nothing when no type is big enough', () => {
    const p = block(2);
    p.compliance.params.footingWidth2 = 850;
    expect(footingUpgrade(p)!.to).toBeNull();
    const big = structuredClone(p.assemblies['fd-strip-700']);
    for (const [id, width] of [['fd-1200', 1200], ['fd-900', 900]] as const) {
      const a = { ...structuredClone(big), id, name: id, builtIn: false };
      for (const x of a.components) if (x.kind === 'layer') x.width = width;
      p.assemblies[id] = a;
    }
    expect(footingUpgrade(p)!.to!.id).toBe('fd-900'); // the smallest that fits
    upgrade(p);
    expect(check(p, 'H-02').status).toBe('pass');
  });

  it('offers the upgrade as soon as a second level is added, before anything is drawn on it', () => {
    const p = block(1);
    expect(plannedStoreys(p)).toBe(1);
    const up = newLevel('Level 1', 3000);
    p.levels.push(up);
    expect(plannedStoreys(p)).toBe(2);
    expect(storeyCount(p)).toBe(1);
    expect(check(p, 'H-02').status).toBe('pass'); // the drawing itself is still a single storey
    expect(footingUpgrade(p, plannedStoreys(p))!.wallIds).toHaveLength(4);
    put(p, newSlab(up.id, [{ x: 0, y: 0 }, { x: 8000, y: 0 }, { x: 8000, y: 6000 }], { groundBearing: false }));
    expect(plannedStoreys(p)).toBe(2);
    // a level that only carries the roof is not a storey
    const q = block(1);
    const top = newLevel('Roof', 3000);
    q.levels.push(top);
    put(q, newRoof(top.id, { x: 4000, y: 3000 }, 8000, 6000));
    expect(plannedStoreys(q)).toBe(1);
  });

  it('warns when single-storey walls or gables rise above 5 m, and double-storey ones above 8 m', () => {
    expect(check(block(1, { height: 5000 }), 'H-04').status).toBe('pass');
    const tall = check(block(1, { height: 5200 }), 'H-04');
    expect(tall.status).toBe('warn');
    expect(tall.findings[0].message).toContain('4 wall(s) reach 5.20 m above the ground floor. Strip footing sizes cover single-storey walls up to 5.00 m');

    const roofed = (shape: 'gable' | 'hip' | 'mono', pitch: number) => {
      const p = block(1);
      put(p, newRoof(p.levels[0].id, { x: 4000, y: 3000 }, 8000, 6000, { shape, pitch, name: 'Main roof' }));
      return check(p, 'H-04');
    };
    expect(roofed('gable', 30).status).toBe('pass'); // 2.7 + 3 × tan 30° = 4.43 m
    expect(roofed('gable', 45).findings[0].message).toContain('The gable of "Main roof" reaches 5.70 m');
    expect(roofed('mono', 30).status).toBe('warn'); // 2.7 + 6 × tan 30° = 6.16 m on the high side
    expect(roofed('hip', 60).status).toBe('pass'); // no gable: the masonry stops at the wall plate

    expect(check(block(2), 'H-04').status).toBe('pass'); // 5.7 m
    expect(check(block(2, { height: 5200 }), 'H-04').findings[0].message).toContain('double-storey walls up to 8.00 m');
    expect(check(block(3), 'H-04').status).toBe('na'); // H-02 already asks for the engineer
  });

  it('ignores the gable of a roof that stands on columns', () => {
    const p = block(1);
    put(p, newRoof(p.levels[0].id, { x: 30000, y: 3000 }, 8000, 6000, { shape: 'gable', pitch: 60, name: 'Carport' }));
    expect(check(p, 'H-04').status).toBe('pass');
  });
});

describe('sample projects', () => {
  for (const id of ['house', 'hall', 'school'] as const) {
    it(`${id}: builds, costs and checks`, () => {
      const p = createFromTemplate(id);
      const rooms = Object.values(p.elements).filter((e) => e.type === 'room');
      expect(rooms.length).toBeGreaterThan(2);
      const t = computeTakeoff(p);
      const boq = computeBoq(p, t);
      expect(boq.total).toBeGreaterThan(50000);
      expect(boq.warnings).toEqual([]);
      const rep = runCompliance(p);
      const failing = rep.results.filter((r) => r.status === 'fail');
      // print a compact summary to help tune the templates
      console.log(`${id}: GFA ${grossFloorArea(p).toFixed(1)} m², coverage ${coveragePct(p).toFixed(1)}%, total R ${boq.total.toFixed(0)}, ` +
        `R/m² ${boq.costPerM2.toFixed(0)}; errors ${rep.errors}, warnings ${rep.warnings}, passed ${rep.passed}/${rep.applicable}`);
      for (const r of rep.results.filter((x) => x.status === 'fail' || x.status === 'warn')) {
        console.log(`  [${r.status}] ${r.rule.id} ${r.rule.title}: ${r.findings.map((f) => f.message).join(' | ')}`);
      }
      expect(failing.map((r) => r.rule.id)).toEqual([]);
    });
  }

  it('round-trips through the file format', () => {
    const p = createFromTemplate('house');
    const back = normalizeProject(JSON.parse(serializeProject(p)));
    expect(Object.keys(back.elements).length).toBe(Object.keys(p.elements).length);
    expect(() => normalizeProject({ format: 'other' })).toThrow();
  });
});
