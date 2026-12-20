import { describe, expect, it } from 'vitest';
import { createFromTemplate } from '../src/model/templates';
import { defaultSection, defaultSheets, renderSheet, sheetsToHtml, esc } from '../src/export/sheets';
import { planToDxf } from '../src/export/dxf';
import { boqToCsv, materialsFromCsv, materialsToCsv, parseCsv, toCsv } from '../src/export/csv';
import { computeBoq } from '../src/materials/boq';
import { complianceReportHtml } from '../src/export/report';
import { runCompliance } from '../src/compliance/rules';

describe('drawing sheets', () => {
  for (const id of ['house', 'hall', 'school'] as const) {
    it(`${id}: renders every sheet on every paper size`, () => {
      const p = createFromTemplate(id);
      const sheets = defaultSheets(p);
      expect(sheets.map((s) => s.kind)).toEqual(expect.arrayContaining(['site', 'plan', 'roof', 'elevations', 'section', 'schedules']));
      for (const paper of ['A1', 'A3'] as const) {
        const svgs = sheets.map((s, i) => renderSheet(p, s, i, sheets.length, { paper, scale: 0, section: defaultSection(p) }));
        for (const svg of svgs) {
          expect(svg.startsWith('<svg')).toBe(true);
          expect(svg).toContain('FOR MUNICIPAL APPROVAL STAMP');
          expect(svg).not.toContain('NaN');
        }
        expect(sheetsToHtml(svgs, paper, p.meta.name)).toContain('@page');
      }
    });
  }

  it('escapes user text in drawings', () => {
    expect(esc('<b>"R&D"</b>')).toBe('&lt;b&gt;&quot;R&amp;D&quot;&lt;/b&gt;');
    const p = createFromTemplate('house');
    p.meta.name = '<script>alert(1)</script>';
    const svg = renderSheet(p, defaultSheets(p)[0], 0, 1, { paper: 'A2', scale: 0, section: null });
    expect(svg).not.toContain('<script>');
  });

  it('uses 1:100 for the house floor plan on A2', () => {
    const p = createFromTemplate('house');
    const plan = defaultSheets(p).find((s) => s.kind === 'plan')!;
    expect(renderSheet(p, plan, 1, 8, { paper: 'A2', scale: 0, section: defaultSection(p) })).toContain('SCALE 1:100');
  });
});

describe('DXF', () => {
  it('writes a well-formed R12 file with layers and entities', () => {
    const p = createFromTemplate('house');
    const dxf = planToDxf(p, p.levels[0].id);
    const lines = dxf.split('\r\n');
    expect(lines[0]).toBe('0');
    expect(lines[1]).toBe('SECTION');
    expect(dxf).toContain('AC1009');
    for (const layer of ['A-WALL', 'A-DOOR', 'A-GLAZ', 'C-PROP', 'P-SANR', 'E-POWR']) expect(dxf).toContain(layer);
    expect((dxf.match(/\r\nPOLYLINE\r\n/g) ?? []).length).toBeGreaterThan(50);
    expect((dxf.match(/\r\nARC\r\n/g) ?? []).length).toBeGreaterThan(5);
    expect(dxf.trim().endsWith('EOF')).toBe(true);
    expect(dxf).not.toContain('NaN');
    // group codes and values alternate: every code line must be an integer
    const body = lines.slice(0, -1);
    for (let i = 0; i < body.length - 1; i += 2) expect(body[i]).toMatch(/^-?\d+$/);
  });
});

describe('CSV', () => {
  it('quotes, neutralises formulas and round-trips', () => {
    const csv = toCsv([['a,b', '=SUM(A1)', 'x"y', 'line\nbreak']]);
    expect(csv.charCodeAt(0)).toBe(0xfeff);
    expect(csv).toContain(`"a,b"`);
    expect(csv).toContain(`'=SUM(A1)`);
    expect(parseCsv(csv)[0]).toEqual(['a,b', `'=SUM(A1)`, 'x"y', 'line\nbreak']);
  });

  it('exports the BOQ and imports a supplier price list', () => {
    const p = createFromTemplate('house');
    const boq = computeBoq(p);
    const csv = boqToCsv(p, boq);
    expect(csv).toContain('Clay stock brick');
    expect(csv).toContain('Total');
    const list = 'name,price,currency,bulk\nClay stock brick 222×106×73,3.10,ZAR,Pallet (500):500:1400\nMy custom block,9.99,ZAR,\n';
    const res = materialsFromCsv(list, p);
    expect(res.updated).toBe(1);
    expect(res.added).toBe(1);
    expect(res.materials['brick-clay-stock'].price).toBe(3.1);
    expect(res.materials['brick-clay-stock'].bulk[0]).toEqual({ label: 'Pallet (500)', qty: 500, price: 1400 });
    // export -> import leaves the library unchanged
    const again = materialsFromCsv(materialsToCsv(p), p);
    expect(again.added).toBe(0);
    expect(again.materials['cement-42'].price).toBe(p.materials['cement-42'].price);
  });
});

describe('compliance report', () => {
  it('lists results and escapes text', () => {
    const p = createFromTemplate('hall');
    p.compliance.waived['L-04'] = 'Truss design <by supplier>';
    const html = complianceReportHtml(p, runCompliance(p));
    expect(html).toContain('Plan compliance report');
    expect(html).toContain('Truss design &lt;by supplier&gt;');
  });
});
