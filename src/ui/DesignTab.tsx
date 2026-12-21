// Design workspace: tool palette, tool options, 2D/3D canvases, properties and status bar.
import { lazy, Suspense } from 'react';
import type { DoorKind, FixtureKind, PipeKind, RoofShape, RoomUsage, WindowKind } from '../model/types';
import { useCommittedProject, useStore, type ToolId } from '../state/store';
import { Editor2D } from '../editor2d/Editor2D';
import { Icon } from './icons';
import { LengthInput, NumberInput, Select } from './controls';
import { PropertiesPanel } from './PropertiesPanel';
import { ErrorBoundary } from './ErrorBoundary';
import { ROOM_USAGES } from '../model/project';
import { fmtArea, fmtLength } from '../model/units';
import { fmtMoney } from '../model/currency';
import { getBoq, getCompliance } from '../state/derived';
import { grossFloorArea, sortedLevels } from '../model/areas';
import { autoDimension } from '../editor2d/tools';

const Viewer3D = lazy(() => import('../viewer3d/Viewer3D').then((m) => ({ default: m.Viewer3D })));

const TOOL_GROUPS: { title: string; tools: { id: ToolId; label: string; key: string }[] }[] = [
  { title: 'Edit', tools: [
    { id: 'select', label: 'Select', key: 'V' }, { id: 'pan', label: 'Pan', key: 'H' }, { id: 'measure', label: 'Measure', key: 'Q' },
  ] },
  { title: 'Build', tools: [
    { id: 'wall', label: 'Wall', key: 'W' }, { id: 'door', label: 'Door', key: 'D' }, { id: 'window', label: 'Window', key: 'N' },
    { id: 'room', label: 'Room', key: 'R' }, { id: 'slab', label: 'Floor slab', key: 'S' }, { id: 'roof', label: 'Roof', key: 'O' },
    { id: 'column', label: 'Column', key: 'C' }, { id: 'stair', label: 'Stair', key: 'K' },
  ] },
  { title: 'Services', tools: [{ id: 'fixture', label: 'Fixture', key: 'E' }, { id: 'pipe', label: 'Pipe / drain', key: 'P' }] },
  { title: 'Annotate', tools: [
    { id: 'dimension', label: 'Dimension', key: 'M' }, { id: 'label', label: 'Text', key: 'T' }, { id: 'site', label: 'Erf boundary', key: 'B' },
  ] },
];

export const TOOL_KEYS: Record<string, ToolId> = Object.fromEntries(
  TOOL_GROUPS.flatMap((g) => g.tools.map((t) => [t.key.toLowerCase(), t.id])),
);

export const FIXTURE_OPTIONS: { value: FixtureKind; label: string; group: string }[] = [
  { value: 'wc', label: 'WC', group: 'Plumbing' }, { value: 'basin', label: 'Basin', group: 'Plumbing' },
  { value: 'shower', label: 'Shower', group: 'Plumbing' }, { value: 'bath', label: 'Bath', group: 'Plumbing' },
  { value: 'sink', label: 'Kitchen sink', group: 'Plumbing' }, { value: 'urinal', label: 'Urinal', group: 'Plumbing' },
  { value: 'geyser', label: 'Water heater / geyser', group: 'Plumbing' }, { value: 'washing-machine', label: 'Washing machine', group: 'Plumbing' },
  { value: 'dishwasher', label: 'Dishwasher', group: 'Plumbing' }, { value: 'tap', label: 'Tap', group: 'Plumbing' },
  { value: 'gully', label: 'Gully', group: 'Drainage' }, { value: 'rodding-eye', label: 'Rodding eye', group: 'Drainage' },
  { value: 'inspection-eye', label: 'Inspection eye', group: 'Drainage' }, { value: 'vent-valve', label: 'Vent valve', group: 'Drainage' },
  { value: 'sewer-connection', label: 'Sewer connection', group: 'Drainage' }, { value: 'stopcock', label: 'Stopcock', group: 'Drainage' },
  { value: 'light', label: 'Light point', group: 'Electrical' }, { value: 'switch', label: 'Light switch', group: 'Electrical' },
  { value: 'socket', label: 'Socket outlet', group: 'Electrical' }, { value: 'socket-double', label: 'Double socket outlet', group: 'Electrical' },
  { value: 'db', label: 'Distribution board', group: 'Electrical' }, { value: 'isolator', label: 'Isolator', group: 'Electrical' },
  { value: 'stove', label: 'Stove point', group: 'Electrical' }, { value: 'data', label: 'Data point', group: 'Electrical' },
  { value: 'smoke-detector', label: 'Smoke detector', group: 'Electrical' }, { value: 'extractor', label: 'Extractor fan', group: 'Electrical' },
  { value: 'extinguisher', label: 'Fire extinguisher', group: 'Fire' }, { value: 'hose-reel', label: 'Fire hose reel', group: 'Fire' },
];

export const PIPE_OPTIONS: { value: PipeKind; label: string }[] = [
  { value: 'soil', label: 'Soil drain' }, { value: 'waste', label: 'Waste pipe' }, { value: 'vent', label: 'Vent pipe' },
  { value: 'storm', label: 'Stormwater' }, { value: 'cold', label: 'Cold water' }, { value: 'hot', label: 'Hot water' },
];

export const DOOR_KINDS: { value: DoorKind; label: string }[] = [
  { value: 'hinged', label: 'Hinged' }, { value: 'double', label: 'Double' }, { value: 'sliding', label: 'Sliding' },
  { value: 'garage', label: 'Garage' }, { value: 'opening', label: 'Opening (no door)' },
];
export const WINDOW_KINDS: { value: WindowKind; label: string }[] = [
  { value: 'casement', label: 'Casement' }, { value: 'sliding', label: 'Sliding' }, { value: 'fixed', label: 'Fixed' },
  { value: 'top-hung', label: 'Top-hung' }, { value: 'louvre', label: 'Louvre' },
];
export const ROOF_SHAPES: { value: RoofShape; label: string }[] = [
  { value: 'hip', label: 'Hipped' }, { value: 'gable', label: 'Gable' }, { value: 'mono', label: 'Mono-pitch' }, { value: 'flat', label: 'Flat' },
];

function ToolPalette() {
  const tool = useStore((s) => s.tool);
  const setTool = useStore((s) => s.setTool);
  return (
    <nav className="tool-palette" aria-label="Tools">
      {TOOL_GROUPS.map((g) => (
        <div key={g.title} className="tool-group">
          <div className="tool-group-title">{g.title}</div>
          {g.tools.map((t) => (
            <button key={t.id} className={`tool-btn${tool === t.id ? ' active' : ''}`} onClick={() => setTool(t.id)} title={`${t.label} (${t.key})`} data-tool={t.id}>
              <Icon name={t.id} size={20} />
              <span>{t.label}</span>
            </button>
          ))}
        </div>
      ))}
    </nav>
  );
}

function ToolOptions() {
  const tool = useStore((s) => s.tool);
  const o = useStore((s) => s.toolOptions);
  const set = useStore((s) => s.setToolOptions);
  const project = useStore((s) => s.project);
  const units = project.settings.units;
  const asm = (kind: string) => Object.values(project.assemblies).filter((a) => a.kind === kind).map((a) => ({ value: a.id, label: a.name }));
  const mats = (cat: string, filter?: (n: string) => boolean) => Object.values(project.materials)
    .filter((m) => m.category === cat && (!filter || filter(m.name))).map((m) => ({ value: m.id, label: m.name }));

  switch (tool) {
    case 'wall':
      return (
        <div className="tool-options">
          <div className="seg">
            <button className={o.wallPreset === 'external' ? 'on' : ''} onClick={() => set({ wallPreset: 'external' })}>External</button>
            <button className={o.wallPreset === 'internal' ? 'on' : ''} onClick={() => set({ wallPreset: 'internal' })}>Internal</button>
          </div>
          {o.wallPreset === 'external' ? (
            <>
              <Select value={o.wallExtAssembly} onChange={(v) => set({ wallExtAssembly: v, wallExtThickness: project.assemblies[v]?.thickness || o.wallExtThickness })} options={asm('wall')} />
              <label>Thickness <LengthInput value={o.wallExtThickness} onChange={(v) => set({ wallExtThickness: v })} units={units} min={50} /></label>
            </>
          ) : (
            <>
              <Select value={o.wallIntAssembly} onChange={(v) => set({ wallIntAssembly: v, wallIntThickness: project.assemblies[v]?.thickness || o.wallIntThickness })} options={asm('wall')} />
              <label>Thickness <LengthInput value={o.wallIntThickness} onChange={(v) => set({ wallIntThickness: v })} units={units} min={50} /></label>
            </>
          )}
          <label>Height <LengthInput value={o.wallHeight} onChange={(v) => set({ wallHeight: v })} units={units} min={300} /></label>
        </div>
      );
    case 'door':
      return (
        <div className="tool-options">
          <Select value={o.doorKind} onChange={(v) => set({ doorKind: v })} options={DOOR_KINDS} />
          <label>Width <LengthInput value={o.doorWidth} onChange={(v) => set({ doorWidth: v })} units={units} min={300} /></label>
          <label>Height <LengthInput value={o.doorHeight} onChange={(v) => set({ doorHeight: v })} units={units} min={1000} /></label>
          <Select value={o.doorMaterial ?? ''} onChange={(v) => set({ doorMaterial: v || null })} options={[{ value: '', label: 'No catalogue item' }, ...mats('Doors & windows', (n) => /door/i.test(n))]} />
        </div>
      );
    case 'window':
      return (
        <div className="tool-options">
          <Select value={o.windowKind} onChange={(v) => set({ windowKind: v })} options={WINDOW_KINDS} />
          <label>Width <LengthInput value={o.windowWidth} onChange={(v) => set({ windowWidth: v })} units={units} min={200} /></label>
          <label>Height <LengthInput value={o.windowHeight} onChange={(v) => set({ windowHeight: v })} units={units} min={200} /></label>
          <label>Sill <LengthInput value={o.windowSill} onChange={(v) => set({ windowSill: v })} units={units} min={0} /></label>
          <Select value={o.windowMaterial ?? ''} onChange={(v) => set({ windowMaterial: v || null })} options={[{ value: '', label: 'No catalogue item' }, ...mats('Doors & windows', (n) => /window/i.test(n))]} />
        </div>
      );
    case 'room':
      return (
        <div className="tool-options">
          <div className="seg">
            <button className={o.roomMode === 'auto' ? 'on' : ''} onClick={() => set({ roomMode: 'auto' })}>Auto (click inside walls)</button>
            <button className={o.roomMode === 'draw' ? 'on' : ''} onClick={() => set({ roomMode: 'draw' })}>Draw</button>
          </div>
          <Select<RoomUsage> value={o.roomUsage} onChange={(v) => set({ roomUsage: v })} options={ROOM_USAGES} />
        </div>
      );
    case 'slab':
      return (
        <div className="tool-options">
          <div className="seg">
            <button className={o.slabMode === 'outline' ? 'on' : ''} onClick={() => set({ slabMode: 'outline' })}>From building outline</button>
            <button className={o.slabMode === 'draw' ? 'on' : ''} onClick={() => set({ slabMode: 'draw' })}>Draw</button>
          </div>
          <Select value={o.slabAssembly} onChange={(v) => set({ slabAssembly: v })} options={asm('floor')} />
        </div>
      );
    case 'roof':
      return (
        <div className="tool-options">
          <div className="seg">
            <button className={o.roofMode === 'auto' ? 'on' : ''} onClick={() => set({ roofMode: 'auto' })}>Fit to building</button>
            <button className={o.roofMode === 'draw' ? 'on' : ''} onClick={() => set({ roofMode: 'draw' })}>Draw</button>
          </div>
          <Select value={o.roofShape} onChange={(v) => set({ roofShape: v })} options={ROOF_SHAPES} />
          <label>Pitch <NumberInput value={o.roofPitch} onChange={(v) => set({ roofPitch: v })} min={0} max={75} suffix="°" /></label>
          <label>Overhang <LengthInput value={o.roofOverhang} onChange={(v) => set({ roofOverhang: v })} units={units} min={0} /></label>
          <Select value={o.roofAssembly} onChange={(v) => set({ roofAssembly: v })} options={asm('roof')} />
        </div>
      );
    case 'fixture':
      return (
        <div className="tool-options">
          <Select<FixtureKind> value={o.fixtureKind} onChange={(v) => set({ fixtureKind: v })} options={FIXTURE_OPTIONS} />
        </div>
      );
    case 'pipe':
      return (
        <div className="tool-options">
          <Select<PipeKind> value={o.pipeKind} onChange={(v) => set({ pipeKind: v })} options={PIPE_OPTIONS} />
        </div>
      );
    case 'label':
      return (
        <div className="tool-options">
          <label>Text <input type="text" value={o.labelText} onChange={(e) => set({ labelText: e.target.value })} /></label>
        </div>
      );
    case 'select':
      return (
        <div className="tool-options">
          <button className="btn small" onClick={() => {
            const st = useStore.getState();
            const n = autoDimension(st.activeLevelId);
            st.toast(n ? `Added ${n} exterior dimensions.` : 'Draw a closed ring of external walls first.', n ? 'success' : 'error');
          }}>Auto-dimension exterior</button>
        </div>
      );
    default:
      return <div className="tool-options" />;
  }
}

function TopStrip() {
  const project = useStore((s) => s.project);
  const levelId = useStore((s) => s.activeLevelId);
  const setLevel = useStore((s) => s.setActiveLevel);
  const view = useStore((s) => s.view);
  const setView = useStore((s) => s.setView);
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const setTab = useStore((s) => s.setTab);
  const levels = sortedLevels(project);
  // Two fixed rows (view controls, then the current tool's options) so switching tools never changes the
  // strip's height: a moving canvas would put the next click in the wrong place.
  return (
    <div className="design-strip">
      <div className="strip-row">
      <div className="strip-left">
        <select value={levelId} onChange={(e) => setLevel(e.target.value)} title="Active level" data-testid="level-select">
          {[...levels].reverse().map((l) => <option key={l.id} value={l.id}>{l.name} ({fmtLength(l.elevation, project.settings.units, { metres: true })})</option>)}
        </select>
        <button className="icon-btn" title="Manage levels" onClick={() => setTab('project')}><Icon name="layers" /></button>
        <div className="seg">
          <button className={view === '2d' ? 'on' : ''} onClick={() => setView('2d')} title="2D plan (1)"><Icon name="view2d" size={16} /> 2D</button>
          <button className={view === '3d' ? 'on' : ''} onClick={() => setView('3d')} title="3D model (2)"><Icon name="view3d" size={16} /> 3D</button>
          <button className={view === 'split' ? 'on' : ''} onClick={() => setView('split')} title="Split (3)"><Icon name="split2" size={16} /> Split</button>
        </div>
      </div>
      <div className="strip-right">
        <button className={`chip${prefs.snapGrid ? ' on' : ''}`} onClick={() => setPrefs({ snapGrid: !prefs.snapGrid })} title="Snap to grid (F9)">Grid snap</button>
        <select className="chip" value={prefs.gridStep} onChange={(e) => setPrefs({ gridStep: Number(e.target.value) })} title="Grid step">
          {[10, 25, 50, 100, 250, 500].map((s) => <option key={s} value={s}>{project.settings.units === 'metric' ? `${s} mm` : fmtLength(s, 'imperial')}</option>)}
        </select>
        <button className={`chip${prefs.snapObjects ? ' on' : ''}`} onClick={() => setPrefs({ snapObjects: !prefs.snapObjects })} title="Snap to endpoints and walls">Object snap</button>
        <button className={`chip${prefs.ortho ? ' on' : ''}`} onClick={() => setPrefs({ ortho: !prefs.ortho })} title="Ortho (F8); hold Shift to toggle">Ortho</button>
        <button className={`chip${prefs.showRoofIn2D ? ' on' : ''}`} onClick={() => setPrefs({ showRoofIn2D: !prefs.showRoofIn2D })} title="Show roof outline in plan">Roof</button>
        <button className={`chip${prefs.showUnderlay ? ' on' : ''}`} onClick={() => setPrefs({ showUnderlay: !prefs.showUnderlay })} title="Show the level below">Underlay</button>
      </div>
      </div>
      <div className="strip-row strip-tools" data-testid="tool-options">
        <ToolOptions />
      </div>
    </div>
  );
}

function StatusBar() {
  const cursor = useStore((s) => s.cursor);
  const selection = useStore((s) => s.selection);
  const filePath = useStore((s) => s.filePath);
  const dirty = useStore((s) => s.dirty);
  const setTab = useStore((s) => s.setTab);
  const project = useCommittedProject();
  const units = project.settings.units;
  const boq = getBoq(project);
  const comp = getCompliance(project);
  return (
    <footer className="status-bar">
      <span className="mono">{cursor ? `X ${fmtLength(cursor.x, units)}  Y ${fmtLength(cursor.y, units)}` : '—'}</span>
      <span>{selection.length ? `${selection.length} selected` : 'Nothing selected'}</span>
      <span>GFA {fmtArea(grossFloorArea(project), units, 1)}</span>
      <button className="link" onClick={() => setTab('boq')}>Estimate {fmtMoney(boq.total, boq.currency, 0)}</button>
      <button className="link" onClick={() => setTab('compliance')}>
        {comp.errors ? <span className="txt-err">● {comp.errors} failing</span> : <span className="txt-ok">● no failing checks</span>}
        {comp.warnings ? <span className="txt-warn"> · {comp.warnings} warning{comp.warnings === 1 ? '' : 's'}</span> : null}
      </button>
      <span className="grow" />
      <span className="muted" title={filePath ?? ''}>{filePath ? filePath.split(/[\\/]/).pop() : 'Not saved yet'}{dirty ? ' • unsaved changes' : ''}</span>
    </footer>
  );
}

export function DesignTab() {
  const view = useStore((s) => s.view);
  const version = useStore((s) => s.version);
  return (
    <div className="design">
      <ToolPalette />
      <div className="design-center">
        <TopStrip />
        <div className={`canvas-area view-${view}`}>
          {view !== '3d' && <div className="pane"><ErrorBoundary what="plan" resetKeys={[version]}><Editor2D /></ErrorBoundary></div>}
          {view !== '2d' && (
            <div className="pane">
              <ErrorBoundary what="3D model" resetKeys={[version]}>
                <Suspense fallback={<div className="loading">Loading 3D…</div>}>
                  <Viewer3D />
                </Suspense>
              </ErrorBoundary>
            </div>
          )}
        </div>
        <StatusBar />
      </div>
      <ErrorBoundary what="properties panel" resetKeys={[version]}><PropertiesPanel /></ErrorBoundary>
    </div>
  );
}
