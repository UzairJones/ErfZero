// ErfZero application shell: top bar, tabs, menu commands, shortcuts, theme, autosave.
import { useEffect, useRef } from 'react';
import { useStore, DEFAULT_PREFS, type Prefs, type Tab } from './state/store';
import { DesignTab, TOOL_KEYS } from './ui/DesignTab';
import { ErrorBoundary } from './ui/ErrorBoundary';
import { MaterialsTab } from './ui/MaterialsTab';
import { AssembliesTab } from './ui/AssembliesTab';
import { BoqTab } from './ui/BoqTab';
import { ComplianceTab } from './ui/ComplianceTab';
import { PlansTab } from './ui/PlansTab';
import { ProjectTab } from './ui/ProjectTab';
import { SettingsTab } from './ui/SettingsTab';
import { GuidesTab } from './ui/GuidesTab';
import { Dialogs } from './ui/Dialogs';
import { PromptHost } from './ui/prompt';
import { Icon, Logo } from './ui/icons';
import { editorKeyHandlers } from './editor2d/Editor2D';
import { erf } from './bridge';
import { serializeProject } from './model/project';
import { createFromTemplate } from './model/templates';
import { exportCsv, exportDxf, exportGlb, exportPdfSet, loadFromText, openProject, saveProject } from './ui/fileActions';
import { getCompliance } from './state/derived';
import { computeBoq, computeTakeoff } from './materials/boq';
import { runCompliance } from './compliance/rules';
import type { Element } from './model/types';
import { rotate } from './geometry/geom';

const TABS: { id: Tab; label: string }[] = [
  { id: 'design', label: 'Design' },
  { id: 'materials', label: 'Materials' },
  { id: 'assemblies', label: 'Assemblies' },
  { id: 'boq', label: 'Quantities & cost' },
  { id: 'compliance', label: 'Plan checks' },
  { id: 'plans', label: 'Plans & export' },
  { id: 'project', label: 'Project' },
  { id: 'guides', label: 'Guides' },
];

function rotateSelection(deg: number) {
  const st = useStore.getState();
  if (!st.selection.length) return;
  st.update((d) => {
    for (const id of st.selection) {
      const e = d.elements[id] as Element | undefined;
      if (!e) continue;
      if (e.type === 'fixture' || e.type === 'column' || e.type === 'stair') e.rotation = (e.rotation + deg) % 360;
      if (e.type === 'roof') e.rotation = (e.rotation + deg) % 360;
      if (e.type === 'wall') {
        const c = { x: (e.a.x + e.b.x) / 2, y: (e.a.y + e.b.y) / 2 };
        e.a = rotate(e.a, deg, c);
        e.b = rotate(e.b, deg, c);
      }
    }
  });
}

export function runCommand(cmd: string) {
  const st = useStore.getState();
  switch (cmd) {
    case 'new': st.setDialog('new'); break;
    case 'open': void openProject(); break;
    case 'save': void saveProject(false); break;
    case 'save-as': void saveProject(true); break;
    case 'save-and-close':
      void saveProject(false).then((ok) => { if (ok) void erf.closeNow(); });
      break;
    case 'export-pdf': void exportPdfSet(); break;
    case 'export-dxf': void exportDxf(); break;
    case 'export-csv': void exportCsv(); break;
    case 'export-glb': void exportGlb(); break;
    case 'project-details': st.setTab('project'); break;
    case 'settings': st.setTab('settings'); break;
    case 'undo': st.undo(); break;
    case 'redo': st.redo(); break;
    case 'copy': st.copySelection(); break;
    case 'paste': st.paste(); break;
    case 'duplicate': st.duplicateSelection(); break;
    case 'delete': st.deleteSelection(); break;
    case 'select-all':
      st.select(Object.values(st.project.elements).filter((e) => e.levelId === st.activeLevelId).map((e) => e.id));
      break;
    case 'view-2d': st.setView('2d'); st.setTab('design'); break;
    case 'view-3d': st.setView('3d'); st.setTab('design'); break;
    case 'view-split': st.setView('split'); st.setTab('design'); break;
    case 'zoom-fit': st.focusOn([]); break;
    case 'toggle-grid': st.setPrefs({ gridVisible: !st.prefs.gridVisible }); break;
    case 'toggle-theme': {
      const dark = document.documentElement.classList.contains('dark');
      st.setPrefs({ theme: dark ? 'light' : 'dark' });
      break;
    }
    case 'help-guides': st.openGuide('index'); break;
    case 'help-shortcuts': st.setDialog('shortcuts'); break;
    case 'help-system': st.setDialog('system'); break;
    case 'help-about': st.setDialog('about'); break;
    default: break;
  }
}

function isTyping(e: KeyboardEvent): boolean {
  const t = e.target as HTMLElement | null;
  if (!t) return false;
  const tag = t.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || t.isContentEditable;
}

function TopBar() {
  const tab = useStore((s) => s.tab);
  const setTab = useStore((s) => s.setTab);
  const project = useStore((s) => s.project);
  const committed = useStore((s) => s.transientBase ?? s.project);
  const dirty = useStore((s) => s.dirty);
  const past = useStore((s) => s.past.length);
  const future = useStore((s) => s.future.length);
  const update = useStore((s) => s.update);
  const comp = getCompliance(committed);
  return (
    <header className="topbar">
      <div className="brand" title="ErfZero: design, model and cost your home, from erf to keys">
        <Logo size={28} />
        <span className="brand-name">ErfZero</span>
      </div>
      <div className="file-btns">
        <button className="icon-btn" title="New (Ctrl+N)" onClick={() => runCommand('new')}><Icon name="new" /></button>
        <button className="icon-btn" title="Open (Ctrl+O)" onClick={() => runCommand('open')}><Icon name="open" /></button>
        <button className="icon-btn" title="Save (Ctrl+S)" onClick={() => runCommand('save')} data-testid="save"><Icon name="save" />{dirty && <span className="dot" />}</button>
        <span className="sep" />
        <button className="icon-btn" title="Undo (Ctrl+Z)" disabled={!past} onClick={() => runCommand('undo')}><Icon name="undo" /></button>
        <button className="icon-btn" title="Redo (Ctrl+Y)" disabled={!future} onClick={() => runCommand('redo')}><Icon name="redo" /></button>
      </div>
      <nav className="tabs" role="tablist">
        {TABS.map((t) => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} className={`tab${tab === t.id ? ' active' : ''}`} onClick={() => setTab(t.id)} data-tab={t.id}>
            {t.label}
            {t.id === 'compliance' && comp.errors > 0 && <span className="tab-badge">{comp.errors}</span>}
          </button>
        ))}
      </nav>
      <div className="top-right">
        <div className="seg small" title="Units">
          <button className={project.settings.units === 'metric' ? 'on' : ''} onClick={() => update((d) => { d.settings.units = 'metric'; })}>m</button>
          <button className={project.settings.units === 'imperial' ? 'on' : ''} onClick={() => update((d) => { d.settings.units = 'imperial'; })}>ft</button>
        </div>
        <button type="button" className="chip" title="Display currency (Settings)" onClick={() => setTab('settings')}>{project.settings.currency}</button>
        <button className={`icon-btn${tab === 'settings' ? ' active' : ''}`} title="Settings (Ctrl+,)" onClick={() => setTab('settings')}><Icon name="settings" /></button>
      </div>
    </header>
  );
}

function Toasts() {
  const toasts = useStore((s) => s.toasts);
  const dismiss = useStore((s) => s.dismissToast);
  return (
    <div className="toasts" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`toast ${t.kind}`} onClick={() => dismiss(t.id)}>{t.text}</div>
      ))}
    </div>
  );
}

function useTheme() {
  const theme = useStore((s) => s.prefs.theme);
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && mq.matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [theme]);
}

// Automated UI and performance tests (ERFZERO_TEST=1) can read the state and time the calculations.
if (new URLSearchParams(window.location.search).get('test') === '1') {
  (window as unknown as { __erfzero: unknown }).__erfzero = {
    getState: useStore.getState,
    setState: useStore.setState,
    computeTakeoff,
    computeBoq,
    runCompliance,
    createFromTemplate,
  };
}

export function App() {
  const tab = useStore((s) => s.tab);
  const project = useStore((s) => s.project);
  const filePath = useStore((s) => s.filePath);
  const dirty = useStore((s) => s.dirty);
  const autosaveMinutes = useStore((s) => s.prefs.autosaveMinutes);
  const version = useStore((s) => s.version);
  const started = useRef(false);
  useTheme();

  // startup: preferences, crash recovery, first-run sample
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const saved = await erf.storeGet<Partial<Prefs>>('prefs').catch(() => null);
      const prefs = { ...DEFAULT_PREFS, ...(saved ?? {}) };
      useStore.setState({ prefs });
      const rec = await erf.autosaveRead().catch(() => null);
      if (rec?.content) useStore.getState().setRecovery(rec);
      // a project double-clicked in Windows is already open by now: keep it, and welcome the user next time
      if (!prefs.firstRunDone && useStore.getState().version === 0) {
        useStore.getState().loadProject(createFromTemplate('house'), null);
        useStore.getState().setPrefs({ firstRunDone: true });
        useStore.getState().toast('Welcome to ErfZero. A sample house is open. See Guides › Quick start (F1).', 'info');
      }
    })();
  }, []);

  // window title and dirty flag
  useEffect(() => {
    const name = filePath ? filePath.split(/[\\/]/).pop() : project.meta.name;
    void erf.setTitle(`${dirty ? '• ' : ''}${name} — ErfZero`);
    void erf.setDirty(dirty);
  }, [project.meta.name, filePath, dirty]);

  // autosave a recovery copy
  useEffect(() => {
    if (!autosaveMinutes) return;
    const t = setInterval(() => {
      const st = useStore.getState();
      if (st.dirty) void erf.autosaveWrite(serializeProject(st.project));
    }, autosaveMinutes * 60000);
    return () => clearInterval(t);
  }, [autosaveMinutes]);

  // menu commands and files opened from Explorer
  useEffect(() => {
    const off1 = erf.onMenu(runCommand);
    const off2 = erf.onOpenFile((f) => loadFromText(f.content, f.path));
    return () => {
      off1();
      off2();
    };
  }, []);

  // keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector('.modal-backdrop')) return;
      const st = useStore.getState();
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl) {
        const k = e.key.toLowerCase();
        const map: Record<string, string> = {
          n: 'new', o: 'open', s: e.shiftKey ? 'save-as' : 'save', p: 'export-pdf', ',': 'settings',
          z: e.shiftKey ? 'redo' : 'undo', y: 'redo',
        };
        if (map[k]) {
          e.preventDefault();
          runCommand(map[k]);
          return;
        }
        if (!isTyping(e) && st.tab === 'design') {
          const edit: Record<string, () => void> = {
            c: () => runCommand('copy'), v: () => runCommand('paste'), d: () => runCommand('duplicate'),
            a: () => runCommand('select-all'), r: () => rotateSelection(90),
          };
          if (edit[k]) {
            e.preventDefault();
            edit[k]();
          }
        }
        return;
      }
      if (isTyping(e)) return;
      if (e.key === 'F1') {
        e.preventDefault();
        runCommand('help-guides');
        return;
      }
      if (st.tab !== 'design') return;
      for (const h of editorKeyHandlers) {
        if (h(e)) {
          e.preventDefault();
          return;
        }
      }
      if (e.key === 'Escape') {
        if (st.selection.length) st.select([]);
        else st.setTool('select');
        return;
      }
      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        st.deleteSelection();
        return;
      }
      if (e.key === 'F8') { e.preventDefault(); st.setPrefs({ ortho: !st.prefs.ortho }); return; }
      if (e.key === 'F9') { e.preventDefault(); st.setPrefs({ snapGrid: !st.prefs.snapGrid }); return; }
      if (e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === '1') return runCommand('view-2d');
      if (k === '2') return runCommand('view-3d');
      if (k === '3') return runCommand('view-split');
      if (k === 'f') return runCommand('zoom-fit');
      if (k === 'g') return runCommand('toggle-grid');
      if (TOOL_KEYS[k]) st.setTool(TOOL_KEYS[k]);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'Shift') for (const h of editorKeyHandlers) h(e);
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

  return (
    <div className="app">
      <TopBar />
      <div className="app-body">
        <ErrorBoundary what={`${TABS.find((t) => t.id === tab)?.label ?? 'Settings'} tab`} resetKeys={[tab, version]}>
          {tab === 'design' && <DesignTab />}
          {tab === 'materials' && <MaterialsTab />}
          {tab === 'assemblies' && <AssembliesTab />}
          {tab === 'boq' && <BoqTab />}
          {tab === 'compliance' && <ComplianceTab />}
          {tab === 'plans' && <PlansTab />}
          {tab === 'project' && <ProjectTab />}
          {tab === 'settings' && <SettingsTab />}
          {tab === 'guides' && <GuidesTab />}
        </ErrorBoundary>
      </div>
      <Dialogs />
      <PromptHost />
      <Toasts />
    </div>
  );
}
