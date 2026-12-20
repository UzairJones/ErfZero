// Area schedule: building footprints, gross floor area, coverage, FAR and height.
import type { Id, Level, Project, Roof, Room, Slab, Vec2, Wall } from './types';
import { area } from '../geometry/geom';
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
  const result = outlines.length ? outlines : levelElements<Slab>(p, levelId, 'slab').map((s) => s.points);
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
      if (e.type === 'roof') top = Math.max(top, level.elevation + roofMeasures(e as Roof).ridgeHeight);
    }
  }
  return top > 0 ? top + p.site.floorAboveGround : 0;
}

/** Number of storeys that contain walls. */
export function storeyCount(p: Project): number {
  return p.levels.filter((l) => Object.values(p.elements).some((e) => e.levelId === l.id && e.type === 'wall')).length;
}
