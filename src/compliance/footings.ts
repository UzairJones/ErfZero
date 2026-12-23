// Strip footings: the size the storeys call for, the walls that fall short and the foundation type that
// puts them right. The plan checks (H-02, H-04) and the one-click upgrade share this, so they always agree.
import type { Assembly, Id, Project, Roof, Wall } from '../model/types';
import { sortedLevels, storeyCount } from '../model/areas';
import { param } from './params';

/** Most storeys the strip footing sizes cover. Anything taller needs an engineer's design. */
export const MAX_STRIP_STOREYS = 2;

export interface FootingSize {
  width: number;
  thickness: number;
}

export const footingText = (s: FootingSize) => `${s.width} × ${s.thickness} mm`;

/** Size of the concrete strip in a foundation type, or null when it has none (a pile, a raft). */
export function stripSize(asm: Assembly | undefined): FootingSize | null {
  const layer = asm?.components.find((x) => x.kind === 'layer' && x.basis === 'strip');
  if (!layer || layer.kind !== 'layer') return null;
  return { width: layer.width ?? 0, thickness: layer.thickness };
}

/** Smallest strip footing the plan checks accept under a load-bearing wall. */
export function requiredFooting(p: Project, storeys: number): FootingSize {
  return storeys >= 2
    ? { width: param(p, 'footingWidth2'), thickness: param(p, 'footingThk2') }
    : { width: param(p, 'footingWidth1'), thickness: param(p, 'footingThk1') };
}

/** Tallest wall the strip footing sizes cover: ground floor to the top of the wall or gable (mm). */
export function footingHeightLimit(p: Project, storeys: number): number {
  return param(p, storeys >= 2 ? 'footingMaxHeight2' : 'footingMaxHeight1');
}

const meets = (s: FootingSize, need: FootingSize) => s.width >= need.width && s.thickness >= need.thickness;

/** Load-bearing walls on the lowest level that stand on a footing. */
export function wallsOnFootings(p: Project): Wall[] {
  const ground = sortedLevels(p)[0]?.id;
  return Object.values(p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === ground && e.loadBearing && !!e.foundationId);
}

/** The walls whose strip footing is smaller than the storeys call for, with the size they have now. */
export function undersizedFootings(p: Project, storeys: number): { wall: Wall; size: FootingSize }[] {
  const need = requiredFooting(p, storeys);
  return wallsOnFootings(p).flatMap((wall) => {
    const size = stripSize(p.assemblies[wall.foundationId!]);
    return size && !meets(size, need) ? [{ wall, size }] : [];
  });
}

export interface FootingUpgrade {
  wallIds: Id[];
  need: FootingSize;
  /** Smallest foundation type in the project that is big enough; null when there is none. */
  to: { id: Id; name: string; size: FootingSize } | null;
}

/** What it takes to bring the footings up to size, or null when they are fine or an engineer must design them. */
export function footingUpgrade(p: Project, storeys = storeyCount(p)): FootingUpgrade | null {
  if (storeys > MAX_STRIP_STOREYS) return null;
  const small = undersizedFootings(p, storeys);
  if (!small.length) return null;
  const need = requiredFooting(p, storeys);
  const area = (s: FootingSize) => s.width * s.thickness;
  const fits = Object.values(p.assemblies)
    .filter((a) => a.kind === 'foundation')
    .flatMap((a) => {
      const size = stripSize(a);
      return size && meets(size, need) ? [{ id: a.id, name: a.name, size, builtIn: !!a.builtIn }] : [];
    })
    .sort((x, y) => area(x.size) - area(y.size) || Number(y.builtIn) - Number(x.builtIn));
  const best = fits[0];
  return { wallIds: small.map((x) => x.wall.id), need, to: best ? { id: best.id, name: best.name, size: best.size } : null };
}

/** Top of the masonry gable a roof brings with it, above the level's floor (mm); null when it has none. */
export function gableTop(r: Roof): number | null {
  const t = Math.tan((r.pitch * Math.PI) / 180);
  if (r.shape === 'gable') return r.plateHeight + (r.span / 2) * t;
  if (r.shape === 'mono') return r.plateHeight + r.span * t;
  return null;
}
