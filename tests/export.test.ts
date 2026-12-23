import { describe, expect, it } from 'vitest';
import { createFromTemplate } from '../src/model/templates';
import { createBlankProject, newLevel, newWall } from '../src/model/project';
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

  it('chooses a scale that keeps a farm or a tower on the paper', () => {
    const p = createBlankProject('Farm');
    const site = (w: number, d: number) => {
      p.site.boundary = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: d }, { x: 0, y: d }];
      return /SCALE 1:(\d+)/.exec(renderSheet(p, { id: 'site', kind: 'site', title: 'Site plan' }, 0, 1, { paper: 'A2', scale: 0, section: null }))?.[1];
    };
    expect(site(30_000, 20_000)).toBe('100');
    // the drawing gets about 440 × 370 mm of an A2 sheet: 880 m wide at 1:2000, the old limit
    expect(site(1_400_000, 900_000)).toBe('5000');
    expect(site(3_000_000, 2_500_000)).toBe('10000');
  });

  it('draws dashed lines with dashes that can be seen on paper, at any scale', () => {
    const p = createFromTemplate('house');
    const dashes = (kind: 'site' | 'roof', cls: string, scale: number) => {
      const svg = renderSheet(p, { id: kind, kind, title: kind }, 0, 1, { paper: 'A2', scale, section: null });
      // lengths in the style sheet would be millimetres of the building: 0.06 mm on paper at 1:100
      expect(/<style>[\s\S]*<\/style>/.exec(svg)![0]).not.toContain('dasharray');
      const line = new RegExp(`<poly(?:gon|line) class="${cls}"[^>]* stroke-dasharray="([\\d. ]+)"`).exec(svg);
      return line?.[1].split(' ').map((n) => Number(n) / scale);
    };
    for (const scale of [100, 200, 500]) {
      expect(dashes('site', 'site', scale)).toEqual([6, 1.5, 1, 1.5]);
      expect(dashes('site', 'buildline', scale)).toEqual([3, 1.5]);
      expect(dashes('roof', 'roof-edge', scale)).toEqual([3, 1.5]);
    }
  });

  it('labels every floor of a house, and on a tower only as many as can be read', () => {
    const labels = (floors: number, kind: 'elevations' | 'section') => {
      const p = createBlankProject('Tower');
      p.levels = Array.from({ length: floors }, (_, i) => newLevel(`F${i + 1}`, i * 3500, 3500));
      for (const l of p.levels) {
        const c = [{ x: 0, y: 0 }, { x: 40_000, y: 0 }, { x: 40_000, y: 40_000 }, { x: 0, y: 40_000 }];
        c.forEach((a, i) => { const w = newWall(l.id, a, c[(i + 1) % 4]); p.elements[w.id] = w; });
      }
      const svg = renderSheet(p, { id: kind, kind, title: kind }, 0, 1, { paper: 'A2', scale: 0, section: defaultSection(p) });
      const first = svg.slice(0, svg.indexOf('</g>')); // the first view on the sheet
      return [...first.matchAll(/<text class="note"[^>]* y="(-?[\d.]+)" font-size="([\d.]+)"[^>]*>((?:NGL|FFL|TOP)[^<]*)</g)].map((m) => ({ y: Number(m[1]), size: Number(m[2]), text: m[3] }));
    };
    for (const kind of ['elevations', 'section'] as const) {
      expect(labels(2, kind).map((l) => l.text.replace(/ [+-].*/, ''))).toEqual(['NGL', 'FFL F1', 'FFL F2', 'TOP']);
      const tower = labels(120, kind);
      const floors = tower.slice(1, -1);
      expect(floors[0].text).toContain('FFL F1 +0');
      expect(tower.at(-1)!.text).toContain('TOP +419.200');
      expect(floors.length).toBeGreaterThan(20);
      for (let i = 1; i < floors.length; i++) expect(floors[i - 1].y - floors[i].y, floors[i].text).toBeGreaterThan(floors[i].size * 1.2);
    }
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
