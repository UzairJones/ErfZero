// Area schedule: building footprints, gross floor area, coverage, FAR and height.
import type { Column, Id, Level, Project, Roof, Room, Slab, Vec2, Wall } from './types';
import { area, distToPolygon, pointInPolygon } from '../geometry/geom';
import { buildingOutlines } from '../geometry/graph';
import { roofMeasures } from '../geometry/roof';

export function levelElements<T extends { levelId: Id; type: string }>(p: Project, levelId: Id, type: T['type']): T[] {
  return Object.values(p.elements).filter((e) => e.levelId === levelId && e.type === type) as unknown as T[];
}

export function sortedLevels(p: Project): Level[] {
  return [...p.levels].sort((a, b) => a.elevation - b.elevation);
}

// Footprints are needed by several checks and the cost per m²; projects are immutable snapshots,
// so they are cached per project object and level.
const footprintCache = new WeakMap<Project, Map<Id, Vec2[][]>>();

/**
 * The outlines you would see from above. A ring of walls standing free inside another (a service core, a
 * courtyard) or a slab lying on a bigger one covers no ground of its own, so it must not be added again.
 */
function outermost(outlines: Vec2[][]): Vec2[][] {
  const size = outlines.map(area);
  const within = (a: Vec2[], b: Vec2[]) => a.every((q) => pointInPolygon(q, b) || distToPolygon(q, b) <= 1);
  return outlines.filter((a, i) => !outlines.some((b, j) => j !== i && (size[j] > size[i] || (size[j] === size[i] && j < i)) && within(a, b)));
}

/** Outer outlines of the building on a level (outside faces of closed wall loops), else slab outlines. */
export function levelFootprints(p: Project, levelId: Id): Vec2[][] {
  let byLevel = footprintCache.get(p);
  if (!byLevel) {
    byLevel = new Map();
    footprintCache.set(p, byLevel);
  }
  const hit = byLevel.get(levelId);
  if (hit) return hit;
  const walls = levelElements<Wall>(p, levelId, 'wall');
  const outlines = buildingOutlines(walls);
  const result = outermost(outlines.length ? outlines : levelElements<Slab>(p, levelId, 'slab').map((s) => s.points));
  byLevel.set(levelId, result);
  return result;
}

export function levelFloorArea(p: Project, levelId: Id): number {
  return levelFootprints(p, levelId).reduce((s, pts) => s + area(pts), 0) / 1e6;
}

/** Gross floor area over all levels (m2), measured to the outside of external walls. */
export function grossFloorArea(p: Project): number {
  return p.levels.reduce((s, l) => s + levelFloorArea(p, l.id), 0);
}

/** Net floor area: sum of room areas (m2). */
export function netFloorArea(p: Project, levelId?: Id): number {
  return Object.values(p.elements)
    .filter((e): e is Room => e.type === 'room' && (!levelId || e.levelId === levelId))
    .reduce((s, r) => s + area(r.points), 0) / 1e6;
}

export function erfArea(p: Project): number {
  return p.site.boundary.length >= 3 ? area(p.site.boundary) / 1e6 : 0;
}

/** Building coverage: ground floor footprint as a percentage of the erf area. */
export function coveragePct(p: Project): number {
  const erf = erfArea(p);
  const ground = sortedLevels(p)[0];
  if (!erf || !ground) return 0;
  return (levelFloorArea(p, ground.id) / erf) * 100;
}

export function floorAreaRatio(p: Project): number {
  const erf = erfArea(p);
  return erf ? grossFloorArea(p) / erf : 0;
}

/** Highest point of the building above natural ground level (mm). */
export function buildingHeight(p: Project): number {
  let top = 0;
  for (const level of p.levels) {
    for (const e of Object.values(p.elements)) {
      if (e.levelId !== level.id) continue;
      if (e.type === 'wall') top = Math.max(top, level.elevation + (e as Wall).baseOffset + (e as Wall).height);
      if (e.type === 'column') top = Math.max(top, level.elevation + (e as Column).height);
      if (e.type === 'roof') top = Math.max(top, level.elevation + roofMeasures(e as Roof).ridgeHeight);
    }
  }
  return top > 0 ? top + p.site.floorAboveGround : 0;
}

/** Levels with walls or columns on them. A level that holds only a roof or a slab is not a storey. */
export function storeyLevels(p: Project): Level[] {
  const built = new Set<Id>();
  for (const e of Object.values(p.elements)) if (e.type === 'wall' || e.type === 'column') built.add(e.levelId);
  return p.levels.filter((l) => built.has(l.id));
}

/** Number of storeys the building has. */
export function storeyCount(p: Project): number {
  return storeyLevels(p).length;
}

/** Storeys the building is heading for: every level, even one still empty, except a level that only carries a roof. */
export function plannedStoreys(p: Project): number {
  const built = new Set(storeyLevels(p).map((l) => l.id));
  const roofed = new Set<Id>(Object.values(p.elements).filter((e) => e.type === 'roof').map((e) => e.levelId));
  return p.levels.filter((l) => built.has(l.id) || !roofed.has(l.id)).length;
}
