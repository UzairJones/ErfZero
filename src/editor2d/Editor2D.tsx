// Interactive 2D plan editor (SVG). World coordinates are millimetres; the view maps them to pixels.
import { memo, useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import type { Element as ModelElement, Id, Project, Vec2, Wall } from '../model/types';
import { useStore } from '../state/store';
import { buildPlan, dimensionPrims, elementBounds, type Prim } from './prims';
import {
  add, angleDeg, boundsValid, dist, closestOnSegment, mid, rotate, sub, unionBounds, type Bounds, norm,
} from '../geometry/geom';
import { fmtLength, parseLength, fmtNumber } from '../model/units';
import {
  addDimension, addOpening, addPipe, addPoint, addRoofFromBox, addRoomAuto, addRoomPolygon, addSlab, addWall,
  levelWalls, openingPlacement, orientedBox, outlineAt, setSiteBoundary, wallAt, wallOptions,
} from './tools';
import { clampOpeningOffset } from '../geometry/walls';
import { newOpening, newWall } from '../model/project';

interface View {
  cx: number;
  cy: number;
  s: number; // px per mm
}

type SnapKind = 'end' | 'mid' | 'on' | 'grid' | 'none';
interface Snap {
  p: Vec2;
  kind: SnapKind;
}

type Drag =
  | { kind: 'pan'; sx: number; sy: number; view: View }
  | { kind: 'move'; start: Vec2; ids: Id[]; base: Project; moved: boolean; sx: number; sy: number; attached: { id: Id; end: 'a' | 'b' }[] }
  | { kind: 'handle'; id: Id; index: number; base: Project; attached: { id: Id; end: 'a' | 'b' }[] }
  | { kind: 'marquee'; sx: number; sy: number; x: number; y: number };

/** What is being dragged: its own points must not attract the cursor, or the drag sticks to where it already is. */
type SnapSkip = { ids: Set<Id>; siteIndex?: number };

function dragSkip(dr: Drag | null): SnapSkip | undefined {
  if (dr?.kind === 'move') return { ids: new Set([...dr.ids, ...dr.attached.map((a) => a.id)]) };
  if (dr?.kind === 'handle') {
    return dr.id === 'site' ? { ids: new Set(), siteIndex: dr.index } : { ids: new Set([dr.id, ...dr.attached.map((a) => a.id)]) };
  }
  return undefined;
}

export const editorKeyHandlers = new Set<(e: KeyboardEvent) => boolean>();

/**
 * State mirrored in a ref that is updated synchronously. Keyboard and pointer handlers read the ref,
 * so fast input (type a length straight after moving the mouse) never sees a value from an older render.
 */
function useRefState<T>(initial: T): [T, (v: T | ((prev: T) => T)) => void, { current: T }] {
  const ref = useRef(initial);
  const [, force] = useReducer((x: number) => x + 1, 0);
  const set = useCallback((v: T | ((prev: T) => T)) => {
    ref.current = typeof v === 'function' ? (v as (prev: T) => T)(ref.current) : v;
    force();
  }, []);
  return [ref.current, set, ref];
}

const HINTS: Record<string, string> = {
  select: 'Click to select (Shift adds), drag to move, drag on empty space to box-select. Click again to cycle overlapping items.',
  pan: 'Drag to pan. Mouse wheel zooms. Middle-drag pans in any tool.',
  wall: 'Click to start a wall, click to add segments. Type a length and press Enter. Shift toggles ortho. Double-click or Esc to finish.',
  room: 'Auto: click inside walls to create a room. Draw: click corners, click the first point or press Enter to close.',
  door: 'Click on a wall to place a door. The side you click decides which way it opens.',
  window: 'Click on a wall to place a window.',
  slab: 'Outline: click inside the building to create a floor slab under it. Draw: click corners and press Enter.',
  roof: 'Auto: click inside the building to fit a roof. Draw: click two opposite corners.',
  column: 'Click to place a column.',
  stair: 'Click to place a straight stair (bottom step). Rotate it in Properties.',
  fixture: 'Click to place the selected plumbing, electrical or fire fixture.',
  pipe: 'Click to draw a drain or pipe run; double-click or Enter to finish.',
  dimension: 'Click the first point, the second point, then click to place the dimension line.',
  label: 'Click to place a text label (set the text in the tool bar).',
  site: 'Click the erf boundary corners, starting with the street boundary. Enter or click the first point to close.',
  measure: 'Click two points to measure. Click again to start over.',
};

function svgPoints(pts: Vec2[]): string {
  return pts.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
}

const PlanLayer = memo(function PlanLayer({ prims, selection }: { prims: Prim[]; selection: Set<Id> }) {
  return (
    <g className="plan">
      {prims.map((pr, i) => {
        if (pr.t === 'text') return null;
        const sel = pr.id && selection.has(pr.id) ? ' sel' : '';
        const common = { className: pr.cls + sel, 'data-id': pr.id } as Record<string, unknown>;
        if (pr.t === 'poly') {
          return pr.closed
            ? <polygon key={i} points={svgPoints(pr.pts)} {...common} vectorEffect="non-scaling-stroke" />
            : <polyline key={i} points={svgPoints(pr.pts)} {...common} vectorEffect="non-scaling-stroke" />;
        }
        if (pr.t === 'circle') return <circle key={i} cx={pr.c.x} cy={pr.c.y} r={pr.r} {...common} vectorEffect="non-scaling-stroke" />;
        return <path key={i} d={pr.d} {...common} vectorEffect="non-scaling-stroke" />;
      })}
    </g>
  );
});

/** Furthest the plan zooms out, in pixels per mm: about 9 km across the window, so a farm or a campus fits. */
const MIN_ZOOM = 0.0001;

function Grid({ view, w, h, step }: { view: View; w: number; h: number; step: number }) {
  const x0 = view.cx - w / 2 / view.s;
  const y0 = view.cy - h / 2 / view.s;
  const x1 = view.cx + w / 2 / view.s;
  const y1 = view.cy + h / 2 / view.s;
  const steps = [step, 100, 250, 500, 1000, 2500, 5000, 10000, 25000, 50000, 100000];
  const minor = steps.find((s) => s * view.s >= 10) ?? 100000;
  const major = minor * (minor === 250 || minor === 2500 || minor === 25000 ? 4 : 5);
  const lines = (st: number) => {
    let d = '';
    for (let x = Math.ceil(x0 / st) * st; x <= x1; x += st) d += `M${x} ${y0}V${y1}`;
    for (let y = Math.ceil(y0 / st) * st; y <= y1; y += st) d += `M${x0} ${y}H${x1}`;
    return d;
  };
  return (
    <g className="grid">
      <path d={lines(minor)} className="grid-minor" vectorEffect="non-scaling-stroke" />
      <path d={lines(major)} className="grid-major" vectorEffect="non-scaling-stroke" />
      <path d={`M${x0} 0H${x1}M0 ${y0}V${y1}`} className="grid-axis" vectorEffect="non-scaling-stroke" />
    </g>
  );
}

function handlesFor(p: Project, id: Id): Vec2[] {
  if (id === 'site') return p.site.boundary;
  const e = p.elements[id];
  if (!e) return [];
  switch (e.type) {
    case 'wall': return [e.a, e.b];
    case 'dimension': return [e.a, e.b];
    case 'room': case 'slab': case 'pipe': return e.points;
    case 'roof': {
      const hl = e.length / 2;
      const hs = e.span / 2;
      return [{ x: -hl, y: -hs }, { x: hl, y: -hs }, { x: hl, y: hs }, { x: -hl, y: hs }].map((q) => add(rotate(q, e.rotation), e.center));
    }
    default: return [];
  }
}

function attachedEnds(p: Project, levelId: Id, points: Vec2[], exclude: Set<Id>): { id: Id; end: 'a' | 'b' }[] {
  const out: { id: Id; end: 'a' | 'b' }[] = [];
  for (const w of levelWalls(p, levelId)) {
    if (exclude.has(w.id)) continue;
    if (points.some((q) => dist(q, w.a) < 1)) out.push({ id: w.id, end: 'a' });
    if (points.some((q) => dist(q, w.b) < 1)) out.push({ id: w.id, end: 'b' });
  }
  return out;
}

function moved(e: ModelElement, d: Vec2): ModelElement {
  const mv = (q: Vec2) => ({ x: q.x + d.x, y: q.y + d.y });
  switch (e.type) {
    case 'wall': return { ...e, a: mv(e.a), b: mv(e.b) };
    case 'room': case 'slab': case 'pipe': return { ...e, points: e.points.map(mv) };
    case 'roof': return { ...e, center: mv(e.center) };
    case 'column': case 'stair': case 'fixture': case 'label': return { ...e, at: mv(e.at) };
    case 'dimension': return { ...e, a: mv(e.a), b: mv(e.b) };
    default: return e;
  }
}

export function Editor2D() {
  const project = useStore((s) => s.project);
  const levelId = useStore((s) => s.activeLevelId);
  const tool = useStore((s) => s.tool);
  const selection = useStore((s) => s.selection);
  const prefs = useStore((s) => s.prefs);
  const opts = useStore((s) => s.toolOptions);
  const focus = useStore((s) => s.focus);
  const units = project.settings.units;

  const svgRef = useRef<SVGSVGElement>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 800, h: 600 });
  const [view, setView] = useState<View>({ cx: 10000, cy: 10000, s: 0.04 });
  const viewRef = useRef(view);
  viewRef.current = view;
  const [snap, setSnap, snapRef] = useRefState<Snap | null>(null);
  const [pts, setPts, ptsRef] = useRefState<Vec2[]>([]);
  const [typed, setTyped, typedRef] = useRefState('');
  const [shift, setShift] = useState(false);
  const [marquee, setMarquee] = useState<{ x0: number; y0: number; x1: number; y1: number } | null>(null);
  const [measure, setMeasure] = useState<[Vec2, Vec2] | null>(null);
  const drag = useRef<Drag | null>(null);
  const spaceDown = useRef(false);
  const lastClick = useRef<{ x: number; y: number; t: number } | null>(null);
  const fitted = useRef(false);

  const plan = useMemo(
    () => buildPlan(project, {
      levelId, units, showSite: true, showUnderlay: prefs.showUnderlay, showRooms: true, showRoof: prefs.showRoofIn2D,
    }),
    [project, levelId, units, prefs.showUnderlay, prefs.showRoofIn2D],
  );
  const selSet = useMemo(() => new Set(selection), [selection]);

  // size tracking
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    setSize({ w: el.clientWidth, h: el.clientHeight });
    return () => ro.disconnect();
  }, []);

  const fitBounds = useCallback((b: Bounds, margin = 0.12) => {
    const { w, h } = { w: wrapRef.current?.clientWidth || size.w, h: wrapRef.current?.clientHeight || size.h };
    const bw = Math.max(2000, b.maxX - b.minX);
    const bh = Math.max(2000, b.maxY - b.minY);
    const s = Math.min(w / (bw * (1 + 2 * margin)), h / (bh * (1 + 2 * margin)));
    setView({ cx: (b.minX + b.maxX) / 2, cy: (b.minY + b.maxY) / 2, s: Math.max(MIN_ZOOM, Math.min(2, s)) });
  }, [size.w, size.h]);

  const fitAll = useCallback(() => {
    if (boundsValid(plan.bounds)) fitBounds(plan.bounds);
    else setView({ cx: 5000, cy: 5000, s: 0.05 });
  }, [plan.bounds, fitBounds]);

  useEffect(() => {
    if (!fitted.current && size.w > 100) {
      fitted.current = true;
      fitAll();
    }
  }, [size.w, fitAll]);

  useEffect(() => {
    if (!focus) return;
    if (!focus.ids.length) {
      fitAll();
      return;
    }
    let b: Bounds | null = null;
    for (const id of focus.ids) {
      const eb = elementBounds(useStore.getState().project, id);
      if (eb) b = b ? unionBounds(b, eb) : eb;
    }
    if (b) fitBounds(b, 0.6);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus?.n]);

  // reset drafts when tool or level changes
  useEffect(() => {
    setPts([]);
    setTyped('');
    setMeasure(null);
  }, [tool, levelId]);

  const toWorld = useCallback((sx: number, sy: number): Vec2 => {
    const v = viewRef.current;
    return { x: (sx - size.w / 2) / v.s + v.cx, y: (sy - size.h / 2) / v.s + v.cy };
  }, [size.w, size.h]);

  const toScreen = useCallback((q: Vec2) => ({
    x: (q.x - view.cx) * view.s + size.w / 2,
    y: (q.y - view.cy) * view.s + size.h / 2,
  }), [view, size.w, size.h]);

  const eventPos = (e: { clientX: number; clientY: number }) => {
    const r = svgRef.current!.getBoundingClientRect();
    return { sx: e.clientX - r.left, sy: e.clientY - r.top };
  };

  // ---- snapping ---------------------------------------------------------
  const snapPoint = useCallback((raw: Vec2, anchor: Vec2 | null, useOrtho: boolean, skip?: SnapSkip): Snap => {
    const tol = 10 / viewRef.current.s;
    const p = useStore.getState().project;
    let best: Snap | null = null;
    let bestD = tol;
    const consider = (q: Vec2, kind: SnapKind) => {
      const d = dist(q, raw);
      if (d < bestD) {
        bestD = d;
        best = { p: { ...q }, kind };
      }
    };
    if (prefs.snapObjects) {
      for (const e of Object.values(p.elements)) {
        if (e.levelId !== levelId || skip?.ids.has(e.id)) continue;
        if (e.type === 'wall') {
          consider(e.a, 'end');
          consider(e.b, 'end');
          consider(mid(e.a, e.b), 'mid');
        } else if (e.type === 'room' || e.type === 'slab' || e.type === 'pipe') e.points.forEach((q) => consider(q, 'end'));
        else if (e.type === 'fixture') consider(e.at, 'end');
      }
      p.site.boundary.forEach((q, i) => { if (i !== skip?.siteIndex) consider(q, 'end'); });
      ptsRef.current.forEach((q) => consider(q, 'end'));
      if (!best) {
        for (const w of levelWalls(p, levelId)) {
          if (skip?.ids.has(w.id)) continue;
          const c = closestOnSegment(raw, w.a, w.b);
          if (dist(c, raw) < bestD) {
            bestD = dist(c, raw);
            best = { p: c, kind: 'on' };
          }
        }
      }
    }
    let out: Snap = best ?? { p: raw, kind: 'none' };
    if (anchor && useOrtho && out.kind !== 'end') {
      const d = sub(out.p, anchor);
      const ang = Math.round(angleDeg(d) / 90) * 90;
      const L = Math.hypot(d.x, d.y);
      const step = prefs.snapGrid ? prefs.gridStep : 1;
      const Ls = Math.round(L / step) * step;
      const q = add(anchor, rotate({ x: Ls, y: 0 }, ang));
      out = { p: { x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10 }, kind: 'grid' };
    } else if (out.kind === 'none' && prefs.snapGrid) {
      const st = prefs.gridStep;
      out = { p: { x: Math.round(raw.x / st) * st, y: Math.round(raw.y / st) * st }, kind: 'grid' };
    }
    return out;
  }, [prefs.snapObjects, prefs.snapGrid, prefs.gridStep, levelId, ptsRef]);

  const orthoActive = prefs.ortho !== shift;

  // ---- finishing drafts --------------------------------------------------
  const finishDraft = useCallback(() => {
    const pts = ptsRef.current;
    const st = useStore.getState();
    if (tool === 'room' && opts.roomMode === 'draw' && pts.length >= 3) {
      const id = addRoomPolygon(pts);
      if (id) st.select([id]);
    } else if (tool === 'slab' && opts.slabMode === 'draw' && pts.length >= 3) {
      const id = addSlab(pts);
      if (id) st.select([id]);
    } else if (tool === 'pipe' && pts.length >= 2) {
      const id = addPipe(pts);
      if (id) st.select([id]);
    } else if (tool === 'site' && pts.length >= 3) {
      setSiteBoundary(pts);
      st.select(['site']);
      st.toast('Erf boundary set. Edge 1 is the street boundary; change edge types in Properties.', 'success');
    }
    setPts([]);
    setTyped('');
  }, [tool, opts.roomMode, opts.slabMode, ptsRef, setPts, setTyped]);

  const placePoint = useCallback((q: Vec2) => {
    const pts = ptsRef.current;
    const st = useStore.getState();
    switch (tool) {
      case 'wall': {
        if (pts.length) {
          const last = pts[pts.length - 1];
          if (dist(last, q) < 10) return;
          addWall(last, q);
          // closing the chain on its first point finishes it
          if (pts.length > 1 && dist(q, pts[0]) < 1) {
            setPts([]);
            return;
          }
        }
        setPts([...pts, q]);
        return;
      }
      case 'pipe': {
        if (pts.length && dist(pts[pts.length - 1], q) < 10) return;
        setPts([...pts, q]);
        return;
      }
      case 'room':
      case 'slab':
      case 'site': {
        if (pts.length >= 3 && dist(q, pts[0]) < 12 / viewRef.current.s) {
          finishDraft();
          return;
        }
        setPts([...pts, q]);
        return;
      }
      case 'dimension': {
        if (pts.length < 2) setPts([...pts, q]);
        else {
          const [a, b] = pts;
          const d = norm(sub(b, a));
          const n = { x: -d.y, y: d.x };
          const off = (q.x - a.x) * n.x + (q.y - a.y) * n.y;
          const id = addDimension(a, b, Math.round(off));
          if (id) st.select([id]);
          setPts([]);
        }
        return;
      }
      case 'roof': {
        if (!pts.length) setPts([q]);
        else {
          const a = pts[0];
          const box = { center: mid(a, q), length: Math.abs(q.x - a.x), span: Math.abs(q.y - a.y), rotation: 0 };
          if (box.length < 500 || box.span < 500) return;
          if (box.span > box.length) {
            [box.length, box.span] = [box.span, box.length];
            box.rotation = 90;
          }
          const id = addRoofFromBox(box);
          st.select([id]);
          setPts([]);
        }
        return;
      }
      case 'measure': {
        if (!pts.length || measure) {
          setMeasure(null);
          setPts([q]);
        } else {
          setMeasure([pts[0], q]);
          setPts([]);
        }
        return;
      }
      default:
        return;
    }
  }, [tool, ptsRef, setPts, finishDraft, measure]);

  // ---- keyboard ------------------------------------------------------------
  // The handler is registered once and reads the latest render's values from a ref, so keys pressed
  // straight after a mouse move never see a stale cursor (effects run only after paint).
  const latest = useRef({ tool, units, orthoActive, placePoint, finishDraft, measure });
  latest.current = { tool, units, orthoActive, placePoint, finishDraft, measure };
  useEffect(() => {
    const onKey = (e: KeyboardEvent): boolean => {
      const { tool, units, orthoActive, placePoint, finishDraft, measure } = latest.current;
      const pts = ptsRef.current;
      const typed = typedRef.current;
      const snap = snapRef.current;
      const drafting = pts.length > 0;
      if (e.key === 'Shift') {
        setShift(e.type === 'keydown');
        return false;
      }
      if (e.type !== 'keydown') return false;
      if (e.key === ' ' && !e.repeat) {
        spaceDown.current = true;
        return true;
      }
      if (e.key === 'Escape') {
        if (drag.current?.kind === 'move' || drag.current?.kind === 'handle') {
          useStore.getState().cancelTransient();
          drag.current = null;
          return true;
        }
        if (drafting || measure) {
          if (tool === 'room' || tool === 'slab' || tool === 'site' || tool === 'pipe') finishDraft();
          setPts([]);
          setTyped('');
          setMeasure(null);
          return true;
        }
        return false;
      }
      if (e.key === 'Enter' && drafting) {
        if (typed && (tool === 'wall' || tool === 'pipe')) {
          const L = parseLength(typed, units);
          setTyped('');
          if (L && L > 0) {
            const last = pts[pts.length - 1];
            const target = snap?.p ?? add(last, { x: 1000, y: 0 });
            let d = norm(sub(target, last));
            if (!d.x && !d.y) d = { x: 1, y: 0 };
            if (orthoActive) d = rotate({ x: 1, y: 0 }, Math.round(angleDeg(d) / 90) * 90);
            const q = add(last, { x: d.x * L, y: d.y * L });
            placePoint({ x: Math.round(q.x * 10) / 10, y: Math.round(q.y * 10) / 10 });
          }
          return true;
        }
        if (tool === 'wall') setPts([]);
        else finishDraft();
        return true;
      }
      if (drafting && (tool === 'wall' || tool === 'pipe') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        // digits start a typed length; unit letters and separators are accepted once it has started
        if (/^[0-9]$/.test(e.key) || (typed && /^[0-9.,'"/ mcftin]$/i.test(e.key))) {
          setTyped((t) => (t + e.key).slice(0, 24));
          return true;
        }
        if (e.key === 'Backspace' && typed) {
          setTyped((t) => t.slice(0, -1));
          return true;
        }
      }
      if (tool === 'select' && e.key.startsWith('Arrow')) {
        const st = useStore.getState();
        if (!st.selection.length) return false;
        const step = e.shiftKey ? 100 : 10;
        const d = { x: e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0, y: e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0 };
        st.update((dr) => {
          for (const id of st.selection) {
            const el = dr.elements[id];
            if (el && el.type !== 'door' && el.type !== 'window') dr.elements[id] = moved(el as ModelElement, d) as typeof el;
          }
        });
        return true;
      }
      return false;
    };
    const onUp = (e: KeyboardEvent) => {
      if (e.key === ' ') spaceDown.current = false;
      if (e.key === 'Shift') setShift(false);
    };
    editorKeyHandlers.add(onKey);
    window.addEventListener('keyup', onUp);
    return () => {
      editorKeyHandlers.delete(onKey);
      window.removeEventListener('keyup', onUp);
    };
  }, []);

  // ---- pointer handling ---------------------------------------------------
  const onWheel = (e: React.WheelEvent) => {
    const { sx, sy } = eventPos(e);
    const before = toWorld(sx, sy);
    const factor = Math.pow(1.0015, -e.deltaY);
    const s = Math.max(MIN_ZOOM, Math.min(3, view.s * factor));
    setView({ s, cx: before.x - (sx - size.w / 2) / s, cy: before.y - (sy - size.h / 2) / s });
  };

  const onPointerDown = (e: React.PointerEvent) => {
    const { sx, sy } = eventPos(e);
    svgRef.current?.setPointerCapture(e.pointerId);
    const st = useStore.getState();
    if (e.button === 1 || (e.button === 0 && (tool === 'pan' || spaceDown.current))) {
      drag.current = { kind: 'pan', sx, sy, view: { ...view } };
      return;
    }
    if (e.button !== 0) return;
    const world = toWorld(sx, sy);
    const anchor = ptsRef.current.length ? ptsRef.current[ptsRef.current.length - 1] : null;
    const sp = snapPoint(world, anchor, orthoActive);

    if (tool === 'select') {
      const handle = (e.target as Element).closest('[data-handle]');
      if (handle && st.selection.length === 1) {
        const index = Number(handle.getAttribute('data-handle'));
        const id = st.selection[0];
        const el = st.project.elements[id];
        const ptsH = handlesFor(st.project, id);
        const attached = el?.type === 'wall' ? attachedEnds(st.project, levelId, [ptsH[index]], new Set([id])) : [];
        st.beginTransient();
        drag.current = { kind: 'handle', id, index, base: st.project, attached };
        return;
      }
      // stack of elements under the cursor for click-cycling
      const stack = [...new Set(document.elementsFromPoint(e.clientX, e.clientY)
        .map((n) => (n as HTMLElement).getAttribute?.('data-id'))
        .filter((x): x is string => !!x))];
      let id = stack[0];
      const now = Date.now();
      const same = lastClick.current && Math.abs(lastClick.current.x - sx) < 3 && Math.abs(lastClick.current.y - sy) < 3;
      if (same && stack.length > 1 && st.selection.length === 1 && stack.includes(st.selection[0])) {
        id = stack[(stack.indexOf(st.selection[0]) + 1) % stack.length];
      }
      lastClick.current = { x: sx, y: sy, t: now };
      if (id) {
        if (e.shiftKey) st.select([id], 'toggle');
        else if (!st.selection.includes(id) || same) st.select([id]);
        const ids = e.shiftKey ? useStore.getState().selection : st.selection.includes(id) && !same ? st.selection : [id];
        if (ids.length && id !== 'site') {
          const base = useStore.getState().project;
          const wallIds = new Set(ids.filter((x) => base.elements[x]?.type === 'wall'));
          const endPts = [...wallIds].flatMap((x) => {
            const w = base.elements[x] as Wall;
            return [w.a, w.b];
          });
          st.beginTransient();
          drag.current = { kind: 'move', start: sp.p, ids, base, moved: false, sx, sy, attached: attachedEnds(base, levelId, endPts, wallIds) };
        }
      } else {
        if (!e.shiftKey) st.select([]);
        drag.current = { kind: 'marquee', sx, sy, x: sx, y: sy };
      }
      return;
    }

    const q = sp.p;
    switch (tool) {
      case 'door':
      case 'window': {
        const w = wallAt(st.project, levelId, world, 14, view.s);
        if (!w) {
          st.toast('Click on a wall to place it.', 'info');
          return;
        }
        const id = addOpening(tool, w, world);
        st.select([id]);
        return;
      }
      case 'room':
        if (opts.roomMode === 'auto') {
          const id = addRoomAuto(world);
          if (id) st.select([id]);
          else st.toast('No enclosed area here. Close the walls around the room, or switch the Room tool to Draw.', 'error');
          return;
        }
        placePoint(q);
        return;
      case 'slab':
        if (opts.slabMode === 'outline') {
          const outline = outlineAt(st.project, levelId, world);
          if (!outline) {
            st.toast('Click inside a closed ring of walls, or switch the Slab tool to Draw.', 'error');
            return;
          }
          const id = addSlab(outline);
          if (id) st.select([id]);
          return;
        }
        placePoint(q);
        return;
      case 'roof':
        if (opts.roofMode === 'auto') {
          const outline = outlineAt(st.project, levelId, world);
          if (!outline) {
            st.toast('Click inside a closed ring of walls, or switch the Roof tool to Draw.', 'error');
            return;
          }
          const id = addRoofFromBox(orientedBox(outline));
          st.select([id]);
          return;
        }
        placePoint(q);
        return;
      case 'column':
      case 'stair':
      case 'fixture':
      case 'label': {
        const id = addPoint(tool, q);
        st.select([id]);
        return;
      }
      default:
        placePoint(q);
    }
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const { sx, sy } = eventPos(e);
    const world = toWorld(sx, sy);
    const dr = drag.current;
    const st = useStore.getState();
    if (dr?.kind === 'pan') {
      setView({ ...dr.view, cx: dr.view.cx - (sx - dr.sx) / dr.view.s, cy: dr.view.cy - (sy - dr.sy) / dr.view.s });
      return;
    }
    if (dr?.kind === 'marquee') {
      dr.x = sx;
      dr.y = sy;
      setMarquee({ x0: dr.sx, y0: dr.sy, x1: sx, y1: sy });
      return;
    }
    const cur = ptsRef.current;
    const anchor = dr?.kind === 'move' ? null : cur.length ? cur[cur.length - 1] : null;
    const skip = dragSkip(dr);
    const sp = snapPoint(world, anchor, orthoActive, skip);
    setSnap(sp);
    st.setCursor(sp.p);

    if (dr?.kind === 'move') {
      if (!dr.moved && Math.hypot(sx - dr.sx, sy - dr.sy) < 4) return;
      dr.moved = true;
      let d = sub(sp.p, dr.start);
      if (orthoActive) d = Math.abs(d.x) > Math.abs(d.y) ? { x: d.x, y: 0 } : { x: 0, y: d.y };
      const base = dr.base;
      // a single opening slides along its wall
      if (dr.ids.length === 1 && (base.elements[dr.ids[0]]?.type === 'door' || base.elements[dr.ids[0]]?.type === 'window')) {
        const op = base.elements[dr.ids[0]] as Extract<ModelElement, { type: 'door' | 'window' }>;
        const w = base.elements[op.wallId] as Wall;
        if (!w) return;
        const { offset } = openingPlacement(w, world, op.width);
        st.update((dd) => {
          const o = dd.elements[op.id];
          if (o && (o.type === 'door' || o.type === 'window')) o.offset = clampOpeningOffset(w, op.width, offset);
        });
        return;
      }
      st.update((dd) => {
        for (const id of dr.ids) {
          const el = base.elements[id];
          if (!el || el.type === 'door' || el.type === 'window') continue;
          dd.elements[id] = moved(el, d) as typeof dd.elements[string];
        }
        for (const at of dr.attached) {
          const w = base.elements[at.id] as Wall;
          const t = dd.elements[at.id] as Wall;
          t[at.end] = { x: w[at.end].x + d.x, y: w[at.end].y + d.y };
        }
      });
      return;
    }
    if (dr?.kind === 'handle') {
      const q = snapPoint(world, null, false, skip).p;
      const base = dr.base;
      st.update((dd) => {
        if (dr.id === 'site') {
          dd.site.boundary[dr.index] = q;
          return;
        }
        const el = dd.elements[dr.id];
        const be = base.elements[dr.id];
        if (!el || !be) return;
        if (el.type === 'wall' && be.type === 'wall') {
          const end = dr.index === 0 ? 'a' : 'b';
          el[end] = q;
          for (const at of dr.attached) (dd.elements[at.id] as Wall)[at.end] = q;
        } else if (el.type === 'dimension') {
          if (dr.index === 0) el.a = q;
          else el.b = q;
        } else if (el.type === 'room' || el.type === 'slab' || el.type === 'pipe') {
          el.points[dr.index] = q;
        } else if (el.type === 'roof' && be.type === 'roof') {
          const local = rotate(sub(q, be.center), -be.rotation);
          el.length = Math.max(1000, Math.round(Math.abs(local.x) * 2));
          el.span = Math.max(1000, Math.round(Math.abs(local.y) * 2));
        }
      });
    }
  };

  const onPointerUp = (e: React.PointerEvent) => {
    const dr = drag.current;
    drag.current = null;
    const st = useStore.getState();
    svgRef.current?.releasePointerCapture?.(e.pointerId);
    if (!dr) return;
    if (dr.kind === 'move' || dr.kind === 'handle') {
      st.commitTransient();
      return;
    }
    if (dr.kind === 'marquee') {
      setMarquee(null);
      const a = toWorld(Math.min(dr.sx, dr.x), Math.min(dr.sy, dr.y));
      const b = toWorld(Math.max(dr.sx, dr.x), Math.max(dr.sy, dr.y));
      if (Math.abs(dr.x - dr.sx) < 4 && Math.abs(dr.y - dr.sy) < 4) return;
      const crossing = dr.x < dr.sx;
      const ids: Id[] = [];
      for (const el of Object.values(st.project.elements)) {
        if (el.levelId !== levelId) continue;
        const eb = elementBounds(st.project, el.id);
        if (!eb) continue;
        const inside = eb.minX >= a.x && eb.maxX <= b.x && eb.minY >= a.y && eb.maxY <= b.y;
        const overlap = eb.maxX >= a.x && eb.minX <= b.x && eb.maxY >= a.y && eb.minY <= b.y;
        if (crossing ? overlap : inside) ids.push(el.id);
      }
      st.select(ids, e.shiftKey ? 'add' : 'replace');
    }
  };

  const onDoubleClick = () => {
    if (tool === 'wall') setPts([]);
    else if (ptsRef.current.length) finishDraft();
  };

  // ---- draft preview -------------------------------------------------------
  const cursorP = snap?.p ?? null;
  const preview: React.ReactNode[] = [];
  const overlayText: { at: Vec2; text: string; cls: string }[] = [];
  const st = useStore.getState();
  if (cursorP && (tool === 'wall') && pts.length) {
    const last = pts[pts.length - 1];
    const temp = newWall(levelId, last, cursorP, wallOptions(opts));
    const d = norm(sub(cursorP, last));
    const n = { x: -d.y, y: d.x };
    const h = temp.thickness / 2;
    const poly = [add(last, { x: n.x * h, y: n.y * h }), add(cursorP, { x: n.x * h, y: n.y * h }), add(cursorP, { x: -n.x * h, y: -n.y * h }), add(last, { x: -n.x * h, y: -n.y * h })];
    preview.push(<polygon key="wp" points={svgPoints(poly)} className="draft-wall" vectorEffect="non-scaling-stroke" />);
    overlayText.push({ at: mid(last, cursorP), text: `${fmtLength(dist(last, cursorP), units)}  ${fmtNumber(((angleDeg(sub(cursorP, last)) % 360) + 360) % 360, 0)}°`, cls: 'draft-label' });
  }
  if (cursorP && pts.length && ['room', 'slab', 'site', 'pipe', 'measure'].includes(tool)) {
    const all = [...pts, cursorP];
    preview.push(<polyline key="pl" points={svgPoints(tool === 'pipe' || tool === 'measure' ? all : [...all, pts[0]])} className={`draft-line${tool === 'pipe' ? ` pipe-${opts.pipeKind}` : ''}`} vectorEffect="non-scaling-stroke" />);
    const last = pts[pts.length - 1];
    overlayText.push({ at: mid(last, cursorP), text: fmtLength(dist(last, cursorP), units), cls: 'draft-label' });
  }
  if (measure) {
    preview.push(<polyline key="ms" points={svgPoints(measure)} className="draft-line measure" vectorEffect="non-scaling-stroke" />);
    overlayText.push({ at: mid(measure[0], measure[1]), text: `${fmtLength(dist(measure[0], measure[1]), units)} (${fmtLength(dist(measure[0], measure[1]), units, { metres: true })})`, cls: 'draft-label strong' });
  }
  if (cursorP && tool === 'dimension' && pts.length) {
    const a = pts[0];
    const b = pts.length > 1 ? pts[1] : cursorP;
    let off = 0;
    if (pts.length > 1) {
      const d = norm(sub(b, a));
      off = (cursorP.x - a.x) * -d.y + (cursorP.y - a.y) * d.x;
    }
    for (const [i, pr] of dimensionPrims({ id: '', type: 'dimension', levelId, name: '', a, b, offset: off }, units, 'dim').entries()) {
      if (pr.t === 'poly') preview.push(<polyline key={`dm${i}`} points={svgPoints(pr.pts)} className="draft-line" vectorEffect="non-scaling-stroke" />);
      if (pr.t === 'text') overlayText.push({ at: pr.at, text: pr.text, cls: 'draft-label' });
    }
  }
  if (cursorP && tool === 'roof' && opts.roofMode === 'draw' && pts.length) {
    const a = pts[0];
    preview.push(<polygon key="rf" points={svgPoints([a, { x: cursorP.x, y: a.y }, cursorP, { x: a.x, y: cursorP.y }])} className="draft-line" vectorEffect="non-scaling-stroke" />);
  }
  if (snap && (tool === 'door' || tool === 'window')) {
    const raw = snap.p;
    const w = wallAt(st.project, levelId, raw, 14, view.s);
    if (w) {
      const width = tool === 'door' ? opts.doorWidth : opts.windowWidth;
      const { offset } = openingPlacement(w, raw, width);
      const op = newOpening(tool, w.id, levelId, offset, { width });
      const d = norm(sub(w.b, w.a));
      const c = add(w.a, { x: d.x * op.offset, y: d.y * op.offset });
      const n = { x: -d.y, y: d.x };
      const hw = width / 2;
      const ht = w.thickness / 2 + 40;
      const poly = [
        { x: c.x - d.x * hw + n.x * ht, y: c.y - d.y * hw + n.y * ht }, { x: c.x + d.x * hw + n.x * ht, y: c.y + d.y * hw + n.y * ht },
        { x: c.x + d.x * hw - n.x * ht, y: c.y + d.y * hw - n.y * ht }, { x: c.x - d.x * hw - n.x * ht, y: c.y - d.y * hw - n.y * ht },
      ];
      preview.push(<polygon key="op" points={svgPoints(poly)} className="draft-opening" vectorEffect="non-scaling-stroke" />);
      overlayText.push({ at: add(c, { x: n.x * (ht + 300), y: n.y * (ht + 300) }), text: `${fmtLength(op.offset - hw, units)} | ${fmtLength(dist(w.a, w.b) - op.offset - hw, units)}`, cls: 'draft-label' });
    }
  }

  // selection handles and wall lengths
  const handles = selection.length === 1 && tool === 'select' ? handlesFor(project, selection[0]) : [];
  for (const id of selection) {
    const el = project.elements[id];
    if (el?.type === 'wall') overlayText.push({ at: add(mid(el.a, el.b), { x: 0, y: 0 }), text: fmtLength(dist(el.a, el.b), units), cls: 'sel-label' });
  }

  // texts from the plan (screen-space for legibility)
  const texts = plan.prims.filter((pr): pr is Extract<Prim, { t: 'text' }> => pr.t === 'text');
  const showSmall = view.s > 0.025;

  const cursorCls = tool === 'pan' || spaceDown.current ? 'cur-grab' : tool === 'select' ? 'cur-default' : 'cur-cross';
  const snapScreen = snap && tool !== 'select' && tool !== 'pan' ? toScreen(snap.p) : null;

  // scale bar
  const barTargets = [500, 1000, 2000, 5000, 10000, 20000, 50000, 100000, 200000, 500000, 1000000];
  const barMm = barTargets.find((b) => b * view.s >= 80) ?? 1000000;

  return (
    <div className="editor2d" ref={wrapRef} data-testid="editor2d">
      <svg
        ref={svgRef}
        className={`plan-svg ${cursorCls}`}
        width={size.w}
        height={size.h}
        onWheel={onWheel}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerLeave={() => { setSnap(null); useStore.getState().setCursor(null); }}
        onDoubleClick={onDoubleClick}
        onContextMenu={(e) => e.preventDefault()}
      >
        <g transform={`matrix(${view.s},0,0,${view.s},${size.w / 2 - view.cx * view.s},${size.h / 2 - view.cy * view.s})`}>
          {prefs.gridVisible && <Grid view={view} w={size.w} h={size.h} step={prefs.gridStep} />}
          <PlanLayer prims={plan.prims} selection={selSet} />
          {preview}
        </g>
        <g className="overlay">
          {texts.map((t, i) => {
            if (!showSmall && (t.cls.startsWith('tag') || t.cls.startsWith('pipe-text') || t.cls.startsWith('fx-text') || t.cls === 'site-text')) return null;
            const sp = toScreen(t.at);
            if (sp.x < -100 || sp.y < -50 || sp.x > size.w + 100 || sp.y > size.h + 50) return null;
            let fxSize = t.cls === 'fx-text' ? Math.min(12, t.size * 100 * view.s) : 0;
            if (t.cls === 'fx-text' && fxSize < 6) return null;
            if (t.maxW) {
              // shrink room names to fit the room; hide when the room is too small on screen
              const avail = t.maxW * view.s - 6;
              const need = Math.max(t.text.length, (t.sub ?? '').length) * 7;
              if (avail < 28) return null;
              if (need > avail) fxSize = Math.max(8, (12 * avail) / need);
            }
            const sel = t.id && selSet.has(t.id) ? ' sel' : '';
            return (
              <text key={i} x={sp.x} y={sp.y} className={`t-${t.cls.split(' ')[0]}${sel}`} textAnchor={t.anchor ?? 'middle'}
                transform={t.angle ? `rotate(${t.angle} ${sp.x} ${sp.y})` : undefined} style={fxSize ? { fontSize: fxSize } : undefined}>
                {t.text}
                {t.sub && <tspan x={sp.x} dy="1.25em" className="t-sub" style={fxSize ? { fontSize: fxSize * 0.9 } : undefined}>{t.sub}</tspan>}
              </text>
            );
          })}
          {overlayText.map((t, i) => {
            const sp = toScreen(t.at);
            return <text key={`o${i}`} x={sp.x} y={sp.y - 8} className={t.cls} textAnchor="middle">{t.text}</text>;
          })}
          {handles.map((h, i) => {
            const sp = toScreen(h);
            return <rect key={`h${i}`} data-handle={i} x={sp.x - 5} y={sp.y - 5} width={10} height={10} className="handle" />;
          })}
          {snapScreen && (
            snap!.kind === 'end' ? <rect x={snapScreen.x - 6} y={snapScreen.y - 6} width={12} height={12} className="snap snap-end" />
              : snap!.kind === 'mid' ? <polygon points={`${snapScreen.x},${snapScreen.y - 7} ${snapScreen.x + 7},${snapScreen.y + 5} ${snapScreen.x - 7},${snapScreen.y + 5}`} className="snap snap-mid" />
                : snap!.kind === 'on' ? <circle cx={snapScreen.x} cy={snapScreen.y} r={6} className="snap snap-on" />
                  : <path d={`M${snapScreen.x - 7} ${snapScreen.y}H${snapScreen.x + 7}M${snapScreen.x} ${snapScreen.y - 7}V${snapScreen.y + 7}`} className="snap snap-grid" />
          )}
          {marquee && (
            <rect x={Math.min(marquee.x0, marquee.x1)} y={Math.min(marquee.y0, marquee.y1)} width={Math.abs(marquee.x1 - marquee.x0)}
              height={Math.abs(marquee.y1 - marquee.y0)} className={marquee.x1 < marquee.x0 ? 'marquee crossing' : 'marquee'} />
          )}
          {/* north arrow */}
          <g transform={`translate(${size.w - 44} 46) rotate(${project.site.northAngle})`} className="north">
            <circle r={20} />
            <path d="M0 -17 L7 8 L0 3 L-7 8 Z" />
            <text y={-24} textAnchor="middle" transform={`rotate(${-project.site.northAngle} 0 -28)`}>N</text>
          </g>
          {/* scale bar */}
          <g transform={`translate(16 ${size.h - 18})`} className="scalebar">
            <rect width={barMm * view.s} height={5} />
            <rect width={(barMm * view.s) / 2} height={5} className="alt" />
            <text x={barMm * view.s + 6} y={6}>{fmtLength(barMm, units, { metres: true, decimals: barMm < 1000 ? 1 : 0 })}</text>
          </g>
        </g>
      </svg>
      {typed && snap && (
        <div className="typed-length" style={{ left: toScreen(snap.p).x + 16, top: toScreen(snap.p).y + 16 }}>
          {typed}<span className="hint"> ↵</span>
        </div>
      )}
      <div className="editor-hint">{HINTS[tool]}</div>
      <div className="editor-zoom">
        <button className="icon-btn" title="Zoom to fit (F)" onClick={fitAll}>⤢</button>
        <button className="icon-btn" title="Zoom in" onClick={() => setView((v) => ({ ...v, s: Math.min(3, v.s * 1.25) }))}>+</button>
        <button className="icon-btn" title="Zoom out" onClick={() => setView((v) => ({ ...v, s: Math.max(MIN_ZOOM, v.s / 1.25) }))}>−</button>
      </div>
    </div>
  );
}

