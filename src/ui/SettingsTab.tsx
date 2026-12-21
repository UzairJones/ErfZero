// Settings: units, currency and exchange rates, appearance, 3D quality, autosave and library.
import { useState } from 'react';
import { useStore, type Quality } from '../state/store';
import { Field, NumberInput, Section, Select, Toggle } from './controls';
import { errorText } from './fileActions';
import { allCurrencyCodes, currencyName, parseEcbXml, DEFAULT_ZAR_PER_UNIT } from '../model/currency';
import { erf } from '../bridge';
import { Icon } from './icons';
import { DEFAULT_ASSEMBLIES, DEFAULT_MATERIALS, DEFAULT_MIXES, toRecord } from '../materials/defaults';
import { confirmDialog } from './prompt';

export function SettingsTab() {
  const p = useStore((s) => s.project);
  const update = useStore((s) => s.update);
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const toast = useStore((s) => s.toast);
  const setDialog = useStore((s) => s.setDialog);
  const [newCode, setNewCode] = useState('USD');
  const [fetching, setFetching] = useState(false);
  const rates = p.settings.zarPerUnit;
  const used = new Set([p.settings.currency, ...Object.values(p.materials).map((m) => m.currency), ...p.extras.map((x) => x.currency)]);
  const codes = [...new Set(['ZAR', ...Object.keys(rates), ...used])].sort((a, b) => (a === 'ZAR' ? -1 : b === 'ZAR' ? 1 : a.localeCompare(b)));

  const fetchEcb = async () => {
    setFetching(true);
    try {
      const xml = await erf.fetchEcbRates();
      const parsed = parseEcbXml(xml);
      if (!parsed) throw new Error('ZAR not found in the ECB feed');
      update((d) => {
        d.settings.zarPerUnit = { ...d.settings.zarPerUnit, ...parsed.zarPerUnit };
        d.settings.ratesUpdated = parsed.date;
        d.settings.ratesSource = 'European Central Bank euro reference rates';
      });
      toast(`Exchange rates updated (ECB, ${parsed.date}).`, 'success');
    } catch (err) {
      toast(`Could not fetch rates: ${errorText(err)}. Enter them manually.`, 'error');
    } finally {
      setFetching(false);
    }
  };

  const loadMyLibrary = async () => {
    const lib = await erf.storeGet<{ materials: typeof p.materials; mixes: typeof p.mixes; assemblies: typeof p.assemblies }>('library');
    if (!lib) {
      toast('No saved library yet. Use "Save as my default" on the Materials tab.', 'info');
      return;
    }
    update((d) => {
      d.materials = { ...d.materials, ...lib.materials };
      d.mixes = { ...d.mixes, ...lib.mixes };
      d.assemblies = { ...d.assemblies, ...lib.assemblies };
    });
    toast('Your saved library was merged into this project.', 'success');
  };

  const resetLibrary = async () => {
    if (!(await confirmDialog('Reset standard library', 'Restore all standard materials, mixes and assemblies to their original values? Custom items are kept.', 'Reset'))) return;
    update((d) => {
      Object.assign(d.materials, toRecord(DEFAULT_MATERIALS));
      Object.assign(d.mixes, toRecord(DEFAULT_MIXES));
      Object.assign(d.assemblies, toRecord(DEFAULT_ASSEMBLIES));
    });
    toast('Standard library restored.', 'success');
  };

  return (
    <div className="page settings">
      <div className="page-head"><h1>Settings</h1></div>
      <div className="columns">
        <div className="col">
          <Section title="Units">
            <div className="seg big">
              <button className={p.settings.units === 'metric' ? 'on' : ''} onClick={() => update((d) => { d.settings.units = 'metric'; })} data-testid="units-metric">Metric (mm, m², m³)</button>
              <button className={p.settings.units === 'imperial' ? 'on' : ''} onClick={() => update((d) => { d.settings.units = 'imperial'; })} data-testid="units-imperial">Imperial (ft-in, ft², yd³)</button>
            </div>
            <p className="muted small">Drawings are stored in millimetres, so switching units never changes the design. South African submissions use metric.</p>
          </Section>
          <Section title="Currency and exchange rates">
            <Field label="Display currency">
              <Select value={p.settings.currency} onChange={(v) => update((d) => { d.settings.currency = v; if (!d.settings.zarPerUnit[v] && v !== 'ZAR') d.settings.zarPerUnit[v] = DEFAULT_ZAR_PER_UNIT[v] ?? 0; })}
                options={allCurrencyCodes().map((c) => ({ value: c, label: `${c} · ${currencyName(c)}` }))} />
            </Field>
            <p className="muted small">Each material keeps the currency it was priced in. Totals are converted through ZAR using these rates. Source: {p.settings.ratesSource}{p.settings.ratesUpdated ? `, ${p.settings.ratesUpdated}` : ''}.</p>
            <table className="table compact">
              <thead><tr><th>Currency</th><th>Rand per 1 unit</th><th /></tr></thead>
              <tbody>
                {codes.map((c) => (
                  <tr key={c}>
                    <td>{c} <span className="muted small">{currencyName(c)}</span>{used.has(c) && <span className="muted small"> · in use</span>}</td>
                    <td>{c === 'ZAR' ? '1 (standard)' : (
                      <NumberInput value={rates[c] ?? 0} onChange={(v) => update((d) => { d.settings.zarPerUnit[c] = v; d.settings.ratesSource = 'Entered manually'; d.settings.ratesUpdated = new Date().toISOString().slice(0, 10); })} min={0} decimals={4} label={`Rand per 1 ${c}`} />
                    )}</td>
                    <td>{c !== 'ZAR' && !used.has(c) && <button className="icon-btn" title={`Remove ${c}`} onClick={() => update((d) => { delete d.settings.zarPerUnit[c]; })}><Icon name="x" size={14} /></button>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="btn-row">
              <select value={newCode} onChange={(e) => setNewCode(e.target.value)} aria-label="Currency to add">
                {allCurrencyCodes().filter((c) => !codes.includes(c)).map((c) => <option key={c} value={c}>{c} · {currencyName(c)}</option>)}
              </select>
              <button className="btn small" onClick={() => update((d) => { d.settings.zarPerUnit[newCode] = DEFAULT_ZAR_PER_UNIT[newCode] ?? 0; })}><Icon name="plus" size={14} /> Add currency</button>
              <button className="btn small" onClick={fetchEcb} disabled={fetching || !erf.isDesktop} title="Downloads the European Central Bank daily reference rates (internet connection needed)">{fetching ? 'Fetching…' : 'Update from ECB (online)'}</button>
            </div>
          </Section>
        </div>
        <div className="col">
          <Section title="Appearance">
            <Field label="Theme">
              <Select value={prefs.theme} onChange={(v) => setPrefs({ theme: v })} options={[{ value: 'system', label: 'Follow Windows' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
            </Field>
          </Section>
          <Section title="Performance">
            <Field label="3D quality" hint="Balanced suits laptops with integrated graphics such as Intel Iris Xe. Battery saves power on the go.">
              <Select<Quality> value={prefs.quality} onChange={(v) => setPrefs({ quality: v })}
                options={[{ value: 'high', label: 'High: antialiasing, shadows, full resolution' }, { value: 'balanced', label: 'Balanced: antialiasing, no shadows (recommended)' }, { value: 'battery', label: 'Battery saver: lower resolution, no antialiasing' }]} />
            </Field>
            <p className="muted small">The 3D view only draws when the model or camera changes, so it uses no GPU while you work in 2D or read.</p>
            <button className="btn small" onClick={() => setDialog('system')}>Run system check</button>
          </Section>
          <Section title="Drawing">
            <Toggle checked={prefs.gridVisible} onChange={(v) => setPrefs({ gridVisible: v })} label="Show grid" />
            <Toggle checked={prefs.snapGrid} onChange={(v) => setPrefs({ snapGrid: v })} label="Snap to grid" />
            <Toggle checked={prefs.snapObjects} onChange={(v) => setPrefs({ snapObjects: v })} label="Snap to endpoints and walls" />
            <Toggle checked={prefs.ortho} onChange={(v) => setPrefs({ ortho: v })} label="Ortho drawing (Shift toggles)" />
            <Field label="Grid step"><NumberInput value={prefs.gridStep} onChange={(v) => setPrefs({ gridStep: Math.max(1, v) })} min={1} suffix="mm" /></Field>
          </Section>
          <Section title="Autosave and recovery">
            <Field label="Autosave every" hint="A recovery copy is kept in your profile; it is offered if ErfZero closes unexpectedly.">
              <NumberInput value={prefs.autosaveMinutes} onChange={(v) => setPrefs({ autosaveMinutes: Math.max(0, v) })} min={0} max={60} suffix="min (0 = off)" />
            </Field>
          </Section>
          <Section title="Library">
            <div className="btn-row">
              <button className="btn small" onClick={loadMyLibrary}>Merge my saved library into this project</button>
              <button className="btn small" onClick={resetLibrary}>Reset standard items</button>
            </div>
          </Section>
        </div>
      </div>
    </div>
  );
}
