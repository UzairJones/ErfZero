// Right-hand properties panel: edits the selected element and shows its quantities and cost.
import type { Draft } from 'immer';
import type {
  Column, Dimension, Element, Fixture, GeyserType, Id, Label, Opening, Pipe, PipeKind, Project, Roof, RoofShape, Room, RoomUsage,
  SiteEdgeKind, Slab, Stair, Wall, FixtureKind,
} from '../model/types';
import { useCommittedProject, useStore } from '../state/store';
import { Field, LengthInput, NumberInput, Section, Select, TextInput, Toggle, Badge, pressable } from './controls';
import { Icon } from './icons';
import { area, dist, norm, perimeter, sub, add, scale, angleDeg, pointInPolygon } from '../geometry/geom';
import { fmtArea, fmtLength, fmtNumber, fmtQty, fmtVolume, unitLabel, qtyToDisplay } from '../model/units';
import { fmtMoney } from '../model/currency';
import { ROOM_USAGES, uid } from '../model/project';
import { DOOR_KINDS, FIXTURE_OPTIONS, PIPE_OPTIONS, ROOF_SHAPES, WINDOW_KINDS } from './DesignTab';
import { elementCost } from '../materials/boq';
import { getBoq, getCompliance, getTakeoff } from '../state/derived';
import { roofMeasures } from '../geometry/roof';
import { coveragePct, erfArea, floorAreaRatio, grossFloorArea, buildingHeight } from '../model/areas';
import { UNIT_NAMES } from '../materials/defaults';
import { clampOpeningOffset, openingFrame } from '../geometry/walls';

type Upd = (fn: (d: Draft<Project>) => void) => void;

function useEdit<T extends Element>(id: Id) {
  const update = useStore((s) => s.update);
  return (fn: (e: Draft<T>) => void) => update((d) => {
    const el = d.elements[id];
    if (el) fn(el as unknown as Draft<T>);
  });
}

function assemblyOptions(p: Project, kind: string) {
  return Object.values(p.assemblies).filter((a) => a.kind === kind).map((a) => ({ value: a.id, label: a.name }));
}

function WallProps({ w, p }: { w: Wall; p: Project }) {
  const edit = useEdit<Wall>(w.id);
  const update = useStore((s) => s.update);
  const units = p.settings.units;
  const L = dist(w.a, w.b);
  const openings = Object.values(p.elements).filter((e): e is Opening => (e.type === 'door' || e.type === 'window') && e.wallId === w.id);
  const setLength = (len: number) => edit((d) => {
    const dir = norm(sub(d.b, d.a));
    const nb = add(d.a, scale(dir, len));
    d.b = { x: Math.round(nb.x * 10) / 10, y: Math.round(nb.y * 10) / 10 };
  });
  const split = () => {
    const m = { x: (w.a.x + w.b.x) / 2, y: (w.a.y + w.b.y) / 2 };
    const second: Wall = { ...w, id: uid('w'), a: m, b: { ...w.b } };
    update((d) => {
      const first = d.elements[w.id] as Wall;
      first.b = m;
      d.elements[second.id] = second;
      for (const o of openings) {
        if (o.offset > L / 2) {
          const op = d.elements[o.id] as Opening;
          op.wallId = second.id;
          op.offset = o.offset - L / 2;
        }
      }
    });
  };
  return (
    <>
      <Field label="Name"><TextInput value={w.name} onChange={(v) => edit((d) => { d.name = v; })} placeholder="e.g. North wall" /></Field>
      <div className="row2">
        <Toggle checked={w.external} onChange={(v) => edit((d) => { d.external = v; })} label="External" />
        <Toggle checked={w.loadBearing} onChange={(v) => edit((d) => { d.loadBearing = v; })} label="Load-bearing" />
      </div>
      <Field label="Wall type (assembly)">
        <Select value={w.assemblyId} onChange={(v) => edit((d) => { d.assemblyId = v; const t = p.assemblies[v]?.thickness; if (t) d.thickness = t; })} options={assemblyOptions(p, 'wall')} />
      </Field>
      <div className="row2">
        <Field label="Length"><LengthInput value={L} onChange={setLength} units={units} min={50} /></Field>
        <Field label="Thickness"><LengthInput value={w.thickness} onChange={(v) => edit((d) => { d.thickness = v; })} units={units} min={50} /></Field>
      </div>
      <div className="row2">
        <Field label="Height"><LengthInput value={w.height} onChange={(v) => edit((d) => { d.height = v; })} units={units} min={100} /></Field>
        <Field label="Base offset"><LengthInput value={w.baseOffset} onChange={(v) => edit((d) => { d.baseOffset = v; })} units={units} /></Field>
      </div>
      <Field label="Foundation (ground floor)">
        <Select value={w.foundationId ?? ''} onChange={(v) => edit((d) => { d.foundationId = v || null; })} options={[{ value: '', label: 'None' }, ...assemblyOptions(p, 'foundation')]} />
      </Field>
      <div className="muted small">Direction {fmtNumber(((angleDeg(sub(w.b, w.a)) % 360) + 360) % 360, 1)}° · {openings.length} opening(s)</div>
      <div className="btn-row">
        <button className="btn small" onClick={() => edit((d) => { const a = d.a; d.a = d.b; d.b = a; })} title="Swap start and end"><Icon name="flip" size={14} /> Reverse</button>
        <button className="btn small" onClick={split} title="Split into two walls at the middle"><Icon name="split" size={14} /> Split</button>
      </div>
    </>
  );
}

function OpeningProps({ o, p }: { o: Opening; p: Project }) {
  const edit = useEdit<Opening>(o.id);
  const units = p.settings.units;
  const wall = p.elements[o.wallId] as Wall | undefined;
  const isDoor = o.type === 'door';
  const matOpts = Object.values(p.materials).filter((m) => m.category === 'Doors & windows').map((m) => ({ value: m.id, label: m.name }));
  return (
    <>
      <Field label="Tag"><TextInput value={o.name} onChange={(v) => edit((d) => { d.name = v; })} placeholder={isDoor ? 'D1' : 'W1'} /></Field>
      {isDoor
        ? <Field label="Door type"><Select value={o.doorKind} onChange={(v) => edit((d) => { d.doorKind = v; })} options={DOOR_KINDS} /></Field>
        : <Field label="Window type"><Select value={o.windowKind} onChange={(v) => edit((d) => { d.windowKind = v; })} options={WINDOW_KINDS} /></Field>}
      <div className="row2">
        <Field label="Width"><LengthInput value={o.width} onChange={(v) => edit((d) => { d.width = v; if (wall) d.offset = clampOpeningOffset(wall, v, d.offset); })} units={units} min={200} /></Field>
        <Field label="Height"><LengthInput value={o.height} onChange={(v) => edit((d) => { d.height = v; })} units={units} min={200} /></Field>
      </div>
      <div className="row2">
        {!isDoor && <Field label="Sill height"><LengthInput value={o.sill} onChange={(v) => edit((d) => { d.sill = v; })} units={units} min={0} /></Field>}
        <Field label="From wall start (centre)"><LengthInput value={o.offset} onChange={(v) => edit((d) => { d.offset = wall ? clampOpeningOffset(wall, d.width, v) : v; })} units={units} min={0} /></Field>
      </div>
      {isDoor && o.doorKind !== 'opening' && (
        <div className="btn-row">
          <button className="btn small" onClick={() => edit((d) => { d.hingeRight = !d.hingeRight; })}>Swap hinge side</button>
          <button className="btn small" onClick={() => edit((d) => { d.flip = !d.flip; })}>Open to other side</button>
        </div>
      )}
      <Field label="Glazing">
        <Select value={o.glazing} onChange={(v) => edit((d) => { d.glazing = v; if (v === 'none') d.glazedFraction = 0; else if (!d.glazedFraction) d.glazedFraction = isDoor ? 0.5 : 0.85; })}
          options={[{ value: 'none', label: 'None (solid)' }, { value: 'standard', label: 'Standard glass' }, { value: 'safety', label: 'Safety glass (SANS 10400-N)' }]} />
      </Field>
      <div className="row2">
        <Field label="Glazed %"><NumberInput value={Math.round(o.glazedFraction * 100)} onChange={(v) => edit((d) => { d.glazedFraction = v / 100; })} min={0} max={100} suffix="%" /></Field>
        {!isDoor && <Field label="Openable %"><NumberInput value={Math.round(o.openableFraction * 100)} onChange={(v) => edit((d) => { d.openableFraction = v / 100; })} min={0} max={100} suffix="%" /></Field>}
      </div>
      <Field label="Catalogue item (cost)">
        <Select value={o.materialId ?? ''} onChange={(v) => edit((d) => { d.materialId = v || null; })} options={[{ value: '', label: 'None' }, ...matOpts]} />
      </Field>
      {isDoor && <Toggle checked={o.isExit} onChange={(v) => edit((d) => { d.isExit = v; })} label="Escape / exit door (Part T)" />}
      <div className="muted small">Area {fmtArea((o.width * o.height) / 1e6, units)} · on {wall?.name || 'wall'}</div>
    </>
  );
}

function RoomProps({ r, p }: { r: Room; p: Project }) {
  const edit = useEdit<Room>(r.id);
  const units = p.settings.units;
  const a = area(r.points) / 1e6;
  // natural light & ventilation summary
  const openings = Object.values(p.elements).filter((e): e is Opening => e.type === 'door' || e.type === 'window');
  let glazed = 0;
  let openable = 0;
  for (const o of openings) {
    const w = p.elements[o.wallId] as Wall | undefined;
    if (!w || w.levelId !== r.levelId) continue;
    const fr = openingFrame(w, o);
    const dd = w.thickness / 2 + 150;
    const inside = [add(fr.center, scale(fr.n, dd)), add(fr.center, scale(fr.n, -dd))].some((pt) => pointInPolygon(pt, r.points));
    if (!inside) continue;
    if (o.glazing !== 'none') glazed += ((o.width * o.height) / 1e6) * o.glazedFraction;
    if (o.type === 'window') openable += ((o.width * o.height) / 1e6) * o.openableFraction;
  }
  return (
    <>
      <Field label="Name"><TextInput value={r.name} onChange={(v) => edit((d) => { d.name = v; })} /></Field>
      <Field label="Use"><Select<RoomUsage> value={r.usage} onChange={(v) => edit((d) => { d.usage = v; })} options={ROOM_USAGES} /></Field>
      <div className="row2">
        <Field label="Ceiling height"><LengthInput value={r.ceilingHeight} onChange={(v) => edit((d) => { d.ceilingHeight = v; })} units={units} min={1500} /></Field>
        <Field label="Floor finish"><TextInput value={r.floorFinish} onChange={(v) => edit((d) => { d.floorFinish = v; })} placeholder="e.g. Tiles" /></Field>
      </div>
      <Field label="Ceiling">
        <Select value={r.ceilingId ?? ''} onChange={(v) => edit((d) => { d.ceilingId = v || null; })} options={[{ value: '', label: 'No ceiling' }, ...assemblyOptions(p, 'ceiling')]} />
      </Field>
      <Toggle checked={r.mechanicalVentilation} onChange={(v) => edit((d) => { d.mechanicalVentilation = v; })} label="Mechanically ventilated" />
      <div className="kv">
        <span>Floor area</span><b>{fmtArea(a, units)}</b>
        <span>Perimeter</span><b>{fmtLength(perimeter(r.points), units, { metres: true })}</b>
        <span>Glazing</span><b>{fmtArea(glazed, units)} ({fmtNumber(a ? (glazed / a) * 100 : 0, 1)}%)</b>
        <span>Openable</span><b>{fmtArea(openable, units)} ({fmtNumber(a ? (openable / a) * 100 : 0, 1)}%)</b>
      </div>
    </>
  );
}

function SlabProps({ s, p }: { s: Slab; p: Project }) {
  const edit = useEdit<Slab>(s.id);
  const units = p.settings.units;
  return (
    <>
      <Field label="Name"><TextInput value={s.name} onChange={(v) => edit((d) => { d.name = v; })} /></Field>
      <Field label="Floor type (assembly)"><Select value={s.assemblyId} onChange={(v) => edit((d) => { d.assemblyId = v; })} options={assemblyOptions(p, 'floor')} /></Field>
      <Toggle checked={s.groundBearing} onChange={(v) => edit((d) => { d.groundBearing = v; })} label="Ground-bearing surface bed" />
      <Field label="Top offset from level"><LengthInput value={s.topOffset} onChange={(v) => edit((d) => { d.topOffset = v; })} units={units} /></Field>
      <div className="kv">
        <span>Area</span><b>{fmtArea(area(s.points) / 1e6, units)}</b>
        <span>Perimeter</span><b>{fmtLength(perimeter(s.points), units, { metres: true })}</b>
      </div>
    </>
  );
}

function RoofProps({ r, p }: { r: Roof; p: Project }) {
  const edit = useEdit<Roof>(r.id);
  const units = p.settings.units;
  const m = roofMeasures(r);
  return (
    <>
      <Field label="Name"><TextInput value={r.name} onChange={(v) => edit((d) => { d.name = v; })} /></Field>
      <div className="row2">
        <Field label="Shape"><Select<RoofShape> value={r.shape} onChange={(v) => edit((d) => { d.shape = v; })} options={ROOF_SHAPES} /></Field>
        <Field label="Pitch"><NumberInput value={r.pitch} onChange={(v) => edit((d) => { d.pitch = v; })} min={0} max={75} suffix="°" /></Field>
      </div>
      <Field label="Roof type (assembly)"><Select value={r.assemblyId} onChange={(v) => edit((d) => { d.assemblyId = v; })} options={assemblyOptions(p, 'roof')} /></Field>
      <div className="row2">
        <Field label="Length (ridge)"><LengthInput value={r.length} onChange={(v) => edit((d) => { d.length = v; })} units={units} min={500} /></Field>
        <Field label="Span"><LengthInput value={r.span} onChange={(v) => edit((d) => { d.span = v; })} units={units} min={500} /></Field>
      </div>
      <div className="row2">
        <Field label="Overhang"><LengthInput value={r.overhang} onChange={(v) => edit((d) => { d.overhang = v; })} units={units} min={0} /></Field>
        <Field label="Wall plate height"><LengthInput value={r.plateHeight} onChange={(v) => edit((d) => { d.plateHeight = v; })} units={units} min={0} /></Field>
      </div>
      <Field label="Rotation"><NumberInput value={r.rotation} onChange={(v) => edit((d) => { d.rotation = v; })} min={-360} max={360} suffix="°" /></Field>
      <div className="kv">
        <span>Plan area</span><b>{fmtArea(m.planArea, units)}</b>
        <span>Slope area</span><b>{fmtArea(m.slopeArea, units)}</b>
        <span>Ridge height</span><b>{fmtLength(m.ridgeHeight, units, { metres: true })}</b>
        <span>Rafter length</span><b>{fmtLength(m.rafterLength * 1000, units, { metres: true })}</b>
      </div>
    </>
  );
}

function ColumnProps({ c, p }: { c: Column; p: Project }) {
  const edit = useEdit<Column>(c.id);
  const units = p.settings.units;
  return (
    <>
      <Field label="Material"><Select value={c.material} onChange={(v) => edit((d) => { d.material = v; })} options={[{ value: 'concrete', label: 'Concrete' }, { value: 'steel', label: 'Steel' }, { value: 'brick', label: 'Brick' }, { value: 'timber', label: 'Timber' }]} /></Field>
      <div className="row2">
        <Field label="Width"><LengthInput value={c.width} onChange={(v) => edit((d) => { d.width = v; })} units={units} min={50} /></Field>
        <Field label="Depth"><LengthInput value={c.depth} onChange={(v) => edit((d) => { d.depth = v; })} units={units} min={50} /></Field>
      </div>
      <div className="row2">
        <Field label="Height"><LengthInput value={c.height} onChange={(v) => edit((d) => { d.height = v; })} units={units} min={100} /></Field>
        <Field label="Rotation"><NumberInput value={c.rotation} onChange={(v) => edit((d) => { d.rotation = v; })} suffix="°" /></Field>
      </div>
    </>
  );
}

function StairProps({ s, p }: { s: Stair; p: Project }) {
  const edit = useEdit<Stair>(s.id);
  const units = p.settings.units;
  const riser = s.rise / Math.max(1, s.risers);
  const going = s.run / Math.max(1, s.risers - 1);
  return (
    <>
      <div className="row2">
        <Field label="Width"><LengthInput value={s.width} onChange={(v) => edit((d) => { d.width = v; })} units={units} min={500} /></Field>
        <Field label="Rotation"><NumberInput value={s.rotation} onChange={(v) => edit((d) => { d.rotation = v; })} suffix="°" /></Field>
      </div>
      <div className="row2">
        <Field label="Total rise"><LengthInput value={s.rise} onChange={(v) => edit((d) => { d.rise = v; })} units={units} min={200} /></Field>
        <Field label="Going (run)"><LengthInput value={s.run} onChange={(v) => edit((d) => { d.run = v; })} units={units} min={250} /></Field>
      </div>
      <Field label="Number of risers"><NumberInput value={s.risers} onChange={(v) => edit((d) => { d.risers = Math.round(v); })} min={2} max={40} /></Field>
      <div className="kv">
        <span>Riser</span><b>{fmtNumber(riser, 0)} mm</b>
        <span>Going</span><b>{fmtNumber(going, 0)} mm</b>
        <span>2R + G</span><b>{fmtNumber(2 * riser + going, 0)} mm</b>
      </div>
    </>
  );
}

function FixtureProps({ f, p }: { f: Fixture; p: Project }) {
  const edit = useEdit<Fixture>(f.id);
  const units = p.settings.units;
  const matOpts = Object.values(p.materials).filter((m) => ['Plumbing', 'Electrical', 'Other'].includes(m.category)).map((m) => ({ value: m.id, label: m.name }));
  return (
    <>
      <Field label="Type"><Select<FixtureKind> value={f.kind} onChange={(v) => edit((d) => { d.kind = v; })} options={FIXTURE_OPTIONS} /></Field>
      <Field label="Name"><TextInput value={f.name} onChange={(v) => edit((d) => { d.name = v; })} /></Field>
      <div className="row2">
        <Field label="Rotation"><NumberInput value={f.rotation} onChange={(v) => edit((d) => { d.rotation = v; })} suffix="°" step={90} /></Field>
        <Field label="Mounting height"><LengthInput value={f.mountHeight} onChange={(v) => edit((d) => { d.mountHeight = v; })} units={units} min={0} /></Field>
      </div>
      {['socket', 'socket-double', 'light', 'switch', 'isolator', 'stove', 'data'].includes(f.kind) && (
        <Field label="Circuit" hint="e.g. P1 for plugs, L1 for lights"><TextInput value={f.circuit} onChange={(v) => edit((d) => { d.circuit = v; })} /></Field>
      )}
      {f.kind === 'geyser' && (
        <>
          <Field label="Heating"><Select<GeyserType> value={f.geyserType} onChange={(v) => edit((d) => { d.geyserType = v; })}
            options={[{ value: 'heat-pump', label: 'Heat pump' }, { value: 'solar', label: 'Solar' }, { value: 'solar-electric', label: 'Solar with electric backup' }, { value: 'gas', label: 'Gas' }, { value: 'electric', label: 'Electric resistance only' }]} /></Field>
          <Toggle checked={f.dripTray} onChange={(v) => edit((d) => { d.dripTray = v; })} label="Drip tray with drain" />
          <Toggle checked={f.vacuumBreakers} onChange={(v) => edit((d) => { d.vacuumBreakers = v; })} label="Vacuum breakers" />
          <Toggle checked={f.pressureValve} onChange={(v) => edit((d) => { d.pressureValve = v; })} label="Pressure control valve" />
        </>
      )}
      {f.kind === 'db' && <Toggle checked={f.earthLeakage} onChange={(v) => edit((d) => { d.earthLeakage = v; })} label="30 mA earth leakage protection" />}
      {(f.kind === 'wc' || f.kind === 'basin') && <Toggle checked={f.accessible} onChange={(v) => edit((d) => { d.accessible = v; })} label="Accessible (Part S)" />}
      <Field label="Catalogue item (cost)">
        <Select value={f.materialId === null ? '__default' : f.materialId} onChange={(v) => edit((d) => { d.materialId = v === '__default' ? null : v; })}
          options={[{ value: '__default', label: 'Default for this type' }, { value: '', label: 'None (not costed)' }, ...matOpts]} />
      </Field>
    </>
  );
}

function PipeProps({ pp, p }: { pp: Pipe; p: Project }) {
  const edit = useEdit<Pipe>(pp.id);
  let L = 0;
  for (let i = 0; i < pp.points.length - 1; i++) L += dist(pp.points[i], pp.points[i + 1]);
  const gravity = pp.kind === 'soil' || pp.kind === 'waste' || pp.kind === 'storm';
  return (
    <>
      <Field label="Type"><Select<PipeKind> value={pp.kind} onChange={(v) => edit((d) => { d.kind = v; })} options={PIPE_OPTIONS} /></Field>
      <div className="row2">
        <Field label="Diameter"><NumberInput value={pp.diameter} onChange={(v) => edit((d) => { d.diameter = v; })} min={10} max={600} suffix="mm" /></Field>
        {gravity && <Field label="Fall 1 :"><NumberInput value={pp.gradient} onChange={(v) => edit((d) => { d.gradient = v; })} min={0} max={500} /></Field>}
      </div>
      <div className="kv"><span>Length</span><b>{fmtLength(L, p.settings.units, { metres: true })}</b>
        {gravity && pp.gradient > 0 && <><span>Total fall</span><b>{fmtNumber(L / pp.gradient, 0)} mm</b></>}
      </div>
    </>
  );
}

function DimensionProps({ dm, p }: { dm: Dimension; p: Project }) {
  const edit = useEdit<Dimension>(dm.id);
  return (
    <>
      <div className="kv"><span>Length</span><b>{fmtLength(dist(dm.a, dm.b), p.settings.units)}</b></div>
      <Field label="Offset"><LengthInput value={dm.offset} onChange={(v) => edit((d) => { d.offset = v; })} units={p.settings.units} /></Field>
    </>
  );
}

function LabelProps({ l }: { l: Label }) {
  const edit = useEdit<Label>(l.id);
  return (
    <>
      <Field label="Text"><TextInput value={l.text} onChange={(v) => edit((d) => { d.text = v; })} multiline /></Field>
      <Field label="Size on paper"><NumberInput value={l.size} onChange={(v) => edit((d) => { d.size = v; })} min={1} max={20} step={0.5} suffix="mm" /></Field>
    </>
  );
}

function SiteProps({ p }: { p: Project }) {
  const update: Upd = useStore((s) => s.update);
  const units = p.settings.units;
  const b = p.site.boundary;
  return (
    <>
      <div className="kv">
        <span>Erf area</span><b>{fmtArea(erfArea(p), units)}</b>
        <span>Coverage</span><b>{fmtNumber(coveragePct(p), 1)}% (max {p.site.zoning.maxCoveragePct}%)</b>
        <span>Floor area ratio</span><b>{fmtNumber(floorAreaRatio(p), 2)} (max {p.site.zoning.maxFar})</b>
      </div>
      <h4>Boundary edges</h4>
      {b.map((pt, i) => (
        <div key={i} className="row2 tight">
          <span className="muted small">Edge {i + 1} · {fmtLength(dist(pt, b[(i + 1) % b.length]), units, { metres: true })}</span>
          <Select<SiteEdgeKind> value={p.site.edgeKinds[i] ?? 'side'} onChange={(v) => update((d) => { d.site.edgeKinds[i] = v; })}
            options={[{ value: 'street', label: 'Street' }, { value: 'side', label: 'Side' }, { value: 'rear', label: 'Rear' }]} />
        </div>
      ))}
      <button className="btn small" onClick={() => useStore.getState().setTab('project')}>Zoning &amp; building lines…</button>
      <button className="btn small danger" onClick={() => update((d) => { d.site.boundary = []; d.site.edgeKinds = []; })}>Remove boundary</button>
    </>
  );
}

function ElementCost({ id, p }: { id: Id; p: Project }) {
  const takeoff = getTakeoff(p);
  const boq = getBoq(p);
  const { rows, infos, cost } = elementCost(p, takeoff, boq, id);
  const units = p.settings.units;
  if (!rows.length && !infos.length) return null;
  return (
    <Section title={`Materials · ${fmtMoney(cost, boq.currency, 0)}`} defaultOpen>
      <table className="mini-table">
        <tbody>
          {infos.filter((i) => i.unit === 'm3').map((i, k) => (
            <tr key={`i${k}`} className="muted"><td>{i.label}</td><td className="num">{fmtVolume(i.value, units)}</td><td /></tr>
          ))}
          {rows.map(({ entry, material, share }, k) => (
            <tr key={k} title={entry.label}>
              <td>{material?.name ?? entry.materialId}</td>
              <td className="num">{fmtQty(qtyToDisplay(entry.qty, material?.unit ?? '', units))} {material ? unitLabel(UNIT_NAMES[material.unit], units) : ''}</td>
              <td className="num">{fmtMoney(share, boq.currency, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="muted small">Net quantities before waste; costs are shares of the rounded purchase (excl. VAT).</div>
    </Section>
  );
}

function Overview({ p }: { p: Project }) {
  const boq = getBoq(p);
  const comp = getCompliance(p);
  const units = p.settings.units;
  const setTab = useStore((s) => s.setTab);
  return (
    <div className="overview">
      <h2>{p.meta.name}</h2>
      <div className="muted small">{p.meta.buildingType} · occupancy {p.meta.occupancyClass}{p.meta.erfNumber ? ` · Erf ${p.meta.erfNumber}` : ''}</div>
      <div className="kv">
        <span>Gross floor area</span><b>{fmtArea(grossFloorArea(p), units, 1)}</b>
        <span>Coverage</span><b>{p.site.boundary.length >= 3 ? `${fmtNumber(coveragePct(p), 1)}%` : 'no erf drawn'}</b>
        <span>Height</span><b>{fmtLength(buildingHeight(p), units, { metres: true })}</b>
        <span>Materials</span><b>{fmtMoney(boq.materials, boq.currency, 0)}</b>
        <span>Estimate (incl. VAT)</span><b>{fmtMoney(boq.total, boq.currency, 0)}</b>
        <span>Per m²</span><b>{fmtMoney(boq.costPerM2, boq.currency, 0)}</b>
      </div>
      <div className="overview-checks" title="Open plan checks" {...pressable(() => setTab('compliance'))}>
        {comp.errors ? <Badge kind="err">{comp.errors} failing</Badge> : <Badge kind="ok">No failing checks</Badge>}
        {comp.warnings ? <Badge kind="warn">{comp.warnings} warning{comp.warnings === 1 ? '' : 's'}</Badge> : null}
        <Badge kind="muted">{comp.passed}/{comp.applicable} passed</Badge>
      </div>
      <p className="muted small">Select an element to edit it. Pick a tool on the left to start drawing: walls first, then doors and windows, rooms, a floor slab and a roof.</p>
    </div>
  );
}

const TITLES: Record<string, string> = {
  wall: 'Wall', door: 'Door', window: 'Window', room: 'Room', slab: 'Floor slab', roof: 'Roof', column: 'Column', stair: 'Stair',
  fixture: 'Fixture', pipe: 'Pipe / drain', dimension: 'Dimension', label: 'Text label',
};

export function PropertiesPanel() {
  const selection = useStore((s) => s.selection);
  const project = useStore((s) => s.project);
  const committed = useCommittedProject();
  const del = useStore((s) => s.deleteSelection);
  const dup = useStore((s) => s.duplicateSelection);
  const update = useStore((s) => s.update);

  let body: React.ReactNode;
  let title = 'Project';
  if (!selection.length) body = <Overview p={committed} />;
  else if (selection.length === 1 && selection[0] === 'site') {
    title = 'Erf boundary';
    body = <SiteProps p={project} />;
  } else if (selection.length === 1 && project.elements[selection[0]]) {
    const e = project.elements[selection[0]];
    title = TITLES[e.type] ?? e.type;
    const p = project;
    body = (
      <>
        {e.type === 'wall' && <WallProps w={e} p={p} />}
        {(e.type === 'door' || e.type === 'window') && <OpeningProps o={e} p={p} />}
        {e.type === 'room' && <RoomProps r={e} p={p} />}
        {e.type === 'slab' && <SlabProps s={e} p={p} />}
        {e.type === 'roof' && <RoofProps r={e} p={p} />}
        {e.type === 'column' && <ColumnProps c={e} p={p} />}
        {e.type === 'stair' && <StairProps s={e} p={p} />}
        {e.type === 'fixture' && <FixtureProps f={e} p={p} />}
        {e.type === 'pipe' && <PipeProps pp={e} p={p} />}
        {e.type === 'dimension' && <DimensionProps dm={e} p={p} />}
        {e.type === 'label' && <LabelProps l={e} />}
        <ElementCost id={e.id} p={committed} />
      </>
    );
  } else {
    const items = selection.map((id) => project.elements[id]).filter(Boolean);
    const counts = new Map<string, number>();
    for (const it of items) counts.set(it.type, (counts.get(it.type) ?? 0) + 1);
    const walls = items.filter((it): it is Wall => it.type === 'wall');
    title = `${items.length} selected`;
    body = (
      <>
        <ul className="plain">{[...counts].map(([t, n]) => <li key={t}>{n} × {TITLES[t] ?? t}</li>)}</ul>
        {walls.length === items.length && walls.length > 0 && (
          <>
            <Field label="Set wall type">
              <Select value={walls[0].assemblyId} onChange={(v) => update((d) => { for (const w of walls) { const el = d.elements[w.id] as Wall; el.assemblyId = v; const t = project.assemblies[v]?.thickness; if (t) el.thickness = t; } })} options={assemblyOptions(project, 'wall')} />
            </Field>
            <Field label="Set height">
              <LengthInput value={walls[0].height} onChange={(v) => update((d) => { for (const w of walls) (d.elements[w.id] as Wall).height = v; })} units={project.settings.units} min={100} />
            </Field>
          </>
        )}
        <div className="muted small">Total cost of selection is shown in Quantities &amp; cost (filter by element).</div>
      </>
    );
  }

  return (
    <aside className="props-panel" data-testid="properties">
      <header className="props-header">
        <h2>{title}</h2>
        {selection.length > 0 && selection[0] !== 'site' && (
          <span className="props-actions">
            <button className="icon-btn" title="Duplicate (Ctrl+D)" onClick={dup}><Icon name="copy" size={16} /></button>
            <button className="icon-btn danger" title="Delete (Del)" onClick={del}><Icon name="trash" size={16} /></button>
          </span>
        )}
      </header>
      <div className="props-body">{body}</div>
    </aside>
  );
}
