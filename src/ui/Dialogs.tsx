// Modal dialogs: new project, about, keyboard shortcuts, system check and crash recovery.
import { useEffect, useState } from 'react';
import { useStore } from '../state/store';
import { TEMPLATES, createFromTemplate, type TemplateId } from '../model/templates';
import { erf, type AppInfo } from '../bridge';
import { Logo } from './icons';
import { normalizeProject } from '../model/project';
import { applyUserLibrary, confirmDiscard, errorText } from './fileActions';

function Modal({ title, children, onClose, wide }: { title: string; children: React.ReactNode; onClose: () => void; wide?: boolean }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={onClose}>
      <div className={`modal${wide ? ' wide' : ''}`} onMouseDown={(e) => e.stopPropagation()} role="dialog" aria-label={title}>
        <h2>{title}</h2>
        {children}
      </div>
    </div>
  );
}

function NewProjectDialog() {
  const setDialog = useStore((s) => s.setDialog);
  const loadProject = useStore((s) => s.loadProject);
  const toast = useStore((s) => s.toast);
  const [choice, setChoice] = useState<TemplateId>('house');
  const create = async () => {
    if (!(await confirmDiscard())) return;
    const p = await applyUserLibrary(createFromTemplate(choice));
    loadProject(p, null);
    setDialog(null);
    useStore.getState().setTab('design');
    toast(`Started: ${p.meta.name}`, 'success');
  };
  return (
    <Modal title="New project" onClose={() => setDialog(null)} wide>
      <div className="templates">
        {TEMPLATES.map((t) => (
          <button key={t.id} className={`template${choice === t.id ? ' on' : ''}`} onClick={() => setChoice(t.id)} onDoubleClick={create} data-template={t.id}>
            <b>{t.name}</b>
            <span>{t.description}</span>
          </button>
        ))}
      </div>
      <div className="modal-actions">
        <button className="btn" onClick={() => setDialog(null)}>Cancel</button>
        <button className="btn primary" onClick={create} data-testid="create-project">Create</button>
      </div>
    </Modal>
  );
}

const SHORTCUTS: [string, string][] = [
  ['Ctrl+N / Ctrl+O / Ctrl+S', 'New, open, save'], ['Ctrl+Shift+S', 'Save as'], ['Ctrl+P', 'Export the PDF drawing set'],
  ['Ctrl+Z / Ctrl+Y', 'Undo / redo'], ['Ctrl+C / Ctrl+V / Ctrl+D', 'Copy, paste, duplicate'], ['Delete', 'Delete selection'],
  ['Ctrl+A', 'Select everything on the level'], ['Ctrl+R', 'Rotate selection 90°'], ['Esc', 'Cancel drawing / clear selection'],
  ['V H Q', 'Select, pan, measure'], ['W D N', 'Wall, door, window'], ['R S O', 'Room, floor slab, roof'],
  ['C K', 'Column, stair'], ['E P', 'Fixture, pipe / drain'], ['M T B', 'Dimension, text, erf boundary'],
  ['1 / 2 / 3', '2D, 3D, split view'], ['F', 'Zoom to fit'], ['G', 'Toggle grid'], ['F8 / Shift (hold)', 'Ortho on/off'], ['F9', 'Grid snap on/off'],
  ['Arrow keys', 'Nudge selection 10 mm (Shift: 100 mm)'], ['Type a number + Enter', 'Exact length while drawing walls and pipes'],
  ['Mouse wheel / middle drag / Space+drag', 'Zoom and pan'], ['F1', 'Guides'],
];

function ShortcutsDialog() {
  const setDialog = useStore((s) => s.setDialog);
  return (
    <Modal title="Keyboard shortcuts" onClose={() => setDialog(null)} wide>
      <table className="table compact"><tbody>
        {SHORTCUTS.map(([k, v]) => <tr key={k}><td><kbd>{k}</kbd></td><td>{v}</td></tr>)}
      </tbody></table>
      <div className="modal-actions"><button className="btn primary" onClick={() => setDialog(null)}>Close</button></div>
    </Modal>
  );
}

function AboutDialog() {
  const setDialog = useStore((s) => s.setDialog);
  const [info, setInfo] = useState<AppInfo | null>(null);
  useEffect(() => { void erf.appInfo().then(setInfo); }, []);
  return (
    <Modal title="About ErfZero" onClose={() => setDialog(null)}>
      <div className="about">
        <Logo size={72} dark={document.documentElement.classList.contains('dark')} />
        <div>
          <p className="eyebrow">Design · Model · Cost</p>
          <p><b>ErfZero {info?.version ?? ''}</b>: design, model and cost your home, from erf to keys. 2D and 3D building design, material take-off and costing, and SANS 10400 plan checking for South African projects.</p>
          <p className="muted small">Electron {info?.electron} · Chromium {info?.chrome} · {info?.platform} {info?.arch}</p>
          <p className="muted small">Plan checks support, but do not replace, the local authority, the competent person and professional engineers. Prices in the standard library are indicative.</p>
        </div>
      </div>
      <div className="modal-actions"><button className="btn primary" onClick={() => setDialog(null)}>Close</button></div>
    </Modal>
  );
}

interface GpuInfo {
  renderer: string;
  webgl2: boolean;
  maxTexture: number;
}

function gpuInfo(): GpuInfo {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return { renderer: 'WebGL 2 not available', webgl2: false, maxTexture: 0 };
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const renderer = ext ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) : String(gl.getParameter(gl.RENDERER));
    const res = { renderer, webgl2: true, maxTexture: Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) };
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return res;
  } catch {
    return { renderer: 'unknown', webgl2: false, maxTexture: 0 };
  }
}

function SystemDialog() {
  const setDialog = useStore((s) => s.setDialog);
  const [info, setInfo] = useState<AppInfo | null>(null);
  const [metrics, setMetrics] = useState<{ type: string; cpu: number; memMb: number }[]>([]);
  const [gpu] = useState(gpuInfo);
  useEffect(() => {
    void erf.appInfo().then(setInfo);
    const t = setInterval(() => void erf.appMetrics().then(setMetrics), 1500);
    void erf.appMetrics().then(setMetrics);
    return () => clearInterval(t);
  }, []);
  const ramOk = (info?.totalMemGb ?? 0) >= 7.5;
  const ramMin = (info?.totalMemGb ?? 0) >= 3.8;
  const cpuOk = (info?.cpuCount ?? 0) >= 4;
  const screen = `${window.screen.width} × ${window.screen.height}`;
  const screenOk = window.screen.width >= 1366 && window.screen.height >= 768;
  const totalMem = metrics.reduce((s, m) => s + m.memMb, 0);
  const row = (label: string, value: string, ok: boolean | null, need: string) => (
    <tr><td>{label}</td><td>{value}</td><td>{ok === null ? '' : ok ? <span className="txt-ok">✔ OK</span> : <span className="txt-warn">▲ below recommended</span>}</td><td className="muted small">{need}</td></tr>
  );
  return (
    <Modal title="System check" onClose={() => setDialog(null)} wide>
      <table className="table compact">
        <thead><tr><th>Item</th><th>This computer</th><th /><th>Recommended (minimum)</th></tr></thead>
        <tbody>
          {row('Processor', `${info?.cpuModel ?? '…'} (${info?.cpuCount ?? '…'} threads)`, info ? cpuOk : null, '4 threads (2)')}
          {row('Memory', `${info?.totalMemGb ?? '…'} GB (${info?.freeMemGb ?? '…'} GB free)`, info ? ramOk : null, ramMin ? '8 GB (4 GB)' : '8 GB (4 GB): close other apps')}
          {row('Graphics', gpu.renderer, gpu.webgl2, 'WebGL 2 capable GPU (Intel HD 520 or newer)')}
          {row('Screen', screen, screenOk, '1920 × 1080 (1366 × 768)')}
          {row('Operating system', `${info?.platform ?? ''} ${info?.osRelease ?? ''} ${info?.arch ?? ''}`, null, 'Windows 10/11 64-bit')}
          {row('ErfZero memory use now', metrics.length ? `${totalMem} MB across ${metrics.length} processes` : '…', null, 'Typically 250–450 MB')}
        </tbody>
      </table>
      <p className="muted small">Settings › Performance switches 3D quality. Data folder: {info?.userData}</p>
      <div className="modal-actions"><button className="btn primary" onClick={() => setDialog(null)}>Close</button></div>
    </Modal>
  );
}

function RecoveryDialog() {
  const recovery = useStore((s) => s.recovery);
  const setRecovery = useStore((s) => s.setRecovery);
  const loadProject = useStore((s) => s.loadProject);
  const toast = useStore((s) => s.toast);
  if (!recovery) return null;
  const restore = () => {
    try {
      const p = normalizeProject(JSON.parse(recovery.content));
      loadProject(p, null);
      useStore.setState({ dirty: true });
      toast('Recovered your unsaved work. Save it to keep it.', 'success');
    } catch (err) {
      toast(`Recovery failed: ${errorText(err)}`, 'error');
    }
    setRecovery(null);
  };
  const discard = () => {
    void erf.autosaveClear();
    setRecovery(null);
  };
  return (
    <Modal title="Recover unsaved work?" onClose={discard}>
      <p>ErfZero found an automatic backup from {new Date(recovery.savedAt).toLocaleString('en-ZA')} that was not saved.</p>
      <div className="modal-actions">
        <button className="btn" onClick={discard}>Discard</button>
        <button className="btn primary" onClick={restore}>Recover</button>
      </div>
    </Modal>
  );
}

export function Dialogs() {
  const dialog = useStore((s) => s.dialog);
  return (
    <>
      {dialog === 'new' && <NewProjectDialog />}
      {dialog === 'about' && <AboutDialog />}
      {dialog === 'shortcuts' && <ShortcutsDialog />}
      {dialog === 'system' && <SystemDialog />}
      <RecoveryDialog />
    </>
  );
}
