// Editor operations that create elements from clicks.
import type { Id, Project, Vec2, Wall } from '../model/types';
import {
  newDimension, newFixture, newLabel, newOpening, newPipe, newRoof, newRoom, newSlab, newColumn, newStair, newWall,
  ROOM_USAGES,
} from '../model/project';
import { detectRoomAt, buildingOutlines } from '../geometry/graph';
import { area, bounds, dist, distToSegment, norm, pointInPolygon, projectT, rotate, sub, angleDeg, cross } from '../geometry/geom';
import { clampOpeningOffset } from '../geometry/walls';
import { useStore, type ToolOptions } from '../state/store';

export function levelWalls(p: Project, levelId: Id): Wall[] {
  return Object.values(p.elements).filter((e): e is Wall => e.type === 'wall' && e.levelId === levelId);
}

export function wallOptions(o: ToolOptions): Partial<Wall> {
  const ext = o.wallPreset === 'external';
  return {
    external: ext,
    loadBearing: ext,
    thickness: ext ? o.wallExtThickness : o.wallIntThickness,
    assemblyId: ext ? o.wallExtAssembly : o.wallIntAssembly,
    foundationId: ext ? 'fd-strip-600' : 'fd-strip-400',
    height: o.wallHeight,
  };
}

export function addWall(a: Vec2, b: Vec2): Id | null {
  if (dist(a, b) < 10) return null;
  const s = useStore.getState();
  const w = newWall(s.activeLevelId, a, b, wallOptions(s.toolOptions));
  s.update((d) => {
    d.elements[w.id] = w;
  });
  return w.id;
}

/** Wall under the cursor for placing doors and windows. */
export function wallAt(p: Project, levelId: Id, pt: Vec2, tolerancePx: number, scale: number): Wall | null {
  let best: Wall | null = null;
  let bestD = Infinity;
  for (const w of levelWalls(p, levelId)) {
    const d = distToSegment(pt, w.a, w.b);
    if (d <= w.thickness / 2 + tolerancePx / scale && d < bestD) {
      best = w;
      bestD = d;
    }
  }
  return best;
}

export function openingPlacement(w: Wall, pt: Vec2, width: number): { offset: number; flip: boolean } {
  const L = dist(w.a, w.b);
  const raw = projectT(pt, w.a, w.b) * L;
  const offset = clampOpeningOffset(w, width, Math.round(raw / 10) * 10);
  const side = cross(norm(sub(w.b, w.a)), sub(pt, w.a));
  return { offset, flip: side < 0 };
}

export function addOpening(type: 'door' | 'window', w: Wall, pt: Vec2): Id {
  const s = useStore.getState();
  const o = s.toolOptions;
  const isDoor = type === 'door';
  const width = isDoor ? o.doorWidth : o.windowWidth;
  const { offset, flip } = openingPlacement(w, pt, width);
  const count = Object.values(s.project.elements).filter((e) => e.type === type).length + 1;
  const op = newOpening(type, w.id, w.levelId, offset, {
    width,
    height: isDoor ? o.doorHeight : o.windowHeight,
    sill: isDoor ? 0 : o.windowSill,
    doorKind: o.doorKind,
    windowKind: o.windowKind,
    materialId: isDoor ? (o.doorKind === 'opening' ? null : w.external ? 'door-ext' : o.doorMaterial) : o.windowMaterial,
    flip,
    isExit: isDoor && w.external,
    name: `${isDoor ? 'D' : 'W'}${count}`,
  });
  s.update((d) => {
    d.elements[op.id] = op;
  });
  return op.id;
}

function nextName(p: Project, usage: string): string {
  const label = ROOM_USAGES.find((u) => u.value === usage)?.label ?? 'Room';
  const n = Object.values(p.elements).filter((e) => e.type === 'room' && e.usage === usage).length;
  return n ? `${label} ${n + 1}` : label;
}

export function addRoomAuto(pt: Vec2): Id | null {
  const s = useStore.getState();
  const pts = detectRoomAt(levelWalls(s.project, s.activeLevelId), pt);
  if (!pts) return null;
  return addRoomPolygon(pts);
}

export function addRoomPolygon(pts: Vec2[]): Id | null {
  if (pts.length < 3 || area(pts) < 1000) return null;
  const s = useStore.getState();
  const usage = s.toolOptions.roomUsage;
  const r = newRoom(s.activeLevelId, pts, {
    usage,
    name: nextName(s.project, usage),
    ceilingId: usage === 'patio' ? null : 'ca-gypsum-insulated',
  });
  s.update((d) => {
    d.elements[r.id] = r;
  });
  return r.id;
}

export function outlineAt(p: Project, levelId: Id, pt: Vec2): Vec2[] | null {
  const outlines = buildingOutlines(levelWalls(p, levelId));
  const hits = outlines.filter((o) => pointInPolygon(pt, o)).sort((a, b) => area(a) - area(b));
  return hits[0] ?? null;
}

export function addSlab(pts: Vec2[]): Id | null {
  if (pts.length < 3) return null;
  const s = useStore.getState();
  const levels = [...s.project.levels].sort((a, b) => a.elevation - b.elevation);
  const ground = levels[0]?.id === s.activeLevelId;
  const sl = newSlab(s.activeLevelId, pts, {
    assemblyId: ground ? s.toolOptions.slabAssembly : 'fa-suspended',
    groundBearing: ground,
    name: ground ? 'Ground floor slab' : 'Suspended slab',
  });
  s.update((d) => {
    d.elements[sl.id] = sl;
  });
  return sl.id;
}

/** Minimum-area oriented rectangle around a polygon (tested against each edge direction). */
export function orientedBox(pts: Vec2[]): { center: Vec2; length: number; span: number; rotation: number } {
  let best = { area: Infinity, center: { x: 0, y: 0 }, length: 0, span: 0, rotation: 0 };
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    if (dist(a, b) < 1) continue;
    const ang = angleDeg(sub(b, a));
    const local = pts.map((q) => rotate(q, -ang));
    const bb = bounds(local);
    const w = bb.maxX - bb.minX;
    const h = bb.maxY - bb.minY;
    if (w * h < best.area - 1) {
      const c = rotate({ x: (bb.minX + bb.maxX) / 2, y: (bb.minY + bb.maxY) / 2 }, ang);
      best = w >= h
        ? { area: w * h, center: c, length: w, span: h, rotation: ang }
        : { area: w * h, center: c, length: h, span: w, rotation: ang + 90 };
    }
  }
  let rot = ((best.rotation % 180) + 180) % 180;
  if (rot > 90) rot -= 180;
  return { center: best.center, length: best.length, span: best.span, rotation: Math.round(rot * 100) / 100 };
}

export function addRoofFromBox(box: { center: Vec2; length: number; span: number; rotation: number }): Id {
  const s = useStore.getState();
  const o = s.toolOptions;
  const plate = Math.max(2400, ...levelWalls(s.project, s.activeLevelId).map((w) => w.height + w.baseOffset));
  const r = newRoof(s.activeLevelId, box.center, Math.round(box.length), Math.round(box.span), {
    rotation: box.rotation,
    shape: o.roofShape,
    pitch: o.roofPitch,
    overhang: o.roofOverhang,
    assemblyId: o.roofAssembly,
    plateHeight: plate,
  });
  s.update((d) => {
    d.elements[r.id] = r;
  });
  return r.id;
}

export function addPoint(kind: 'column' | 'stair' | 'fixture' | 'label', at: Vec2): Id {
  const s = useStore.getState();
  const lvl = s.activeLevelId;
  const levelHeight = s.project.levels.find((l) => l.id === lvl)?.height ?? 3000;
  const el =
    kind === 'column' ? newColumn(lvl, at)
      : kind === 'stair' ? newStair(lvl, at, { rise: levelHeight, risers: Math.max(2, Math.ceil(levelHeight / 190)), run: (Math.max(2, Math.ceil(levelHeight / 190)) - 1) * 250 })
        : kind === 'fixture' ? newFixture(lvl, s.toolOptions.fixtureKind, at)
          : newLabel(lvl, at, s.toolOptions.labelText || 'Label');
  s.update((d) => {
    d.elements[el.id] = el;
  });
  return el.id;
}

export function addPipe(pts: Vec2[]): Id | null {
  if (pts.length < 2) return null;
  const s = useStore.getState();
  const pp = newPipe(s.activeLevelId, pts, s.toolOptions.pipeKind);
  s.update((d) => {
    d.elements[pp.id] = pp;
  });
  return pp.id;
}

export function addDimension(a: Vec2, b: Vec2, offset: number): Id | null {
  if (dist(a, b) < 10) return null;
  const s = useStore.getState();
  const dm = newDimension(s.activeLevelId, a, b, offset);
  s.update((d) => {
    d.elements[dm.id] = dm;
  });
  return dm.id;
}

export function setSiteBoundary(pts: Vec2[]) {
  if (pts.length < 3) return;
  const s = useStore.getState();
  // the first edge is the street; the edge facing it is the rear
  const n = pts.length;
  const mids = pts.map((pt, i) => ({ x: (pt.x + pts[(i + 1) % n].x) / 2, y: (pt.y + pts[(i + 1) % n].y) / 2 }));
  let rear = 1;
  for (let i = 1; i < n; i++) if (dist(mids[i], mids[0]) > dist(mids[rear], mids[0])) rear = i;
  s.update((d) => {
    d.site.boundary = pts.map((p) => ({ ...p }));
    d.site.edgeKinds = pts.map((_, i) => (i === 0 ? 'street' : i === rear ? 'rear' : 'side'));
  });
}

/** Auto-dimension the outside of the building on a level: one chain per external wall face. */
export function autoDimension(levelId: Id) {
  const s = useStore.getState();
  const walls = levelWalls(s.project, levelId).filter((w) => w.external);
  if (!walls.length) return 0;
  const outlines = buildingOutlines(levelWalls(s.project, levelId));
  const ids: Id[] = [];
  s.update((d) => {
    for (const poly of outlines) {
      const cx = poly.reduce((a, p) => a + p.x, 0) / poly.length;
      const cy = poly.reduce((a, p) => a + p.y, 0) / poly.length;
      for (let i = 0; i < poly.length; i++) {
        const a = poly[i];
        const b = poly[(i + 1) % poly.length];
        if (dist(a, b) < 300) continue;
        const dm = newDimension(levelId, a, b, 900);
        // offset away from the centre
        const dir = norm(sub(b, a));
        const n = { x: -dir.y, y: dir.x };
        const midp = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if ((midp.x + n.x - cx) ** 2 + (midp.y + n.y - cy) ** 2 < (midp.x - cx) ** 2 + (midp.y - cy) ** 2) dm.offset = -900;
        d.elements[dm.id] = dm;
        ids.push(dm.id);
      }
    }
  });
  return ids.length;
}
