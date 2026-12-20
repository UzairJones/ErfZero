// Application state: the project with undo/redo, selection, tools, view and preferences.
import { create } from 'zustand';
import { produce, type Draft } from 'immer';
import type {
  DoorKind, Element, FixtureKind, Id, PipeKind, Project, RoofShape, RoomUsage, Vec2, WindowKind,
} from '../model/types';
import { createBlankProject, uid } from '../model/project';
import { erf } from '../bridge';

export type Tab = 'design' | 'materials' | 'assemblies' | 'boq' | 'compliance' | 'plans' | 'project' | 'guides' | 'settings';
export type ViewMode = '2d' | '3d' | 'split';
export type ToolId =
  | 'select' | 'pan' | 'wall' | 'room' | 'door' | 'window' | 'slab' | 'roof' | 'column' | 'stair' | 'fixture'
  | 'pipe' | 'dimension' | 'label' | 'site' | 'measure';

export interface ToolOptions {
  wallPreset: 'external' | 'internal';
  wallExtAssembly: string;
  wallIntAssembly: string;
  wallExtThickness: number;
  wallIntThickness: number;
  wallHeight: number;
  doorWidth: number;
  doorHeight: number;
  doorKind: DoorKind;
  doorMaterial: string | null;
  windowWidth: number;
  windowHeight: number;
  windowSill: number;
  windowKind: WindowKind;
  windowMaterial: string | null;
  roomUsage: RoomUsage;
  roomMode: 'auto' | 'draw';
  slabMode: 'outline' | 'draw';
  slabAssembly: string;
  roofMode: 'auto' | 'draw';
  roofShape: RoofShape;
  roofPitch: number;
  roofOverhang: number;
  roofAssembly: string;
  fixtureKind: FixtureKind;
  pipeKind: PipeKind;
  labelText: string;
}

export type Quality = 'high' | 'balanced' | 'battery';

export interface Prefs {
  theme: 'light' | 'dark' | 'system';
  quality: Quality;
  gridVisible: boolean;
  snapGrid: boolean;
  snapObjects: boolean;
  ortho: boolean;
  gridStep: number;
  showUnderlay: boolean;
  showRoofIn2D: boolean;
  showRoof3D: boolean;
  autosaveMinutes: number;
  firstRunDone: boolean;
}

export const DEFAULT_PREFS: Prefs = {
  theme: 'system',
  quality: 'balanced',
  gridVisible: true,
  snapGrid: true,
  snapObjects: true,
  ortho: false,
  gridStep: 50,
  showUnderlay: true,
  showRoofIn2D: true,
  showRoof3D: true,
  autosaveMinutes: 2,
  firstRunDone: false,
};

export const DEFAULT_TOOL_OPTIONS: ToolOptions = {
  wallPreset: 'external',
  wallExtAssembly: 'wa-230-plastered',
  wallIntAssembly: 'wa-110-internal',
  wallExtThickness: 230,
  wallIntThickness: 110,
  wallHeight: 2700,
  doorWidth: 900,
  doorHeight: 2100,
  doorKind: 'hinged',
  doorMaterial: 'door-int',
  windowWidth: 1200,
  windowHeight: 1200,
  windowSill: 900,
  windowKind: 'casement',
  windowMaterial: 'window-steel',
  roomUsage: 'bedroom',
  roomMode: 'auto',
  slabMode: 'outline',
  slabAssembly: 'fa-bed-tiled',
  roofMode: 'auto',
  roofShape: 'hip',
  roofPitch: 30,
  roofOverhang: 600,
  roofAssembly: 'ra-concrete-tile',
  fixtureKind: 'light',
  pipeKind: 'soil',
  labelText: 'Label',
};

export interface Toast {
  id: number;
  text: string;
  kind: 'info' | 'success' | 'error';
}

export type DialogId = 'new' | 'about' | 'shortcuts' | 'system' | null;

interface State {
  project: Project;
  filePath: string | null;
  dirty: boolean;
  past: Project[];
  future: Project[];
  /** Snapshot taken when a drag starts; history is pushed once when the drag ends. */
  transientBase: Project | null;
  selection: Id[];
  activeLevelId: Id;
  tool: ToolId;
  toolOptions: ToolOptions;
  view: ViewMode;
  tab: Tab;
  prefs: Prefs;
  toasts: Toast[];
  dialog: DialogId;
  recovery: { content: string; savedAt: string } | null;
  clipboard: Element[] | null;
  /** Ask the editors to frame these elements. */
  focus: { ids: Id[]; n: number } | null;
  /** Cursor position in plan (mm), for the status bar. */
  cursor: Vec2 | null;
  guidePage: string;
  version: number;

  loadProject(p: Project, filePath?: string | null): void;
  update(fn: (d: Draft<Project>) => void): void;
  beginTransient(): void;
  commitTransient(): void;
  cancelTransient(): void;
  undo(): void;
  redo(): void;
  select(ids: Id[], mode?: 'replace' | 'add' | 'toggle'): void;
  setTool(t: ToolId): void;
  setToolOptions(o: Partial<ToolOptions>): void;
  setView(v: ViewMode): void;
  setTab(t: Tab): void;
  setPrefs(p: Partial<Prefs>): void;
  setActiveLevel(id: Id): void;
  setDialog(d: DialogId): void;
  setRecovery(r: State['recovery']): void;
  toast(text: string, kind?: Toast['kind']): void;
  dismissToast(id: number): void;
  markSaved(filePath: string | null): void;
  deleteSelection(): void;
  copySelection(): void;
  paste(offset?: Vec2): void;
  duplicateSelection(): void;
  focusOn(ids: Id[]): void;
  setCursor(p: Vec2 | null): void;
  openGuide(page: string): void;
}

const HISTORY = 200;
let toastId = 0;

function initialProject(): Project {
  return createBlankProject();
}

/** Elements that depend on others (openings on walls) are removed with them. */
function withDependents(p: Project, ids: Id[]): Set<Id> {
  const set = new Set(ids);
  for (const e of Object.values(p.elements)) {
    if ((e.type === 'door' || e.type === 'window') && set.has(e.wallId)) set.add(e.id);
  }
  return set;
}

function cloneElements(p: Project, ids: Id[]): Element[] {
  const set = withDependents(p, ids);
  return [...set].map((id) => p.elements[id]).filter(Boolean).map((e) => structuredClone(e));
}

function moveElement(e: Element, d: Vec2): Element {
  const mv = (pt: Vec2) => ({ x: pt.x + d.x, y: pt.y + d.y });
  switch (e.type) {
    case 'wall': return { ...e, a: mv(e.a), b: mv(e.b) };
    case 'room': case 'slab': case 'pipe': return { ...e, points: e.points.map(mv) };
    case 'roof': return { ...e, center: mv(e.center) };
    case 'column': case 'stair': case 'fixture': case 'label': return { ...e, at: mv(e.at) };
    case 'dimension': return { ...e, a: mv(e.a), b: mv(e.b) };
    default: return e;
  }
}

function insertCopies(p: Project, items: Element[], levelId: Id, offset: Vec2): { project: Project; ids: Id[] } {
  const idMap = new Map<Id, Id>();
  for (const e of items) idMap.set(e.id, uid(e.type.slice(0, 3)));
  const ids: Id[] = [];
  const project = produce(p, (d) => {
    for (const e of items) {
      if ((e.type === 'door' || e.type === 'window') && !idMap.has(e.wallId)) continue;
      const moved = moveElement(e, offset) as Element;
      const copy = { ...moved, id: idMap.get(e.id)!, levelId } as Element;
      if (copy.type === 'door' || copy.type === 'window') copy.wallId = idMap.get(copy.wallId)!;
      d.elements[copy.id] = copy as Draft<Element>;
      ids.push(copy.id);
    }
  });
  return { project, ids };
}

export const useStore = create<State>((set, get) => {
  const p0 = initialProject();
  return {
    project: p0,
    filePath: null,
    dirty: false,
    past: [],
    future: [],
    transientBase: null,
    selection: [],
    activeLevelId: p0.levels[0].id,
    tool: 'select',
    toolOptions: { ...DEFAULT_TOOL_OPTIONS },
    view: '2d',
    tab: 'design',
    prefs: { ...DEFAULT_PREFS },
    toasts: [],
    dialog: null,
    recovery: null,
    clipboard: null,
    focus: null,
    cursor: null,
    guidePage: 'index',
    version: 0,

    loadProject: (p, filePath = null) =>
      set((s) => ({
        project: p,
        filePath,
        dirty: false,
        past: [],
        future: [],
        transientBase: null,
        selection: [],
        activeLevelId: [...p.levels].sort((a, b) => a.elevation - b.elevation)[0]?.id ?? p.levels[0].id,
        tool: 'select',
        focus: { ids: [], n: (s.focus?.n ?? 0) + 1 },
        version: s.version + 1,
      })),

    update: (fn) =>
      set((s) => {
        const next = produce(s.project, fn);
        if (next === s.project) return {};
        if (s.transientBase) return { project: next, dirty: true };
        return { project: next, past: [...s.past.slice(-(HISTORY - 1)), s.project], future: [], dirty: true };
      }),

    beginTransient: () => set((s) => (s.transientBase ? {} : { transientBase: s.project })),
    commitTransient: () =>
      set((s) => {
        if (!s.transientBase) return {};
        if (s.transientBase === s.project) return { transientBase: null };
        return { transientBase: null, past: [...s.past.slice(-(HISTORY - 1)), s.transientBase], future: [] };
      }),
    cancelTransient: () => set((s) => (s.transientBase ? { project: s.transientBase, transientBase: null } : {})),

    undo: () =>
      set((s) => {
        if (s.transientBase || !s.past.length) return {};
        const prev = s.past[s.past.length - 1];
        return {
          project: prev,
          past: s.past.slice(0, -1),
          future: [s.project, ...s.future].slice(0, HISTORY),
          selection: s.selection.filter((id) => prev.elements[id]),
          dirty: true,
          activeLevelId: prev.levels.some((l) => l.id === s.activeLevelId) ? s.activeLevelId : prev.levels[0].id,
        };
      }),
    redo: () =>
      set((s) => {
        if (s.transientBase || !s.future.length) return {};
        const next = s.future[0];
        return {
          project: next,
          past: [...s.past, s.project].slice(-HISTORY),
          future: s.future.slice(1),
          selection: s.selection.filter((id) => next.elements[id]),
          dirty: true,
          activeLevelId: next.levels.some((l) => l.id === s.activeLevelId) ? s.activeLevelId : next.levels[0].id,
        };
      }),

    select: (ids, mode = 'replace') =>
      set((s) => {
        if (mode === 'replace') return { selection: [...new Set(ids)] };
        if (mode === 'add') return { selection: [...new Set([...s.selection, ...ids])] };
        const cur = new Set(s.selection);
        for (const id of ids) {
          if (cur.has(id)) cur.delete(id);
          else cur.add(id);
        }
        return { selection: [...cur] };
      }),

    setTool: (t) => set({ tool: t }),
    setToolOptions: (o) => set((s) => ({ toolOptions: { ...s.toolOptions, ...o } })),
    setView: (v) => set({ view: v }),
    setTab: (t) => set({ tab: t }),
    setPrefs: (p) => {
      set((s) => ({ prefs: { ...s.prefs, ...p } }));
      void erf.storeSet('prefs', get().prefs);
    },
    setActiveLevel: (id) => set({ activeLevelId: id, selection: [] }),
    setDialog: (d) => set({ dialog: d }),
    setRecovery: (r) => set({ recovery: r }),
    toast: (text, kind = 'info') => {
      const id = ++toastId;
      set((s) => ({ toasts: [...s.toasts.slice(-3), { id, text, kind }] }));
      setTimeout(() => get().dismissToast(id), kind === 'error' ? 7000 : 3500);
    },
    dismissToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
    markSaved: (filePath) => set({ filePath, dirty: false }),

    deleteSelection: () => {
      const { selection, project } = get();
      if (!selection.length) return;
      const ids = withDependents(project, selection);
      get().update((d) => {
        for (const id of ids) delete d.elements[id];
      });
      set({ selection: [] });
    },
    copySelection: () => {
      const { selection, project } = get();
      if (!selection.length) return;
      set({ clipboard: cloneElements(project, selection) });
    },
    paste: (offset = { x: 500, y: 500 }) => {
      const { clipboard, project, activeLevelId, past } = get();
      if (!clipboard?.length) return;
      const { project: next, ids } = insertCopies(project, clipboard, activeLevelId, offset);
      set({ project: next, past: [...past.slice(-(HISTORY - 1)), project], future: [], dirty: true, selection: ids });
    },
    duplicateSelection: () => {
      const { selection, project, past, activeLevelId } = get();
      if (!selection.length) return;
      const items = cloneElements(project, selection);
      const { project: next, ids } = insertCopies(project, items, activeLevelId, { x: 500, y: 500 });
      set({ project: next, past: [...past.slice(-(HISTORY - 1)), project], future: [], dirty: true, selection: ids });
    },
    focusOn: (ids) => set((s) => ({ focus: { ids, n: (s.focus?.n ?? 0) + 1 } })),
    setCursor: (p) => set({ cursor: p }),
    openGuide: (page) => set({ guidePage: page, tab: 'guides' }),
  };
});

/** The project as of the last finished edit (ignores in-progress drags) for heavy calculations. */
export function useCommittedProject(): Project {
  return useStore((s) => s.transientBase ?? s.project);
}
