// Assemblies (wall, floor, roof, ceiling and foundation types) and concrete/mortar mixes.
// Each assembly lists components with quantity rules; drawing an element computes its materials.
import { useMemo, useState } from 'react';
import type { Assembly, AssemblyKind, Component, MeasureBasis, Mix, Project } from '../model/types';
import { useStore } from '../state/store';
import { Field, LengthInput, NumberInput, Select, TextInput, Toggle, Badge, Empty, option } from './controls';
import { Icon } from './icons';
import { uid } from '../model/project';
import {
  calcAssembly, ceilingMeasures, foundationMeasures, polygonMeasures, roofElementMeasures, wallMeasures, assemblyRValue,
} from '../materials/calc';
import { purchase } from '../materials/pricing';
import { convert, fmtMoney } from '../model/currency';
import { fmtNumber, fmtQty, fmtVolume } from '../model/units';
import { UNIT_NAMES } from '../materials/defaults';
import { newRoof, newRoom, newWall } from '../model/project';

const KINDS: { value: AssemblyKind; label: string }[] = [
  { value: 'wall', label: 'Walls' }, { value: 'floor', label: 'Floors' }, { value: 'roof', label: 'Roofs' },
  { value: 'ceiling', label: 'Ceilings' }, { value: 'foundation', label: 'Foundations' },
];

const BASES: { value: MeasureBasis; label: string }[] = [
  { value: 'netArea', label: 'Net area (less openings / slope area)' }, { value: 'grossArea', label: 'Gross area' },
  { value: 'planArea', label: 'Plan area' }, { value: 'length', label: 'Length' }, { value: 'perimeter', label: 'Perimeter' },
  { value: 'ridge', label: 'Ridge length' }, { value: 'eaves', label: 'Eaves length' }, { value: 'barge', label: 'Barge / verge length' },
  { value: 'hips', label: 'Hip length' }, { value: 'openings', label: 'Number of openings' },
];

const COMPONENT_KINDS: { value: Component['kind']; label: string; help: string }[] = [
  { value: 'masonry', label: 'Masonry units + mortar', help: 'Bricks or blocks per m² from the unit size and joints, plus mortar' },
  { value: 'layer', label: 'Layer (concrete, plaster, screed, fill)', help: 'Volume = area × thickness, split into mix ingredients' },
  { value: 'cover', label: 'Covering (paint, tiles, boards, sheeting)', help: 'Area ÷ coverage per unit' },
  { value: 'linear', label: 'Linear item (DPC, brickforce, gutters)', help: 'Length ÷ length per unit, or cut from stock lengths' },
  { value: 'members', label: 'Members at centres (trusses, battens)', help: 'Count from spacing, each member cut from stock lengths' },
  { value: 'count', label: 'Count (per element, opening, m², m)', help: 'Fixed quantity per measure' },
  { value: 'lintel', label: 'Lintels over openings', help: 'Opening width + bearings, one per skin' },
];

function newComponent(kind: Component['kind'], p: Project): Component {
  const firstMat = Object.keys(p.materials)[0];
  const id = uid('c');
  switch (kind) {
    case 'masonry': return { id, kind, label: 'Brickwork', materialId: 'brick-clay-stock', skins: 1, joint: 10, collarJoint: 10, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 50 };
    case 'layer': return { id, kind, label: 'Layer', mixId: 'mix-plaster', thickness: 15, sides: 1, basis: 'area' };
    case 'cover': return { id, kind, label: 'Covering', materialId: 'paint-int', basis: 'netArea', sides: 1, coats: 1 };
    case 'linear': return { id, kind, label: 'Linear item', materialId: 'dpc-115', basis: 'length', multiplier: 1, rowSpacing: 0 };
    case 'members': return { id, kind, label: 'Members', materialId: 'pine-38x38', spacing: 600, spacedAlong: 'length', memberLength: 'span', perSlope: false };
    case 'count': return { id, kind, label: 'Item', materialId: firstMat, per: 'element', qty: 1 };
    case 'lintel': return { id, kind, label: 'Lintels', materialId: 'lintel-psc', bearing: 190, perSkin: true, skins: 1 };
  }
}

function MaterialSelect({ value, onChange, p, label }: { value: string; onChange: (v: string) => void; p: Project; label?: string }) {
  const opts = Object.values(p.materials).sort((a, b) => a.category.localeCompare(b.category) || a.name.localeCompare(b.name))
    .map((m) => ({ value: m.id, label: m.name, group: m.category }));
  return <Select value={value} onChange={onChange} options={opts} label={label} />;
}

function MixSelect({ value, onChange, p, label }: { value: string; onChange: (v: string) => void; p: Project; label?: string }) {
  return <Select value={value} onChange={onChange} options={Object.values(p.mixes).map((m) => ({ value: m.id, label: m.name }))} label={label} />;
}

function ComponentEditor({ c, p, onChange, onRemove, onMove }: {
  c: Component; p: Project; onChange: (fn: (d: Component) => void) => void; onRemove: () => void; onMove: (dir: -1 | 1) => void;
}) {
  const kindInfo = COMPONENT_KINDS.find((k) => k.value === c.kind);
  return (
    <div className="component">
      <div className="component-head">
        <span className="kind-tag">{kindInfo?.label}</span>
        <TextInput value={c.label} onChange={(v) => onChange((d) => { d.label = v; })} label={`${kindInfo?.label ?? 'Component'} name`} />
        <button className="icon-btn" title={`Move "${c.label}" up`} onClick={() => onMove(-1)}>↑</button>
        <button className="icon-btn" title={`Move "${c.label}" down`} onClick={() => onMove(1)}>↓</button>
        <button className="icon-btn danger" title={`Remove "${c.label}"`} onClick={onRemove}><Icon name="x" size={14} /></button>
      </div>
      <div className="component-body">
        {c.kind === 'masonry' && (
          <>
            <Field label="Unit"><MaterialSelect value={c.materialId} onChange={(v) => onChange((d) => { (d as typeof c).materialId = v; })} p={p} /></Field>
            <Field label="Skins"><NumberInput value={c.skins} onChange={(v) => onChange((d) => { (d as typeof c).skins = Math.max(1, Math.round(v)); })} min={1} max={4} /></Field>
            <Field label="Joint (mm)"><NumberInput value={c.joint} onChange={(v) => onChange((d) => { (d as typeof c).joint = v; })} min={0} max={30} /></Field>
            <Field label="Collar joint (mm)"><NumberInput value={c.collarJoint} onChange={(v) => onChange((d) => { (d as typeof c).collarJoint = v; })} min={0} max={100} /></Field>
            <Field label="Mortar"><MixSelect value={c.mortarMixId} onChange={(v) => onChange((d) => { (d as typeof c).mortarMixId = v; })} p={p} /></Field>
            <Field label="Mortar allowance"><NumberInput value={c.mortarAllowancePct} onChange={(v) => onChange((d) => { (d as typeof c).mortarAllowancePct = v; })} min={0} max={200} suffix="%" /></Field>
            <Field label="Custom unit size L×W×H (mm)" hint="Leave 0 to use the material's standard size">
              <div className="row3">
                {(['length', 'width', 'height'] as const).map((k) => (
                  <NumberInput key={k} label={`Custom unit ${k} (mm)`} value={c.sizeOverride?.[k] ?? 0} onChange={(v) => onChange((d) => {
                    const dd = d as typeof c;
                    const base = dd.sizeOverride ?? p.materials[dd.materialId]?.size ?? { length: 222, width: 106, height: 73 };
                    const next = { ...base, [k]: v };
                    dd.sizeOverride = next.length && next.width && next.height ? next : undefined;
                  })} min={0} />
                ))}
              </div>
            </Field>
            {c.foundationHeight !== undefined && (
              <Field label="Foundation wall height (mm)"><NumberInput value={c.foundationHeight} onChange={(v) => onChange((d) => { (d as typeof c).foundationHeight = v; })} min={0} /></Field>
            )}
          </>
        )}
        {c.kind === 'layer' && (
          <>
            <Field label="Made of">
              <Select value={c.mixId ? `mix:${c.mixId}` : `mat:${c.materialId ?? ''}`} onChange={(v) => onChange((d) => {
                const dd = d as typeof c;
                if (v.startsWith('mix:')) { dd.mixId = v.slice(4); dd.materialId = undefined; } else { dd.materialId = v.slice(4); dd.mixId = undefined; }
              })} options={[
                ...Object.values(p.mixes).map((m) => ({ value: `mix:${m.id}`, label: m.name, group: 'Mixes' })),
                ...Object.values(p.materials).filter((m) => m.unit === 'm3').map((m) => ({ value: `mat:${m.id}`, label: m.name, group: 'Bulk materials' })),
              ]} />
            </Field>
            <Field label="Thickness (mm)"><NumberInput value={c.thickness} onChange={(v) => onChange((d) => { (d as typeof c).thickness = v; })} min={0} /></Field>
            <Field label="Basis"><Select value={c.basis} onChange={(v) => onChange((d) => { (d as typeof c).basis = v; })} options={[{ value: 'area', label: 'Area' }, { value: 'strip', label: 'Strip (length × width)' }]} /></Field>
            {c.basis === 'strip'
              ? <Field label="Strip width (mm)"><NumberInput value={c.width ?? 0} onChange={(v) => onChange((d) => { (d as typeof c).width = v; })} min={0} /></Field>
              : <Field label="Sides"><NumberInput value={c.sides} onChange={(v) => onChange((d) => { (d as typeof c).sides = v; })} min={1} max={2} /></Field>}
          </>
        )}
        {c.kind === 'cover' && (
          <>
            <Field label="Material"><MaterialSelect value={c.materialId} onChange={(v) => onChange((d) => { (d as typeof c).materialId = v; })} p={p} /></Field>
            <Field label="Measured on"><Select value={c.basis} onChange={(v) => onChange((d) => { (d as typeof c).basis = v; })} options={BASES} /></Field>
            <Field label="Sides"><NumberInput value={c.sides} onChange={(v) => onChange((d) => { (d as typeof c).sides = v; })} min={1} max={2} /></Field>
            <Field label="Coats"><NumberInput value={c.coats} onChange={(v) => onChange((d) => { (d as typeof c).coats = v; })} min={1} max={5} /></Field>
            <Field label="Coverage override" hint="Area per unit; 0 uses the material"><NumberInput value={c.coverageOverride ?? 0} onChange={(v) => onChange((d) => { (d as typeof c).coverageOverride = v || undefined; })} min={0} step={0.1} /></Field>
          </>
        )}
        {c.kind === 'linear' && (
          <>
            <Field label="Material"><MaterialSelect value={c.materialId} onChange={(v) => onChange((d) => { (d as typeof c).materialId = v; })} p={p} /></Field>
            <Field label="Measured on"><Select value={c.basis} onChange={(v) => onChange((d) => { (d as typeof c).basis = v; })} options={BASES} /></Field>
            <Field label="Multiplier"><NumberInput value={c.multiplier} onChange={(v) => onChange((d) => { (d as typeof c).multiplier = v; })} min={0} step={1} /></Field>
            <Field label="Rows every (mm)" hint="Walls: e.g. brickforce every 4th course ≈ 340 mm; 0 = once"><NumberInput value={c.rowSpacing} onChange={(v) => onChange((d) => { (d as typeof c).rowSpacing = v; })} min={0} /></Field>
          </>
        )}
        {c.kind === 'members' && (
          <>
            <Field label="Material"><MaterialSelect value={c.materialId} onChange={(v) => onChange((d) => { (d as typeof c).materialId = v; })} p={p} /></Field>
            <Field label="Spacing (mm c/c)"><NumberInput value={c.spacing} onChange={(v) => onChange((d) => { (d as typeof c).spacing = v; })} min={50} /></Field>
            <Field label="Spaced along"><Select value={c.spacedAlong} onChange={(v) => onChange((d) => { (d as typeof c).spacedAlong = v; })} options={[{ value: 'length', label: 'Length' }, { value: 'span', label: 'Span' }, { value: 'rafter', label: 'Rafter (up the slope)' }]} /></Field>
            <Field label="Each member is"><Select value={c.memberLength} onChange={(v) => onChange((d) => { (d as typeof c).memberLength = v; })} options={[{ value: 'span', label: 'Span (walls: height)' }, { value: 'length', label: 'Length / row length' }, { value: 'rafter', label: 'Rafter length' }, { value: 'fixed', label: 'Fixed length' }]} /></Field>
            {c.memberLength === 'fixed' && <Field label="Fixed length (mm)"><NumberInput value={c.fixedLength ?? 0} onChange={(v) => onChange((d) => { (d as typeof c).fixedLength = v; })} min={0} /></Field>}
          </>
        )}
        {c.kind === 'count' && (
          <>
            <Field label="Material"><MaterialSelect value={c.materialId} onChange={(v) => onChange((d) => { (d as typeof c).materialId = v; })} p={p} /></Field>
            <Field label="Quantity"><NumberInput value={c.qty} onChange={(v) => onChange((d) => { (d as typeof c).qty = v; })} min={0} step={0.5} /></Field>
            <Field label="Per"><Select value={c.per} onChange={(v) => onChange((d) => { (d as typeof c).per = v; })} options={[{ value: 'element', label: 'Element' }, { value: 'opening', label: 'Opening' }, { value: 'm2', label: 'm² (net area)' }, { value: 'm', label: 'm (length)' }, { value: 'truss', label: 'Truss' }]} /></Field>
          </>
        )}
        {c.kind === 'lintel' && (
          <>
            <Field label="Lintel"><MaterialSelect value={c.materialId} onChange={(v) => onChange((d) => { (d as typeof c).materialId = v; })} p={p} /></Field>
            <Field label="Bearing each end (mm)"><NumberInput value={c.bearing} onChange={(v) => onChange((d) => { (d as typeof c).bearing = v; })} min={0} /></Field>
            <Field label="Skins"><NumberInput value={c.skins} onChange={(v) => onChange((d) => { (d as typeof c).skins = Math.max(1, Math.round(v)); })} min={1} max={4} /></Field>
            <Toggle checked={c.perSkin} onChange={(v) => onChange((d) => { (d as typeof c).perSkin = v; })} label="One lintel per skin" />
          </>
        )}
        {(() => {
          const matId = 'materialId' in c ? c.materialId : undefined;
          const def = matId ? p.materials[matId]?.wastePct ?? 0 : 0;
          return (
            <Field label="Waste allowance" hint={c.wastePct === undefined ? `Material default (${def}%)` : `Overrides the material's ${def}%`}>
              <div className="row-inline">
                <NumberInput value={c.wastePct ?? def} onChange={(v) => onChange((d) => { d.wastePct = v; })} min={0} max={100} suffix="%" />
                {c.wastePct !== undefined && <button className="btn small" onClick={() => onChange((d) => { d.wastePct = undefined; })}>Default</button>}
              </div>
            </Field>
          );
        })()}
      </div>
      <div className="muted small">{kindInfo?.help}</div>
    </div>
  );
}

/** Try an assembly on a sample element of chosen size. */
function SampleCalc({ a, p }: { a: Assembly; p: Project }) {
  const units = p.settings.units;
  const [L, setL] = useState(5000);
  const [H, setH] = useState(a.kind === 'wall' ? 2700 : 4000);
  const [openings, setOpenings] = useState(1);
  const result = useMemo(() => {
    const ctx = { materials: p.materials, mixes: p.mixes };
    let measures;
    if (a.kind === 'wall') {
      const w = newWall('x', { x: 0, y: 0 }, { x: L, y: 0 }, { height: H, thickness: a.thickness });
      const ops = Array.from({ length: openings }, (_, i) => ({ id: `o${i}`, type: 'window', wallId: w.id, width: 1200, height: 1200, sill: 900 } as never));
      measures = wallMeasures(w, ops);
    } else if (a.kind === 'roof') measures = roofElementMeasures(newRoof('x', { x: 0, y: 0 }, L, H, { overhang: 600 }));
    else if (a.kind === 'foundation') measures = foundationMeasures(newWall('x', { x: 0, y: 0 }, { x: L, y: 0 }));
    else if (a.kind === 'ceiling') measures = ceilingMeasures(newRoom('x', [{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: H }, { x: 0, y: H }]));
    else measures = polygonMeasures([{ x: 0, y: 0 }, { x: L, y: 0 }, { x: L, y: H }, { x: 0, y: H }]);
    const res = calcAssembly(a, measures, ctx, { heightMm: H });
    const byMat = new Map<string, { qty: number; wastePct: number; lengths?: number[] }[]>();
    for (const l of res.lines) byMat.set(l.materialId, [...(byMat.get(l.materialId) ?? []), l]);
    const cur = p.settings.currency;
    const rows = [...byMat].map(([mid, list]) => {
      const m = p.materials[mid];
      if (!m) return null;
      const pur = purchase(m, list);
      const vatDiv = p.settings.pricesIncludeVat ? 1 + p.settings.vatRate : 1;
      return { m, net: list.reduce((s, x) => s + x.qty, 0), pur, cost: convert(pur.cost / vatDiv, m.currency, cur, p.settings.zarPerUnit) };
    }).filter(Boolean) as { m: typeof p.materials[string]; net: number; pur: ReturnType<typeof purchase>; cost: number }[];
    return { rows, infos: res.infos, measures, total: rows.reduce((s, r) => s + (Number.isFinite(r.cost) ? r.cost : 0), 0) };
  }, [a, p, L, H, openings]);
  const dims = a.kind === 'wall' ? ['Length', 'Height'] : a.kind === 'roof' ? ['Length (ridge)', 'Span'] : a.kind === 'foundation' ? ['Length', ''] : ['Length', 'Width'];
  const areaLabel = a.kind === 'wall' ? `${fmtNumber(result.measures.netArea, 2)} m² net` : a.kind === 'roof' ? `${fmtNumber(result.measures.netArea, 2)} m² roof` : a.kind === 'foundation' ? `${fmtNumber(result.measures.length, 2)} m` : `${fmtNumber(result.measures.netArea, 2)} m²`;
  return (
    <div className="sample">
      <h3>Try it: material calculator</h3>
      <div className="row3">
        <Field label={dims[0]}><LengthInput value={L} onChange={setL} units={units} min={100} /></Field>
        {dims[1] && <Field label={dims[1]}><LengthInput value={H} onChange={setH} units={units} min={100} /></Field>}
        {a.kind === 'wall' && <Field label="1200×1200 windows"><NumberInput value={openings} onChange={(v) => setOpenings(Math.max(0, Math.round(v)))} min={0} max={20} /></Field>}
      </div>
      <div className="muted small">{areaLabel} · estimate {fmtMoney(result.total, p.settings.currency, 0)} excl. VAT</div>
      <table className="mini-table">
        <thead><tr><th>Material</th><th className="num">Net</th><th>Buy</th><th className="num">Cost</th></tr></thead>
        <tbody>
          {result.infos.filter((i) => i.unit === 'm3').map((i, k) => <tr key={`i${k}`} className="muted"><td colSpan={4}>{i.label}: {fmtVolume(i.value, units)}</td></tr>)}
          {result.rows.map((r) => (
            <tr key={r.m.id}>
              <td>{r.m.name}</td>
              <td className="num">{fmtQty(r.net)} {UNIT_NAMES[r.m.unit]}</td>
              <td>{r.pur.text}</td>
              <td className="num">{fmtMoney(r.cost, p.settings.currency, 0)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function AssemblyEditor({ a }: { a: Assembly }) {
  const update = useStore((s) => s.update);
  const p = useStore((s) => s.project);
  const edit = (fn: (d: Assembly) => void) => update((d) => {
    const x = d.assemblies[a.id];
    if (x) fn(x as Assembly);
  });
  const [addKind, setAddKind] = useState<Component['kind']>('cover');
  const used = Object.values(p.elements).filter((e) => ('assemblyId' in e && e.assemblyId === a.id) || ('ceilingId' in e && e.ceilingId === a.id) || ('foundationId' in e && e.foundationId === a.id)).length;
  const r = assemblyRValue(a, p.materials);
  return (
    <div className="editor-form">
      <div className="form-head">
        <h2>{a.name}</h2>
        {a.builtIn ? <Badge kind="info">Standard</Badge> : <Badge kind="muted">Custom</Badge>}
        <Badge kind="muted">{used} element(s)</Badge>
      </div>
      <div className="grid2">
        <Field label="Name" wide><TextInput value={a.name} onChange={(v) => edit((d) => { d.name = v; })} /></Field>
        <Field label="Description" wide><TextInput value={a.description} onChange={(v) => edit((d) => { d.description = v; })} multiline /></Field>
        <Field label="Nominal thickness (mm)"><NumberInput value={a.thickness} onChange={(v) => edit((d) => { d.thickness = v; })} min={0} /></Field>
        <Field label="Colour (2D/3D)"><input type="color" value={a.color} onChange={(e) => edit((d) => { d.color = e.target.value; })} /></Field>
        {a.kind === 'wall' && (
          <>
            <Toggle checked={a.masonry ?? false} onChange={(v) => edit((d) => { d.masonry = v; })} label="Masonry wall (Part K checks)" />
            <Toggle checked={a.hasDpc ?? false} onChange={(v) => edit((d) => { d.hasDpc = v; })} label="Has damp-proof course" />
          </>
        )}
        {a.kind === 'floor' && <Toggle checked={a.hasDpm ?? false} onChange={(v) => edit((d) => { d.hasDpm = v; })} label="Has damp-proof membrane" />}
        {a.kind === 'roof' && (
          <Field label="Covering (Part L)">
            <Select value={a.roofCovering ?? 'concrete-tile'} onChange={(v) => edit((d) => { d.roofCovering = v as Assembly['roofCovering']; })}
              options={[{ value: 'concrete-tile', label: 'Concrete tiles' }, { value: 'clay-tile', label: 'Clay tiles' }, { value: 'metal-sheet', label: 'Metal sheeting' },
                { value: 'fibre-cement', label: 'Fibre-cement sheeting' }, { value: 'membrane', label: 'Membrane (flat)' }, { value: 'thatch', label: 'Thatch' }, { value: 'slate', label: 'Slate' }]} />
          </Field>
        )}
        {(a.kind === 'ceiling' || a.kind === 'roof') && (
          <Field label="Declared R-value (m²K/W)" hint={`Estimated from layers: ${fmtNumber(r, 2)}`}>
            <NumberInput value={a.rValue ?? 0} onChange={(v) => edit((d) => { d.rValue = v || undefined; })} min={0} step={0.1} />
          </Field>
        )}
      </div>
      <h3>Components</h3>
      {a.components.map((c, i) => (
        <ComponentEditor key={c.id} c={c} p={p}
          onChange={(fn) => edit((d) => { fn(d.components[i]); })}
          onRemove={() => edit((d) => { d.components.splice(i, 1); })}
          onMove={(dir) => edit((d) => {
            const j = i + dir;
            if (j < 0 || j >= d.components.length) return;
            [d.components[i], d.components[j]] = [d.components[j], d.components[i]];
          })} />
      ))}
      <div className="btn-row">
        <select value={addKind} onChange={(e) => setAddKind(e.target.value as Component['kind'])} aria-label="Kind of component to add">
          {COMPONENT_KINDS.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
        </select>
        <button className="btn small" onClick={() => edit((d) => { d.components.push(newComponent(addKind, p)); })}><Icon name="plus" size={14} /> Add component</button>
      </div>
      <SampleCalc a={a} p={p} />
    </div>
  );
}

function MixEditor({ m }: { m: Mix }) {
  const update = useStore((s) => s.update);
  const p = useStore((s) => s.project);
  const edit = (fn: (d: Mix) => void) => update((d) => {
    const x = d.mixes[m.id];
    if (x) fn(x as Mix);
  });
  return (
    <div className="editor-form">
      <div className="form-head"><h2>{m.name}</h2>{m.builtIn ? <Badge kind="info">Standard</Badge> : <Badge kind="muted">Custom</Badge>}</div>
      <div className="grid2">
        <Field label="Name" wide><TextInput value={m.name} onChange={(v) => edit((d) => { d.name = v; })} /></Field>
        <Field label="Kind"><Select value={m.kind} onChange={(v) => edit((d) => { d.kind = v; })} options={[{ value: 'concrete', label: 'Concrete' }, { value: 'mortar', label: 'Mortar' }, { value: 'plaster', label: 'Plaster' }, { value: 'screed', label: 'Screed' }]} /></Field>
        <Field label="Strength (MPa)"><NumberInput value={m.strengthMpa ?? 0} onChange={(v) => edit((d) => { d.strengthMpa = v || undefined; })} min={0} /></Field>
        <Field label="Notes" wide><TextInput value={m.notes} onChange={(v) => edit((d) => { d.notes = v; })} multiline /></Field>
      </div>
      <h3>Ingredients per m³ of {m.kind}</h3>
      {m.constituents.map((c, i) => (
        <div key={i} className="bulk-row">
          <MaterialSelect value={c.materialId} onChange={(v) => edit((d) => { d.constituents[i].materialId = v; })} p={p} label={`Ingredient ${i + 1}`} />
          <NumberInput value={c.perM3} onChange={(v) => edit((d) => { d.constituents[i].perM3 = v; })} min={0} step={0.05} suffix={UNIT_NAMES[p.materials[c.materialId]?.unit ?? 'each']} label={`Ingredient ${i + 1}: quantity per m³`} />
          <button className="icon-btn danger" title={`Remove ingredient ${i + 1}`} onClick={() => edit((d) => { d.constituents.splice(i, 1); })}><Icon name="x" size={14} /></button>
        </div>
      ))}
      <button className="btn small" onClick={() => edit((d) => { d.constituents.push({ materialId: 'cement-42', perM3: 1 }); })}><Icon name="plus" size={14} /> Add ingredient</button>
    </div>
  );
}

export function AssembliesTab() {
  const p = useStore((s) => s.project);
  const update = useStore((s) => s.update);
  const toast = useStore((s) => s.toast);
  const [sel, setSel] = useState<{ type: 'asm' | 'mix'; id: string } | null>(() => {
    const first = Object.values(p.assemblies).find((a) => a.kind === 'wall');
    return first ? { type: 'asm', id: first.id } : null;
  });

  const add = (kind: AssemblyKind) => {
    const id = uid('asm');
    update((d) => {
      d.assemblies[id] = { id, name: `New ${kind} type`, kind, description: '', thickness: kind === 'wall' ? 230 : 100, color: '#d6d3d1', components: [] };
    });
    setSel({ type: 'asm', id });
  };
  const duplicate = () => {
    if (!sel) return;
    const id = uid(sel.type);
    // clone the committed objects: drafts inside update() are proxies, which structuredClone refuses
    if (sel.type === 'asm') {
      const a = p.assemblies[sel.id];
      if (!a) return;
      const copy: Assembly = { ...structuredClone(a), id, name: `${a.name} (copy)`, builtIn: false, components: a.components.map((c) => ({ ...structuredClone(c), id: uid('c') })) };
      update((d) => { d.assemblies[id] = copy; });
    } else {
      const m = p.mixes[sel.id];
      if (!m) return;
      const copy: Mix = { ...structuredClone(m), id, name: `${m.name} (copy)`, builtIn: false };
      update((d) => { d.mixes[id] = copy; });
    }
    setSel({ type: sel.type, id });
  };
  const remove = () => {
    if (!sel) return;
    if (sel.type === 'asm') {
      const used = Object.values(p.elements).some((e) => ('assemblyId' in e && e.assemblyId === sel.id) || ('ceilingId' in e && e.ceilingId === sel.id) || ('foundationId' in e && e.foundationId === sel.id));
      if (used) { toast('This type is used by elements. Change them first.', 'error'); return; }
      update((d) => { delete d.assemblies[sel.id]; });
    } else {
      const used = Object.values(p.assemblies).some((a) => a.components.some((c) => (c.kind === 'layer' && c.mixId === sel.id) || (c.kind === 'masonry' && c.mortarMixId === sel.id)));
      if (used) { toast('This mix is used by an assembly.', 'error'); return; }
      update((d) => { delete d.mixes[sel.id]; });
    }
    setSel(null);
  };
  const addMix = () => {
    const id = uid('mix');
    update((d) => { d.mixes[id] = { id, name: 'New mix', kind: 'concrete', constituents: [], notes: '' }; });
    setSel({ type: 'mix', id });
  };

  const current = sel?.type === 'asm' ? p.assemblies[sel.id] : null;
  const currentMix = sel?.type === 'mix' ? p.mixes[sel.id] : null;
  return (
    <div className="split-tab">
      <aside className="list-pane">
        <div className="list-actions">
          <button className="btn small" onClick={duplicate} disabled={!sel}>Duplicate</button>
          <button className="btn small danger" onClick={remove} disabled={!sel}>Delete</button>
        </div>
        <div className="item-groups">
          {KINDS.map((k) => (
            <div key={k.value}>
              <div className="group-title">{k.label}<button className="icon-btn" title={`New ${k.value} type`} onClick={() => add(k.value)}><Icon name="plus" size={14} /></button></div>
              <ul className="item-list" role="listbox" aria-label={k.label}>
                {Object.values(p.assemblies).filter((a) => a.kind === k.value).map((a) => (
                  <li key={a.id} className={sel?.id === a.id ? 'active' : ''} {...option(() => setSel({ type: 'asm', id: a.id }), sel?.id === a.id)}>
                    <span className="swatch" style={{ background: a.color }} />
                    <span className="grow">{a.name}</span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
          <div>
            <div className="group-title">Mixes (concrete, mortar, plaster)<button className="icon-btn" title="New mix" onClick={addMix}><Icon name="plus" size={14} /></button></div>
            <ul className="item-list" role="listbox" aria-label="Mixes">
              {Object.values(p.mixes).map((m) => (
                <li key={m.id} className={sel?.id === m.id ? 'active' : ''} {...option(() => setSel({ type: 'mix', id: m.id }), sel?.id === m.id)}><span className="grow">{m.name}</span></li>
              ))}
            </ul>
          </div>
        </div>
      </aside>
      <main className="detail-pane">
        {current ? <AssemblyEditor a={current} /> : currentMix ? <MixEditor m={currentMix} /> : (
          <Empty title="Assemblies: grouped structures">
            <p>An assembly describes how a wall, floor, roof, ceiling or foundation is built: which materials it uses and how much per m², per metre or per opening.</p>
            <p>When you draw a wall with an assembly, ErfZero works out the bricks, mortar (cement and sand), brickforce, DPC, lintels, plaster and paint from its size and openings. Floors, roofs, ceilings and footings work the same way.</p>
            <p>Select an assembly to edit it and try it on a sample size, or press + to make your own.</p>
          </Empty>
        )}
      </main>
    </div>
  );
}
