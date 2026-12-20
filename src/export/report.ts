// Printable compliance report (A4 portrait HTML -> PDF).
import type { Project } from '../model/types';
import type { ComplianceReport } from '../compliance/rules';
import { CATEGORIES, DISCIPLINE } from '../compliance/rules';
import { PARAMS, OCCUPANCY } from '../compliance/params';
import { esc } from './sheets';
import { coveragePct, erfArea, floorAreaRatio, grossFloorArea, buildingHeight } from '../model/areas';
import { fmtArea, fmtLength, fmtNumber } from '../model/units';

const LABEL: Record<string, string> = { pass: 'Pass', fail: 'Fail', warn: 'Check', info: 'Note', na: 'N/A', waived: 'Waived' };

export function complianceReportHtml(p: Project, rep: ComplianceReport): string {
  const m = p.meta;
  const units = p.settings.units;
  const changed = PARAMS.filter((d) => p.compliance.params[d.key] !== undefined && p.compliance.params[d.key] !== d.default);
  const rows = CATEGORIES.map((cat) => {
    const rs = rep.results.filter((r) => r.rule.category === cat && r.status !== 'na');
    if (!rs.length) return '';
    return `<h2>${esc(cat)} <small>${esc(DISCIPLINE[cat])}</small></h2>
      <table><thead><tr><th style="width:9%">Status</th><th style="width:31%">Check</th><th>Findings</th></tr></thead><tbody>
      ${rs.map((r) => `<tr class="${r.status}"><td><b>${LABEL[r.status]}</b></td><td>${esc(r.rule.title)}<div class="ref">${esc(r.rule.id)} · ${esc(r.rule.ref)}</div></td>
        <td>${r.status === 'waived' ? `<i>Not applicable: ${esc(r.waivedReason ?? '')}</i><br>` : ''}${r.findings.map((f) => `<div class="f ${f.severity}">${esc(f.message)}</div>`).join('') || '<span class="ok">No issues found.</span>'}</td></tr>`).join('')}
      </tbody></table>`;
  }).join('');
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${esc(m.name)} compliance report</title>
<style>
@page { size: A4 portrait; margin: 14mm 12mm; }
body { font-family: Arial, Helvetica, sans-serif; font-size: 9.5pt; color: #111; }
h1 { font-size: 17pt; margin: 0 0 2mm; } h2 { font-size: 11.5pt; margin: 6mm 0 2mm; border-bottom: 1px solid #999; }
h2 small { font-weight: normal; color: #666; font-size: 9pt; }
table { width: 100%; border-collapse: collapse; page-break-inside: auto; } tr { page-break-inside: avoid; }
th, td { border: 1px solid #ccc; padding: 1.5mm 2mm; vertical-align: top; text-align: left; } th { background: #f1f1f1; }
tr.fail td:first-child { background: #fde2e2; } tr.warn td:first-child { background: #fff3d6; } tr.pass td:first-child { background: #e3f6e8; }
tr.info td:first-child { background: #e6f0fb; } tr.waived td:first-child { background: #eee; }
.ref { color: #666; font-size: 8pt; } .f { margin-bottom: 1mm; } .f.error { color: #991b1b; } .f.warning { color: #7c4a03; } .ok { color: #166534; }
.meta { display: grid; grid-template-columns: 1fr 1fr; gap: 1mm 8mm; margin: 3mm 0; } .meta div span { color: #666; }
.summary { display: flex; gap: 4mm; margin: 3mm 0; } .summary div { border: 1px solid #ccc; padding: 2mm 4mm; border-radius: 2mm; }
.summary b { font-size: 14pt; display: block; } .disclaimer { color: #444; font-size: 8.5pt; border: 1px solid #ddd; padding: 2mm 3mm; background: #fafafa; }
</style></head><body>
<h1>Plan compliance report</h1>
<div class="meta">
  <div><span>Project:</span> ${esc(m.name)}</div><div><span>Date:</span> ${new Date(rep.generatedAt).toLocaleString('en-ZA')}</div>
  <div><span>Erf:</span> ${esc(m.erfNumber || '-')} ${esc(m.township)}</div><div><span>Address:</span> ${esc(m.streetAddress || '-')}</div>
  <div><span>Municipality:</span> ${esc(m.municipality || '-')}</div><div><span>Occupancy:</span> ${m.occupancyClass} · ${esc(OCCUPANCY[m.occupancyClass].name)}</div>
  <div><span>Designer:</span> ${esc(m.designerName || '-')} (SACAP ${esc(m.sacapRegNo || 'not entered')})</div><div><span>Climatic zone:</span> ${p.settings.climaticZone}</div>
  <div><span>Gross floor area:</span> ${fmtArea(grossFloorArea(p), units, 1)}</div><div><span>Erf area:</span> ${fmtArea(erfArea(p), units, 1)}</div>
  <div><span>Coverage / FAR:</span> ${fmtNumber(coveragePct(p), 1)}% / ${fmtNumber(floorAreaRatio(p), 2)}</div><div><span>Height:</span> ${fmtLength(buildingHeight(p), units, { metres: true })}</div>
</div>
<div class="summary"><div><b>${rep.errors}</b>failing</div><div><b>${rep.warnings}</b>to check</div><div><b>${rep.passed} / ${rep.applicable}</b>passed</div></div>
<p class="disclaimer">This report was produced by ErfZero from the drawing data. It checks the design against the SANS 10400 deemed-to-satisfy rules, SANS 10142-1, SANS 10252-1, SANS 10254 and the municipal zoning values entered for the site, using the parameters listed at the end. It helps prepare a submission but does not replace the local authority's building control officer, the appointed competent person or a professional engineer's rational design. Confirm values against the current SABS editions and the municipality's by-laws.</p>
${rows}
<h2>Parameters changed from the defaults</h2>
${changed.length ? `<table><tbody>${changed.map((d) => `<tr><td>${esc(d.label)}</td><td>${p.compliance.params[d.key]} ${esc(d.unit)} (default ${d.default})</td><td class="ref">${esc(d.ref)}</td></tr>`).join('')}</tbody></table>` : '<p>None: all checks used the default values.</p>'}
</body></html>`;
}
