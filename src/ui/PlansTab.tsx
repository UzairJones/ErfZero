// Plans & export: municipal drawing set preview and export (PDF, SVG, DXF, GLB, CSV) and the
// South African submission checklist.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { useCommittedProject, useStore } from '../state/store';
import { defaultSection, defaultSheets, PAPER, renderSheet, sheetsToHtml, type PaperId, type SheetOptions } from '../export/sheets';
import { planToDxf } from '../export/dxf';
import { arrayBufferToBase64, projectToGlb } from '../export/model3d';
import { boqToCsv } from '../export/csv';
import { complianceReportHtml } from '../export/report';
import { getBoq, getCompliance } from '../state/derived';
import { erf } from '../bridge';
import { Icon } from './icons';
import { LengthInput, Select, Badge } from './controls';
import { errorText } from './fileActions';
import { sortedLevels } from '../model/areas';

const CHECKLIST: { id: string; text: string; auto?: (c: ReturnType<typeof getCompliance>) => boolean }[] = [
  { id: 'form1', text: 'Application for approval of building plans (NBR Form 1) signed by the owner' },
  { id: 'deed', text: 'Copy of the title deed (and bondholder consent if bonded)' },
  { id: 'sg', text: 'SG diagram / general plan of the erf' },
  { id: 'zoning', text: 'Zoning certificate; consent use, departure or rezoning approval if needed' },
  { id: 'hoa', text: 'HOA / body corporate approval and heritage clearance (if applicable)' },
  { id: 'sacap', text: 'Plans drawn and signed by a SACAP-registered person (registration number on every sheet)', auto: (c) => c.results.find((r) => r.rule.id === 'A-02')?.status === 'pass' },
  { id: 'form2', text: 'Appointment of competent person / engineer (Form 2) for structural design where required' },
  { id: 'nhbrc', text: 'NHBRC enrolment certificate for new homes built by a registered home builder' },
  { id: 'xa', text: 'SANS 10400-XA energy compliance (deemed-to-satisfy notes or a rational design)', auto: (c) => !c.results.some((r) => r.rule.category === 'Energy efficiency (Part XA)' && r.status === 'fail') },
  { id: 'fire', text: 'Fire protection plan / rational fire design (non-residential buildings)' },
  { id: 'drain', text: 'Drainage layout and connection point to the municipal sewer', auto: (c) => c.results.find((r) => r.rule.id === 'A-04')?.status !== 'warn' },
  { id: 'fees', text: 'Plan submission fees paid' },
];

/**
 * The sheet on screen, in a shadow tree of its own. It shares class names with the plan in the editor
 * (.site, .dim, .pipe…), whose rules would overrule the sheet's line widths and dashes.
 */
function SheetFrame({ html, paper }: { html: string; paper: PaperId }) {
  const [root, setRoot] = useState<ShadowRoot | null>(null);
  const attach = useCallback((el: HTMLDivElement | null) => {
    if (el) setRoot(el.shadowRoot ?? el.attachShadow({ mode: 'open' }));
  }, []);
  return (
    <div className="sheet-frame" ref={attach} style={{ aspectRatio: `${PAPER[paper].w} / ${PAPER[paper].h}` }}>
      {root && createPortal(<>
        <style>{'div, div > svg { display: block; width: 100%; height: 100%; }'}</style>
        <div dangerouslySetInnerHTML={{ __html: html }} />
      </>, root)}
    </div>
  );
}

export function PlansTab() {
  const project = useCommittedProject();
  const toast = useStore((s) => s.toast);
  const activeLevelId = useStore((s) => s.activeLevelId);
  const all = useMemo(() => defaultSheets(project), [project]);
  const [enabled, setEnabled] = useState<Record<string, boolean>>({});
  const [current, setCurrent] = useState<string>('');
  const [paper, setPaper] = useState<PaperId>('A2');
  const [scale, setScale] = useState(0);
  const [section, setSection] = useState(() => defaultSection(project));
  const [checks, setChecks] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState('');
  const sheets = all.filter((s) => enabled[s.id] !== false);
  useEffect(() => {
    if (!current || !all.some((s) => s.id === current)) setCurrent(all[0]?.id ?? '');
  }, [all, current]);
  const opts: SheetOptions = { paper, scale, section };
  const spec = all.find((s) => s.id === current);
  const preview = useMemo(() => {
    if (!spec) return '';
    try {
      return renderSheet(project, spec, Math.max(0, sheets.indexOf(spec)), sheets.length, opts);
    } catch (err) {
      // the preview is set as HTML, so the message is escaped
      const msg = errorText(err).replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[ch]!));
      return `<p class="err">Could not draw this sheet: ${msg}</p>`;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, spec, paper, scale, section, sheets.length]);
  const comp = getCompliance(project);
  const name = project.meta.name || 'Project';

  const run = async (label: string, fn: () => Promise<string | null | void>) => {
    setBusy(label);
    try {
      const path = await fn();
      if (path) toast(`Saved ${path}`, 'success');
    } catch (err) {
      toast(`${label} failed: ${errorText(err)}`, 'error');
    } finally {
      setBusy('');
    }
  };

  const exportPdf = () => run('PDF export', async () => {
    const svgs = sheets.map((s, i) => renderSheet(project, s, i, sheets.length, opts));
    return erf.exportPdf({ html: sheetsToHtml(svgs, paper, name), defaultName: `${name} - plans ${paper}` });
  });
  const exportSvg = () => run('SVG export', async () => (spec ? erf.exportFile({ defaultName: `${name} - ${spec.title}.svg`, filters: [{ name: 'SVG', extensions: ['svg'] }], data: preview }) : null));
  const exportDxf = () => run('DXF export', async () => {
    const level = project.levels.find((l) => l.id === activeLevelId) ?? sortedLevels(project)[0];
    return erf.exportFile({ defaultName: `${name} - ${level.name}.dxf`, filters: [{ name: 'DXF drawing', extensions: ['dxf'] }], data: planToDxf(project, level.id) });
  });
  const exportGlb = () => run('3D export', async () => {
    const buf = await projectToGlb(project);
    return erf.exportFile({ defaultName: `${name}.glb`, filters: [{ name: '3D model (glTF binary)', extensions: ['glb'] }], data: arrayBufferToBase64(buf), encoding: 'base64' });
  });
  const exportCsv = () => run('CSV export', async () => erf.exportFile({ defaultName: `${name} - bill of quantities.csv`, filters: [{ name: 'CSV', extensions: ['csv'] }], data: boqToCsv(project, getBoq(project)) }));
  const exportReport = () => run('Report export', async () => erf.exportPdf({ html: complianceReportHtml(project, comp), defaultName: `${name} - compliance report` }));

  const walls = Object.values(project.elements).filter((e) => e.type === 'wall');
  return (
    <div className="page plans">
      <div className="page-head">
        <h1>Plans &amp; export</h1>
        <div className="head-actions">
          <button className="btn accent" onClick={exportPdf} disabled={!!busy || !sheets.length} data-testid="export-pdf"><Icon name="export" size={16} /> PDF drawing set ({sheets.length})</button>
          <button className="btn" onClick={exportSvg} disabled={!!busy || !spec}>SVG (this sheet)</button>
          <button className="btn" onClick={exportDxf} disabled={!!busy}>DXF (active level)</button>
          <button className="btn" onClick={exportGlb} disabled={!!busy}>3D model (GLB)</button>
          <button className="btn" onClick={exportCsv} disabled={!!busy}>BOQ (CSV)</button>
          <button className="btn" onClick={exportReport} disabled={!!busy}>Compliance report</button>
        </div>
      </div>
      {busy && <div className="callout info">{busy}…</div>}
      <div className="plans-layout">
        <aside className="panel sheet-list">
          <h2>Sheets</h2>
          <ul className="item-list">
            {all.map((s, i) => (
              <li key={s.id} className={s.id === current ? 'active' : ''} onClick={() => setCurrent(s.id)}>
                <input type="checkbox" checked={enabled[s.id] !== false} onClick={(e) => e.stopPropagation()} onChange={(e) => setEnabled({ ...enabled, [s.id]: e.target.checked })}
                  aria-label={`Include "${s.title}" in the PDF set`} />
                <button type="button" className="link-row grow" aria-current={s.id === current ? 'true' : undefined} onClick={(e) => { e.stopPropagation(); setCurrent(s.id); }}>
                  {project.meta.drawingPrefix || 'A'}-{String(i + 1).padStart(2, '0')} {s.title}
                </button>
              </li>
            ))}
          </ul>
          <h2>Page</h2>
          <label className="stack">Paper
            <Select<PaperId> value={paper} onChange={setPaper} options={(Object.keys(PAPER) as PaperId[]).map((k) => ({ value: k, label: `${k} landscape (${PAPER[k].w} × ${PAPER[k].h} mm)` }))} />
          </label>
          <label className="stack">Scale
            <Select value={String(scale)} onChange={(v) => setScale(Number(v))} options={[{ value: '0', label: 'Automatic (1:100 plans, 1:200 site)' }, ...[50, 100, 200, 250, 500].map((s) => ({ value: String(s), label: `1:${s}` }))]} />
          </label>
          <h2>Section A–A</h2>
          {section ? (
            <>
              <label className="stack">Cut direction
                <Select value={section.axis} onChange={(v) => setSection({ ...section, axis: v as 'x' | 'y' })} options={[{ value: 'x', label: 'Vertical line on plan (x = …)' }, { value: 'y', label: 'Horizontal line on plan (y = …)' }]} />
              </label>
              <label className="stack">Position ({section.axis} coordinate)
                <LengthInput value={section.at} onChange={(v) => setSection({ ...section, at: v })} units={project.settings.units} />
              </label>
              <button className="btn small" onClick={() => setSection(defaultSection(project))}>Reset to building centre</button>
            </>
          ) : <p className="muted small">Draw walls to get a section.</p>}
          <p className="muted small">Title blocks use Project details: erf number, owner, designer and SACAP number.</p>
        </aside>
        <main className="panel sheet-preview">
          {!walls.length && <div className="callout warn">Draw the building first. The drawing set is generated from the model.</div>}
          <SheetFrame html={preview} paper={paper} />
        </main>
        <aside className="panel checklist">
          <h2>Submission checklist</h2>
          <p className="muted small">Documents South African municipalities typically ask for with a building plan application. Requirements differ between municipalities: confirm with your local building control office.</p>
          <ul className="checks">
            {CHECKLIST.map((c) => {
              const auto = c.auto?.(comp);
              return (
                <li key={c.id}>
                  <label>
                    <input type="checkbox" checked={checks[c.id] ?? false} onChange={(e) => setChecks({ ...checks, [c.id]: e.target.checked })} />
                    <span>{c.text}</span>
                  </label>
                  {auto !== undefined && (auto ? <Badge kind="ok">model OK</Badge> : <Badge kind="warn">see checks</Badge>)}
                </li>
              );
            })}
          </ul>
        </aside>
      </div>
    </div>
  );
}
