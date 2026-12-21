// CSV import/export: bill of quantities and material price lists (Excel-friendly UTF-8 with BOM).
import type { Material, MaterialCategory, Project, PurchaseUnit } from '../model/types';
import type { Boq } from '../materials/boq';
import { UNIT_NAMES } from '../materials/defaults';
import { UNSAFE_KEYS } from '../model/repair';

const BOM = '﻿';

function cell(v: unknown): string {
  const s = v === undefined || v === null ? '' : String(v);
  // neutralise spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  // quote anything with a separator, quote or line break (a lone \r counts: spreadsheets end rows on it)
  return /[",\r\n;]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function toCsv(rows: unknown[][]): string {
  return BOM + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function parseCsv(text: string): string[][] {
  const src = text.replace(/^﻿/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = '';
  let q = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (q) {
      if (ch === '"') {
        if (src[i + 1] === '"') {
          cur += '"';
          i++;
        } else q = false;
      } else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',' || ch === ';') {
      row.push(cur);
      cur = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cur);
      rows.push(row);
      row = [];
      cur = '';
    } else cur += ch;
  }
  if (cur || row.length) {
    row.push(cur);
    rows.push(row);
  }
  return rows.filter((r) => r.some((c) => c.trim() !== ''));
}

export function boqToCsv(p: Project, boq: Boq): string {
  const rows: unknown[][] = [
    ['ErfZero bill of quantities'],
    ['Project', p.meta.name],
    ['Erf', p.meta.erfNumber, 'Currency', boq.currency, 'Prices', p.settings.pricesIncludeVat ? 'entered incl. VAT' : 'entered excl. VAT'],
    [],
    ['Category', 'Material', 'Unit', 'Net quantity', 'Purchase', 'Purchase quantity', `Unit price excl. VAT (${boq.currency})`, `Amount excl. VAT (${boq.currency})`, 'Supplier', 'SKU'],
  ];
  for (const l of boq.lines) {
    rows.push([
      l.material.category, l.material.name, UNIT_NAMES[l.material.unit], round(l.netQty, 3), l.purchase.text, round(l.purchase.purchaseQty, 3),
      round(l.unitPrice, 2), round(l.cost, 2), l.material.supplier, l.material.sku,
    ]);
  }
  rows.push([]);
  rows.push(['', 'Materials subtotal', '', '', '', '', '', round(boq.materials, 2)]);
  for (const x of boq.extras) rows.push(['', x.label, '', '', '', '', '', round(x.amount, 2)]);
  rows.push(['', 'Subtotal', '', '', '', '', '', round(boq.subtotal, 2)]);
  rows.push(['', `Contingency (${p.settings.contingencyPct}%)`, '', '', '', '', '', round(boq.contingency, 2)]);
  rows.push(['', `VAT (${Math.round(p.settings.vatRate * 100)}%)`, '', '', '', '', '', round(boq.vat, 2)]);
  rows.push(['', 'Total', '', '', '', '', '', round(boq.total, 2)]);
  rows.push([]);
  rows.push(['Cost per group']);
  for (const g of boq.groups) rows.push(['', g.group, '', '', '', '', '', round(g.cost, 2)]);
  return toCsv(rows);
}

function round(n: number, d: number) {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

const MAT_HEADER = ['id', 'name', 'category', 'unit', 'price', 'currency', 'increment', 'waste_pct', 'coverage', 'coverage_unit', 'length_mm', 'width_mm', 'height_mm', 'standard_lengths_m', 'bulk', 'supplier', 'sku', 'notes'];

export function materialsToCsv(p: Project): string {
  const rows: unknown[][] = [MAT_HEADER];
  for (const m of Object.values(p.materials)) {
    rows.push([
      m.id, m.name, m.category, m.unit, m.price, m.currency, m.increment, m.wastePct, m.coverage ?? '', m.coverageUnit ?? '',
      m.size?.length ?? '', m.size?.width ?? '', m.size?.height ?? '', (m.standardLengths ?? []).join(' '),
      m.bulk.map((b) => `${b.label}:${b.qty}:${b.price}`).join(' | '), m.supplier, m.sku, m.notes,
    ]);
  }
  return toCsv(rows);
}

const CATS: MaterialCategory[] = ['Masonry', 'Cement & aggregates', 'Concrete & steel', 'Timber', 'Roofing', 'Ceilings & insulation', 'Finishes', 'Waterproofing', 'Doors & windows', 'Plumbing', 'Electrical', 'Other'];

/** Upsert materials from a CSV (same columns as the export; only id/name and price are required). */
export function materialsFromCsv(text: string, p: Project): { materials: Record<string, Material>; added: number; updated: number } {
  const rows = parseCsv(text);
  if (rows.length < 2) throw new Error('The file has no data rows.');
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (name: string) => head.indexOf(name);
  if (col('price') < 0 || (col('id') < 0 && col('name') < 0)) throw new Error('Columns "id" or "name", and "price" are required.');
  const materials: Record<string, Material> = structuredClone(p.materials);
  let added = 0;
  let updated = 0;
  const num = (v: string | undefined) => parseAmount(v ?? '');
  for (const r of rows.slice(1)) {
    const get = (name: string) => (col(name) >= 0 ? r[col(name)]?.trim() : undefined);
    const id = get('id') || '';
    const name = get('name') || '';
    // ids name the library's own entries only: "__proto__" and friends would reach every object
    if (UNSAFE_KEYS.has(id)) throw new Error(`Row ${rows.indexOf(r) + 1} has an id that cannot be used: "${id}".`);
    let target = id && Object.hasOwn(materials, id) ? materials[id] : undefined;
    if (!target && name) target = Object.values(materials).find((m) => m.name.toLowerCase() === name.toLowerCase());
    const price = num(get('price'));
    if (target) {
      if (price !== undefined) target.price = price;
      if (get('currency')) target.currency = get('currency')!.toUpperCase();
      if (get('supplier') !== undefined && get('supplier') !== '') target.supplier = get('supplier')!;
      if (get('sku') !== undefined && get('sku') !== '') target.sku = get('sku')!;
      const bulk = get('bulk');
      if (bulk) target.bulk = parseBulk(bulk);
      updated++;
    } else if (name && price !== undefined) {
      const nid = id || `mat-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}`;
      const cat = CATS.find((c) => c.toLowerCase() === (get('category') ?? '').toLowerCase()) ?? 'Other';
      const unit = (Object.keys(UNIT_NAMES) as PurchaseUnit[]).find((u) => u === get('unit')) ?? 'each';
      const L = num(get('length_mm'));
      const W = num(get('width_mm'));
      const H = num(get('height_mm'));
      materials[nid] = {
        id: nid, name, category: cat, unit, price, currency: (get('currency') || p.settings.currency).toUpperCase(),
        increment: num(get('increment')) ?? 1, wastePct: num(get('waste_pct')) ?? 5,
        coverage: num(get('coverage')), coverageUnit: (get('coverage_unit') || undefined) as Material['coverageUnit'],
        size: L || W || H ? { length: L ?? 0, width: W ?? 0, height: H ?? 0 } : undefined,
        standardLengths: (get('standard_lengths_m') ?? '').split(/\s+/).map(parseFloat).filter((x) => x > 0),
        bulk: parseBulk(get('bulk') ?? ''), supplier: get('supplier') ?? '', sku: get('sku') ?? '', notes: get('notes') ?? '',
      };
      if (!materials[nid].standardLengths?.length) delete materials[nid].standardLengths;
      added++;
    }
  }
  return { materials, added, updated };
}

/**
 * A number as suppliers write it: "1234.50", "R 1 234,50", "1,234.50", "1.234,50", "12 500".
 * When both "," and "." appear, the later one is the decimal mark. A lone "," is a decimal comma
 * ("2,5") unless exactly three digits follow it ("2,500" = two thousand five hundred).
 */
export function parseAmount(text: string): number | undefined {
  let t = text.replace(/[^\d.,-]/g, '');
  const comma = t.lastIndexOf(',');
  const dot = t.lastIndexOf('.');
  if (comma >= 0 && dot >= 0) {
    t = comma > dot ? t.replace(/\./g, '').replace(',', '.') : t.replace(/,/g, '');
  } else if (comma >= 0) {
    const parts = t.split(',');
    t = parts.length > 2 || parts[parts.length - 1].length === 3 ? parts.join('') : t.replace(',', '.');
  } else if ((t.match(/\./g) ?? []).length > 1) {
    t = t.replace(/\./g, '');
  }
  const n = parseFloat(t);
  return Number.isFinite(n) ? n : undefined;
}

function parseBulk(s: string) {
  return s.split('|').map((x) => x.trim()).filter(Boolean).map((x) => {
    const parts = x.split(':');
    const price = parseFloat(parts.pop() ?? '');
    const qty = parseFloat(parts.pop() ?? '');
    return { label: parts.join(':') || 'Bulk', qty, price };
  }).filter((b) => b.qty > 0 && b.price >= 0);
}
