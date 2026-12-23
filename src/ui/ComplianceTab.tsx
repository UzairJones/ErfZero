// Plan checks: SANS 10400 parts, electrical, plumbing and zoning, grouped by discipline.
import { useMemo, useState } from 'react';
import { useCommittedProject, useStore } from '../state/store';
import { getCompliance } from '../state/derived';
import { CATEGORIES, DISCIPLINE, type RuleResult } from '../compliance/rules';
import { PARAMS, OCCUPANCY, param } from '../compliance/params';
import { Badge, NumberInput, Select } from './controls';
import { Icon } from './icons';
import { erf } from '../bridge';
import { complianceReportHtml } from '../export/report';
import type { OccupancyClass } from '../model/types';
import { askText } from './prompt';
import { FootingUpgradeButton } from './FootingAdvice';

const STATUS: Record<RuleResult['status'], { icon: string; cls: string; label: string }> = {
  pass: { icon: 'check', cls: 'ok', label: 'Pass' },
  info: { icon: 'info', cls: 'info', label: 'Note' },
  warn: { icon: 'warn', cls: 'warn', label: 'Check' },
  fail: { icon: 'x', cls: 'err', label: 'Fail' },
  na: { icon: 'info', cls: 'muted', label: 'N/A' },
  waived: { icon: 'check', cls: 'muted', label: 'Waived' },
};

export function ComplianceTab() {
  const project = useCommittedProject();
  const update = useStore((s) => s.update);
  const select = useStore((s) => s.select);
  const setTab = useStore((s) => s.setTab);
  const focusOn = useStore((s) => s.focusOn);
  const toast = useStore((s) => s.toast);
  const rep = getCompliance(project);
  const [filter, setFilter] = useState<'issues' | 'all'>('issues');
  const [showParams, setShowParams] = useState(false);

  const disciplines = useMemo(() => {
    const m = new Map<string, { fail: number; warn: number; pass: number }>();
    for (const r of rep.results) {
      if (r.status === 'na') continue;
      const d = DISCIPLINE[r.rule.category];
      const e = m.get(d) ?? { fail: 0, warn: 0, pass: 0 };
      if (r.status === 'fail') e.fail++;
      else if (r.status === 'warn') e.warn++;
      else e.pass++;
      m.set(d, e);
    }
    return [...m];
  }, [rep]);

  const goto = (ids: string[]) => {
    const real = ids.filter((id) => project.elements[id]);
    if (!real.length) return;
    select(real);
    setTab('design');
    focusOn(real);
  };

  const exportReport = async () => {
    const path = await erf.exportPdf({ html: complianceReportHtml(project, rep), defaultName: `${project.meta.name} - compliance report` });
    if (path) toast(`Report saved: ${path}`, 'success');
  };

  const waive = async (id: string) => {
    const reason = await askText('Mark as not applicable', 'Why does this check not apply? The reason is recorded in the compliance report.');
    if (reason) update((d) => { d.compliance.waived[id] = reason; });
  };

  return (
    <div className="page compliance">
      <div className="page-head">
        <h1>Plan checks</h1>
        <div className="head-actions">
          <label className="inline">Occupancy
            <Select<OccupancyClass> value={project.meta.occupancyClass} onChange={(v) => update((d) => { d.meta.occupancyClass = v; })}
              options={(Object.keys(OCCUPANCY) as OccupancyClass[]).map((k) => ({ value: k, label: `${k} · ${OCCUPANCY[k].name}` }))} />
          </label>
          <label className="inline">Climatic zone
            <Select value={String(project.settings.climaticZone)} onChange={(v) => update((d) => { d.settings.climaticZone = Number(v); })}
              options={[1, 2, 3, 4, 5, 6].map((z) => ({ value: String(z), label: `Zone ${z}` }))} />
          </label>
          <button className="btn" onClick={() => setShowParams(!showParams)}>{showParams ? 'Hide' : 'Edit'} parameters</button>
          <button className="btn primary" onClick={exportReport}><Icon name="export" size={16} /> Report (PDF)</button>
        </div>
      </div>
      <div className="callout info">
        ErfZero checks the drawing against the SANS 10400 deemed-to-satisfy rules, SANS 10142-1 (electrical), SANS 10252-1 and SANS 10254 (plumbing, water heating) and the zoning values you entered. It helps you prepare a submission. It does not replace the building control officer, the competent person (Form 2) or an engineer's rational design. Defaults come from published summaries of the standards: confirm them against the current SABS editions and your municipality's by-laws in <b>Edit parameters</b>.
      </div>
      <div className="cards">
        <div className={`card ${rep.errors ? 'bad' : 'good'}`}><span>Failing</span><b data-testid="comp-errors">{rep.errors}</b></div>
        <div className="card"><span>To check</span><b>{rep.warnings}</b></div>
        <div className="card"><span>Passed</span><b>{rep.passed} / {rep.applicable}</b></div>
        {disciplines.map(([d, v]) => (
          <div key={d} className={`card small ${v.fail ? 'bad' : v.warn ? 'meh' : 'good'}`}>
            <span>{d}</span>
            <b>{v.fail ? `${v.fail} fail` : v.warn ? `${v.warn} to check` : 'OK'}</b>
          </div>
        ))}
      </div>

      {showParams && (
        <section className="panel">
          <h2>Parameters</h2>
          <p className="muted small">Change a value when your municipality, the current edition of the standard or your site needs a different figure. Changes are saved with the project.</p>
          {[...new Set(PARAMS.map((p) => p.group))].map((g) => (
            <div key={g} className="param-group">
              <h3>{g}</h3>
              <table className="table compact">
                <tbody>
                  {PARAMS.filter((p) => p.group === g).map((pd) => {
                    const changed = project.compliance.params[pd.key] !== undefined && project.compliance.params[pd.key] !== pd.default;
                    return (
                      <tr key={pd.key}>
                        <td>{pd.label}<span className="muted small block">{pd.ref}{pd.note ? ` · ${pd.note}` : ''}</span></td>
                        <td className="num"><NumberInput value={param(project, pd.key)} onChange={(v) => update((d) => { d.compliance.params[pd.key] = v; })} suffix={pd.unit} /></td>
                        <td>{changed && <button className="btn small" onClick={() => update((d) => { delete d.compliance.params[pd.key]; })}>Reset ({pd.default})</button>}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ))}
        </section>
      )}

      <div className="seg">
        <button className={filter === 'issues' ? 'on' : ''} onClick={() => setFilter('issues')}>Issues and notes</button>
        <button className={filter === 'all' ? 'on' : ''} onClick={() => setFilter('all')}>All checks</button>
      </div>

      {CATEGORIES.map((cat) => {
        const rs = rep.results.filter((r) => r.rule.category === cat && (filter === 'all' || ['fail', 'warn', 'info', 'waived'].includes(r.status)));
        if (!rs.length) return null;
        return (
          <section key={cat} className="panel rule-cat">
            <h2>{cat} <span className="muted small">· {DISCIPLINE[cat]}</span></h2>
            {rs.map((r) => {
              const st = STATUS[r.status];
              return (
                <div key={r.rule.id} className={`rule rule-${st.cls}`} data-rule={r.rule.id}>
                  <div className="rule-head">
                    <span className={`status-dot ${st.cls}`}><Icon name={st.icon} size={14} /></span>
                    <b>{r.rule.title}</b>
                    <Badge kind={st.cls as 'ok'}>{st.label}</Badge>
                    <span className="muted small">{r.rule.id} · {r.rule.ref}</span>
                    <span className="grow" />
                    {r.rule.id === 'H-02' && r.status === 'warn' && <FootingUpgradeButton />}
                    {(r.status === 'fail' || r.status === 'warn') && <button className="btn small" onClick={() => waive(r.rule.id)}>Not applicable…</button>}
                    {r.status === 'waived' && <button className="btn small" onClick={() => update((d) => { delete d.compliance.waived[r.rule.id]; })}>Undo waiver</button>}
                  </div>
                  {r.status === 'waived' && <div className="muted small">Waived: {r.waivedReason}</div>}
                  {r.findings.length > 0 && (
                    <ul className="findings">
                      {r.findings.map((f, i) => (
                        <li key={i} className={`sev-${f.severity}`}>
                          {f.message}
                          {f.elementIds.some((id) => project.elements[id]) && <button className="link" onClick={() => goto(f.elementIds)}>Show</button>}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </section>
        );
      })}
    </div>
  );
}
