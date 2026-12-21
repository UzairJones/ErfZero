// Materials library: standard and custom materials, sizes, coverage, single and bulk prices.
import { useMemo, useState } from 'react';
import type { BulkPrice, Material, MaterialCategory, Project, PurchaseUnit } from '../model/types';
import { useStore } from '../state/store';
import { Field, NumberInput, Select, TextInput, Badge, Empty, option } from './controls';
import { Icon } from './icons';
import { allCurrencyCodes, convert, fmtMoney, hasRate } from '../model/currency';
import { DEFAULT_MATERIALS, UNIT_NAMES } from '../materials/defaults';
import { uid } from '../model/project';
import { erf } from '../bridge';
import { materialsToCsv, materialsFromCsv } from '../export/csv';

export const CATEGORIES: MaterialCategory[] = [
  'Masonry', 'Cement & aggregates', 'Concrete & steel', 'Timber', 'Roofing', 'Ceilings & insulation', 'Finishes',
  'Waterproofing', 'Doors & windows', 'Plumbing', 'Electrical', 'Other',
];

const UNITS = Object.keys(UNIT_NAMES) as PurchaseUnit[];

/** Where a material is used (assemblies, mixes, elements). */
export function materialUsage(p: Project, id: string): string[] {
  const out: string[] = [];
  for (const a of Object.values(p.assemblies)) {
    if (a.components.some((c) => ('materialId' in c && c.materialId === id))) out.push(`Assembly: ${a.name}`);
  }
  for (const m of Object.values(p.mixes)) if (m.constituents.some((c) => c.materialId === id)) out.push(`Mix: ${m.name}`);
  const n = Object.values(p.elements).filter((e) => 'materialId' in e && (e as { materialId: string | null }).materialId === id).length;
  if (n) out.push(`${n} element(s)`);
  return out;
}

function MaterialEditor({ m }: { m: Material }) {
  const update = useStore((s) => s.update);
  const project = useStore((s) => s.project);
  const edit = (fn: (d: Material) => void) => update((d) => {
    const x = d.materials[m.id];
    if (x) fn(x as Material);
  });
  const usage = materialUsage(project, m.id);
  const cur = project.settings.currency;
  const inDisplay = convert(m.price, m.currency, cur, project.settings.zarPerUnit);
  const builtin = DEFAULT_MATERIALS.find((x) => x.id === m.id);
  return (
    <div className="editor-form">
      <div className="form-head">
        <h2>{m.name}</h2>
        {m.builtIn ? <Badge kind="info">Standard</Badge> : <Badge kind="muted">Custom</Badge>}
      </div>
      <div className="grid2">
        <Field label="Name" wide><TextInput value={m.name} onChange={(v) => edit((d) => { d.name = v; })} /></Field>
        <Field label="Category"><Select<MaterialCategory> value={m.category} onChange={(v) => edit((d) => { d.category = v; })} options={CATEGORIES.map((c) => ({ value: c, label: c }))} /></Field>
        <Field label="Purchase unit"><Select<PurchaseUnit> value={m.unit} onChange={(v) => edit((d) => { d.unit = v; })} options={UNITS.map((u) => ({ value: u, label: UNIT_NAMES[u] }))} /></Field>
        <Field label="Smallest purchase" hint="Increment, e.g. 0.5 m³ of sand, 5 L of paint"><NumberInput value={m.increment} onChange={(v) => edit((d) => { d.increment = v; })} min={0.001} step={0.5} /></Field>
        <Field label="Waste allowance"><NumberInput value={m.wastePct} onChange={(v) => edit((d) => { d.wastePct = v; })} min={0} max={100} suffix="%" /></Field>
      </div>

      <h3>Size</h3>
      <div className="grid3">
        <Field label="Length (mm)"><NumberInput value={m.size?.length ?? 0} onChange={(v) => edit((d) => { d.size = { length: v, width: d.size?.width ?? 0, height: d.size?.height ?? 0 }; })} min={0} /></Field>
        <Field label="Width (mm)"><NumberInput value={m.size?.width ?? 0} onChange={(v) => edit((d) => { d.size = { length: d.size?.length ?? 0, width: v, height: d.size?.height ?? 0 }; })} min={0} /></Field>
        <Field label="Height / thickness (mm)"><NumberInput value={m.size?.height ?? 0} onChange={(v) => edit((d) => { d.size = { length: d.size?.length ?? 0, width: d.size?.width ?? 0, height: v }; })} min={0} /></Field>
        <Field label="Coverage per unit" hint="e.g. 8 m²/L paint, 20 m per roll, 1.44 m² per box">
          <NumberInput value={m.coverage ?? 0} onChange={(v) => edit((d) => { d.coverage = v || undefined; })} min={0} step={0.1} />
        </Field>
        <Field label="Coverage unit">
          <Select value={m.coverageUnit ?? ''} onChange={(v) => edit((d) => { d.coverageUnit = (v || undefined) as Material['coverageUnit']; })}
            options={[{ value: '', label: '—' }, { value: 'm2', label: 'm²' }, { value: 'm', label: 'm' }, { value: 'm3', label: 'm³' }, { value: 'kg', label: 'kg' }]} />
        </Field>
        <Field label="Standard lengths (m)" hint="Comma separated; members are cut from these">
          <TextInput value={(m.standardLengths ?? []).join(', ')} onChange={(v) => edit((d) => {
            const list = v.split(/[,;\s]+/).map(parseFloat).filter((x) => x > 0);
            d.standardLengths = list.length ? list : undefined;
          })} placeholder="e.g. 3.0, 3.6, 4.2, 4.8, 6.0" />
        </Field>
      </div>

      <h3>Price</h3>
      <div className="grid3">
        <Field label={`Price per ${UNIT_NAMES[m.unit]}`}><NumberInput value={m.price} onChange={(v) => edit((d) => { d.price = v; })} min={0} step={1} decimals={2} /></Field>
        <Field label="Currency">
          <Select value={m.currency} onChange={(v) => edit((d) => { d.currency = v; })} options={allCurrencyCodes().map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label={`In ${cur}`}>
          <div className="readout">{hasRate(m.currency, project.settings.zarPerUnit) ? fmtMoney(inDisplay, cur) : <span className="txt-err">No rate for {m.currency}</span>}</div>
        </Field>
      </div>
      <div className="bulk">
        <div className="bulk-head"><b>Bulk prices</b><span className="muted small">Packs, pallets or truck loads. The estimate buys the cheapest mix.</span></div>
        {m.bulk.map((b, i) => (
          <div key={i} className="bulk-row">
            <TextInput value={b.label} onChange={(v) => edit((d) => { d.bulk[i].label = v; })} placeholder="Pallet (500)" label={`Bulk price ${i + 1}: pack name`} />
            <NumberInput value={b.qty} onChange={(v) => edit((d) => { d.bulk[i].qty = v; })} min={0.001} suffix={UNIT_NAMES[m.unit]} label={`Bulk price ${i + 1}: quantity`} />
            <NumberInput value={b.price} onChange={(v) => edit((d) => { d.bulk[i].price = v; })} min={0} suffix={m.currency} decimals={2} label={`Bulk price ${i + 1}: price`} />
            <span className="muted small">{b.qty > 0 ? `${fmtMoney(b.price / b.qty, m.currency)} / ${UNIT_NAMES[m.unit]}` : ''}</span>
            <button className="icon-btn danger" onClick={() => edit((d) => { d.bulk.splice(i, 1); })} title={`Remove bulk price ${i + 1}`}><Icon name="x" size={14} /></button>
          </div>
        ))}
        <button className="btn small" onClick={() => edit((d) => { d.bulk.push({ label: 'Bulk pack', qty: 10, price: d.price * 9 } as BulkPrice); })}><Icon name="plus" size={14} /> Add bulk price</button>
      </div>

      <h3>Details</h3>
      <div className="grid2">
        <Field label="Supplier"><TextInput value={m.supplier} onChange={(v) => edit((d) => { d.supplier = v; })} /></Field>
        <Field label="Supplier code / SKU"><TextInput value={m.sku} onChange={(v) => edit((d) => { d.sku = v; })} /></Field>
        <Field label="R-value (m²K/W)" hint="Insulation products"><NumberInput value={m.rValue ?? 0} onChange={(v) => edit((d) => { d.rValue = v || undefined; })} min={0} step={0.1} /></Field>
        <Field label="Conductivity λ (W/m·K)"><NumberInput value={m.conductivity ?? 0} onChange={(v) => edit((d) => { d.conductivity = v || undefined; })} min={0} step={0.01} /></Field>
        <Field label="3D colour"><input type="color" value={m.color ?? '#cccccc'} onChange={(e) => edit((d) => { d.color = e.target.value; })} /></Field>
        <Field label="Notes" wide><TextInput value={m.notes} onChange={(v) => edit((d) => { d.notes = v; })} multiline /></Field>
      </div>
      <div className="muted small">Used by: {usage.length ? usage.join(' · ') : 'nothing yet'}</div>
      {builtin && (
        <button className="btn small" onClick={() => edit((d) => { Object.assign(d, structuredClone(builtin)); })}>Reset to standard values</button>
      )}
    </div>
  );
}

export function MaterialsTab() {
  const project = useStore((s) => s.project);
  const update = useStore((s) => s.update);
  const toast = useStore((s) => s.toast);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<string>('');
  const [selected, setSelected] = useState<string | null>(null);
  const list = useMemo(() => Object.values(project.materials)
    .filter((m) => (!cat || m.category === cat) && (!q || `${m.name} ${m.supplier} ${m.sku}`.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => CATEGORIES.indexOf(a.category) - CATEGORIES.indexOf(b.category) || a.name.localeCompare(b.name)), [project.materials, q, cat]);
  const sel = selected ? project.materials[selected] : null;

  const add = () => {
    const id = uid('mat');
    update((d) => {
      d.materials[id] = {
        id, name: 'New material', category: (cat || 'Other') as MaterialCategory, unit: 'each', increment: 1, price: 0, currency: project.settings.currency,
        bulk: [], wastePct: 5, supplier: '', sku: '', notes: '',
      };
    });
    setSelected(id);
  };
  const duplicate = () => {
    if (!sel) return;
    const id = uid('mat');
    update((d) => {
      d.materials[id] = { ...structuredClone(sel), id, name: `${sel.name} (custom)`, builtIn: false };
    });
    setSelected(id);
  };
  const remove = () => {
    if (!sel) return;
    const usage = materialUsage(project, sel.id);
    if (usage.length) {
      toast(`"${sel.name}" is in use (${usage.join(', ')}). Replace it there first.`, 'error');
      return;
    }
    update((d) => { delete d.materials[sel.id]; });
    setSelected(null);
  };
  const exportCsv = async () => {
    await erf.exportFile({ defaultName: `${project.meta.name} - materials.csv`, filters: [{ name: 'CSV', extensions: ['csv'] }], data: materialsToCsv(project) });
  };
  const importCsv = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      try {
        const { materials, added, updated } = materialsFromCsv(await f.text(), project);
        update((d) => { d.materials = materials; });
        toast(`Price list imported: ${updated} updated, ${added} added.`, 'success');
      } catch (err) {
        toast(`Import failed: ${(err as Error).message}`, 'error');
      }
    };
    input.click();
  };
  const saveDefault = async () => {
    await erf.storeSet('library', { materials: project.materials, mixes: project.mixes, assemblies: project.assemblies, savedAt: new Date().toISOString() });
    toast('Saved as your default library for new projects.', 'success');
  };

  return (
    <div className="split-tab">
      <aside className="list-pane">
        <div className="list-tools">
          <input type="search" placeholder="Search materials…" aria-label="Search materials" value={q} onChange={(e) => setQ(e.target.value)} />
          <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Category">
            <option value="">All categories</option>
            {CATEGORIES.map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <div className="list-actions">
          <button className="btn small primary" onClick={add}><Icon name="plus" size={14} /> New</button>
          <button className="btn small" onClick={duplicate} disabled={!sel}>Duplicate</button>
          <button className="btn small danger" onClick={remove} disabled={!sel}>Delete</button>
        </div>
        <ul className="item-list" role="listbox" aria-label="Materials">
          {list.map((m) => (
            <li key={m.id} className={m.id === selected ? 'active' : ''} {...option(() => setSelected(m.id), m.id === selected)}>
              <span className="swatch" style={{ background: m.color ?? 'transparent' }} />
              <span className="grow">{m.name}<span className="muted small block">{m.category}</span></span>
              <span className="num small">{fmtMoney(m.price, m.currency)}<span className="muted">/{UNIT_NAMES[m.unit]}</span></span>
            </li>
          ))}
        </ul>
        <div className="list-footer">
          <button className="btn small" onClick={importCsv} title="Update prices from a supplier CSV">Import prices (CSV)</button>
          <button className="btn small" onClick={exportCsv}>Export CSV</button>
          <button className="btn small" onClick={saveDefault} title="New projects start with this library">Save as my default</button>
        </div>
      </aside>
      <main className="detail-pane">
        {sel ? <MaterialEditor m={sel} /> : (
          <Empty title="Materials library">
            <p>{Object.keys(project.materials).length} materials. Standard South African sizes are included (SANS 227 bricks, hollow blocks, SA pine sections and lengths, IBR and corrugated sheeting, gypsum boards, tiles and more).</p>
            <p>Prices are indicative ZAR retail prices for planning. Replace them with your supplier's quotes, or import a price list (CSV).</p>
            <p>Select a material to edit its size, coverage, single price and bulk prices.</p>
          </Empty>
        )}
      </main>
    </div>
  );
}
