// Quantities & cost: bill of quantities, purchase plan, cost groups, extras, contingency and VAT.
import { Fragment, useMemo, useState } from 'react';
import type { ExtraCost } from '../model/types';
import { useCommittedProject, useStore } from '../state/store';
import { getBoq } from '../state/derived';
import { COST_GROUPS, type CostGroup } from '../materials/boq';
import { fmtMoney, allCurrencyCodes } from '../model/currency';
import { fmtArea, fmtQty, qtyToDisplay, unitLabel } from '../model/units';
import { UNIT_NAMES } from '../materials/defaults';
import { NumberInput, Select, TextInput, Toggle } from './controls';
import { Icon } from './icons';
import { uid } from '../model/project';
import { boqToCsv } from '../export/csv';
import { erf } from '../bridge';

export function BoqTab() {
  const project = useCommittedProject();
  const update = useStore((s) => s.update);
  const select = useStore((s) => s.select);
  const setTab = useStore((s) => s.setTab);
  const focusOn = useStore((s) => s.focusOn);
  const boq = getBoq(project);
  const units = project.settings.units;
  const cur = boq.currency;
  const [group, setGroup] = useState<CostGroup | ''>('');
  const [open, setOpen] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const lines = useMemo(() => boq.lines.filter((l) => (!group || (l.byGroup[group] ?? 0) > 0) && (!q || l.material.name.toLowerCase().includes(q.toLowerCase()))), [boq, group, q]);
  const maxGroup = Math.max(1, ...boq.groups.map((g) => g.cost));

  const setExtra = (i: number, fn: (x: ExtraCost) => void) => update((d) => { fn(d.extras[i] as ExtraCost); });
  const exportCsv = () => erf.exportFile({ defaultName: `${project.meta.name} - bill of quantities.csv`, filters: [{ name: 'CSV', extensions: ['csv'] }], data: boqToCsv(project, boq) });

  return (
    <div className="page boq">
      <div className="page-head">
        <h1>Quantities &amp; cost</h1>
        <div className="head-actions">
          <button className="btn" onClick={exportCsv}><Icon name="export" size={16} /> Export CSV (Excel)</button>
        </div>
      </div>
      <div className="cards">
        <div className="card"><span>Materials</span><b>{fmtMoney(boq.materials, cur, 0)}</b></div>
        <div className="card"><span>Extras (labour, fees)</span><b>{fmtMoney(boq.extrasTotal, cur, 0)}</b></div>
        <div className="card"><span>Contingency {project.settings.contingencyPct}%</span><b>{fmtMoney(boq.contingency, cur, 0)}</b></div>
        <div className="card"><span>VAT {Math.round(project.settings.vatRate * 100)}%</span><b>{fmtMoney(boq.vat, cur, 0)}</b></div>
        <div className="card total"><span>Total estimate</span><b data-testid="boq-total">{fmtMoney(boq.total, cur, 0)}</b></div>
        <div className="card"><span>Per m² ({fmtArea(boq.floorArea, units, 0)})</span><b>{fmtMoney(boq.costPerM2, cur, 0)}</b></div>
      </div>
      {boq.warnings.length > 0 && <div className="callout warn">{boq.warnings.map((w, i) => <div key={i}>{w}</div>)}</div>}

      <div className="boq-layout">
        <section className="panel">
          <h2>Cost by element group</h2>
          <div className="bars">
            {boq.groups.map((g) => (
              <button key={g.group} className={`bar-row${group === g.group ? ' active' : ''}`} onClick={() => setGroup(group === g.group ? '' : g.group)}>
                <span className="bar-label">{g.group}</span>
                <span className="bar-track"><span className="bar-fill" style={{ width: `${(g.cost / maxGroup) * 100}%` }} /></span>
                <span className="bar-value">{fmtMoney(g.cost, cur, 0)}</span>
              </button>
            ))}
          </div>
          <h2>Pricing settings</h2>
          <div className="form-grid">
            <label>Display currency
              <Select value={project.settings.currency} onChange={(v) => update((d) => { d.settings.currency = v; })} options={allCurrencyCodes().map((c) => ({ value: c, label: c }))} />
            </label>
            <label>VAT rate <NumberInput value={Math.round(project.settings.vatRate * 1000) / 10} onChange={(v) => update((d) => { d.settings.vatRate = v / 100; })} min={0} max={50} suffix="%" /></label>
            <label>Contingency <NumberInput value={project.settings.contingencyPct} onChange={(v) => update((d) => { d.settings.contingencyPct = v; })} min={0} max={100} suffix="%" /></label>
            <Toggle checked={project.settings.pricesIncludeVat} onChange={(v) => update((d) => { d.settings.pricesIncludeVat = v; })} label="Material prices include VAT" />
          </div>
          <h2>Extras: labour, fees and other costs</h2>
          {project.extras.map((x, i) => (
            <div key={x.id} className="extra-row">
              <TextInput value={x.label} onChange={(v) => setExtra(i, (e) => { e.label = v; })} label={`Extra cost ${i + 1}: name`} />
              <Select value={x.kind} onChange={(v) => setExtra(i, (e) => { e.kind = v; })} label={`Extra cost ${i + 1}: how it is charged`} options={[{ value: 'fixed', label: 'Fixed amount' }, { value: 'perM2', label: 'Per m² floor area' }, { value: 'pctMaterials', label: '% of materials' }]} />
              <NumberInput value={x.amount} onChange={(v) => setExtra(i, (e) => { e.amount = v; })} min={0} suffix={x.kind === 'pctMaterials' ? '%' : x.currency} label={`Extra cost ${i + 1}: amount`} />
              <button className="icon-btn danger" title={`Remove "${x.label}"`} onClick={() => update((d) => { d.extras.splice(i, 1); })}><Icon name="x" size={14} /></button>
            </div>
          ))}
          <div className="btn-row">
            <button className="btn small" onClick={() => update((d) => { d.extras.push({ id: uid('x'), label: 'Labour', kind: 'pctMaterials', amount: 60, currency: project.settings.currency }); })}><Icon name="plus" size={14} /> Labour (% of materials)</button>
            <button className="btn small" onClick={() => update((d) => { d.extras.push({ id: uid('x'), label: 'Plan approval fees', kind: 'fixed', amount: 5000, currency: 'ZAR' }); })}><Icon name="plus" size={14} /> Fixed cost</button>
            <button className="btn small" onClick={() => update((d) => { d.extras.push({ id: uid('x'), label: 'Building contractor', kind: 'perM2', amount: 3500, currency: 'ZAR' }); })}><Icon name="plus" size={14} /> Rate per m²</button>
          </div>
        </section>

        <section className="panel grow">
          <div className="table-tools">
            <h2>Bill of quantities {group && <span className="muted">· {group}</span>}</h2>
            <input type="search" placeholder="Filter materials…" aria-label="Filter materials" value={q} onChange={(e) => setQ(e.target.value)} />
            {group && <button className="btn small" onClick={() => setGroup('')}>Show all groups</button>}
          </div>
          <table className="table" data-testid="boq-table">
            <thead>
              <tr><th>Material</th><th className="num">Net qty</th><th>Buy</th><th className="num">Unit price</th><th className="num">Amount</th></tr>
            </thead>
            <tbody>
              {lines.map((l) => {
                const unit = unitLabel(UNIT_NAMES[l.material.unit], units);
                const isOpen = open === l.material.id;
                return (
                  <Fragment key={l.material.id}>
                    <tr className={`clickable${isOpen ? ' open' : ''}`} onClick={() => setOpen(isOpen ? null : l.material.id)}>
                      <td>
                        {/* the row is clickable with a mouse; this button is the same action for keyboards and screen readers */}
                        <button type="button" className="link-row" aria-expanded={isOpen} onClick={(e) => { e.stopPropagation(); setOpen(isOpen ? null : l.material.id); }}>
                          <span className="chev" aria-hidden="true">{isOpen ? '▾' : '▸'}</span> {l.material.name}
                        </button>
                        <span className="muted small block">{l.material.category}</span>
                      </td>
                      <td className="num">{fmtQty(qtyToDisplay(l.netQty, l.material.unit, units))} {unit}</td>
                      <td>{l.purchase.text}</td>
                      <td className="num">{fmtMoney(l.unitPrice, cur)}</td>
                      <td className="num"><b>{fmtMoney(l.cost, cur, 0)}</b></td>
                    </tr>
                    {isOpen && (
                      <tr className="detail">
                        <td colSpan={5}>
                          <div className="usage">
                            {Object.entries(l.byGroup).map(([g, v]) => <span key={g} className="chip">{g}: {fmtMoney(v ?? 0, cur, 0)}</span>)}
                          </div>
                          <table className="mini-table">
                            <tbody>
                              {l.entries.map((e, i) => {
                                const el = project.elements[e.elementId];
                                return (
                                  <tr key={i} className="clickable" title="Show on the plan" onClick={() => { select([e.elementId]); setTab('design'); focusOn([e.elementId]); }}>
                                    <td>
                                      <button type="button" className="link-row" title="Show on the plan" onClick={(ev) => { ev.stopPropagation(); select([e.elementId]); setTab('design'); focusOn([e.elementId]); }}>
                                        {el?.name || el?.type || e.elementType}
                                      </button>
                                    </td>
                                    <td>{e.label}</td>
                                    <td className="num">{fmtQty(e.qty)} {UNIT_NAMES[l.material.unit]}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr><td colSpan={4}>Materials (excl. VAT)</td><td className="num">{fmtMoney(boq.materials, cur, 0)}</td></tr>
            </tfoot>
          </table>
          <p className="muted small">Net quantities exclude waste. "Buy" rounds up to purchase units, adds each material's waste allowance and picks the cheapest combination of single and bulk prices. Timber, lintels and pipes are cut from stock lengths. Prices are only as good as your library: update them with supplier quotes. Groups: {COST_GROUPS.join(', ')}.</p>
        </section>
      </div>
    </div>
  );
}
