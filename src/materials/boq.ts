// Take-off (quantities per element) and bill of quantities (purchase and cost per material).
import type {
  Element, Fixture, FixtureKind, Id, Material, Opening, Pipe, Project, Room, Wall,
} from '../model/types';
import { convert } from '../model/currency';
import { dist } from '../geometry/geom';
import {
  calcAssembly, ceilingMeasures, foundationMeasures, openingUnitQty, projectCalcContext, roofElementMeasures,
  slabMeasures, wallMeasures, type CalcInfo,
} from './calc';
import { purchase, type PurchaseResult } from './pricing';
import { grossFloorArea } from '../model/areas';

export type CostGroup =
  | 'Foundations' | 'Floors' | 'Walls' | 'Openings' | 'Roof' | 'Ceilings' | 'Structure' | 'Plumbing' | 'Electrical' | 'Other';

export const COST_GROUPS: CostGroup[] = [
  'Foundations', 'Floors', 'Walls', 'Openings', 'Roof', 'Ceilings', 'Structure', 'Plumbing', 'Electrical', 'Other',
];

export interface TakeoffEntry {
  elementId: Id;
  elementType: Element['type'];
  levelId: Id;
  group: CostGroup;
  label: string;
  materialId: Id;
  qty: number;
  lengths?: number[];
  wastePct: number;
}

export interface TakeoffInfo extends CalcInfo {
  elementId: Id;
  group: CostGroup;
}

export interface Takeoff {
  entries: TakeoffEntry[];
  infos: TakeoffInfo[];
  warnings: string[];
}

const FIXTURE_MATERIAL: Partial<Record<FixtureKind, string>> = {
  wc: 'wc-suite', basin: 'basin', shower: 'shower', bath: 'bath', sink: 'sink', urinal: 'urinal',
  gully: 'gully', 'rodding-eye': 'rodding-eye', 'inspection-eye': 'inspection-eye', 'vent-valve': 'vent-valve',
  stopcock: 'stopcock', tap: 'tap', 'washing-machine': 'tap', dishwasher: 'tap',
  socket: 'el-socket', 'socket-double': 'el-socket-double', light: 'el-light', switch: 'el-switch', db: 'el-db',
  isolator: 'el-isolator', stove: 'el-stove', data: 'el-data', 'smoke-detector': 'el-smoke', extractor: 'el-extractor',
  extinguisher: 'fire-extinguisher', 'hose-reel': 'fire-hose-reel',
};

export const PLUMBING_KINDS: FixtureKind[] = [
  'wc', 'basin', 'shower', 'bath', 'sink', 'geyser', 'washing-machine', 'dishwasher', 'urinal', 'gully', 'stopcock',
  'rodding-eye', 'inspection-eye', 'vent-valve', 'sewer-connection', 'tap',
];
export const ELECTRICAL_KINDS: FixtureKind[] = [
  'socket', 'socket-double', 'light', 'switch', 'db', 'isolator', 'stove', 'data', 'smoke-detector', 'extractor',
];

export function defaultFixtureMaterial(f: Fixture): string | null {
  if (f.kind === 'geyser') {
    if (f.geyserType === 'heat-pump') return 'heat-pump-150';
    if (f.geyserType === 'solar' || f.geyserType === 'solar-electric') return 'solar-150';
    return 'geyser-150';
  }
  return FIXTURE_MATERIAL[f.kind] ?? null;
}

export function defaultPipeMaterial(p: Pipe): string {
  if (p.kind === 'cold' || p.kind === 'hot') return 'pipe-water-22';
  if (p.kind === 'storm') return p.diameter >= 100 ? 'pipe-pvc-110' : 'downpipe-pvc';
  return p.diameter >= 100 ? 'pipe-pvc-110' : 'pipe-pvc-50';
}

export function fixtureGroup(kind: FixtureKind): CostGroup {
  if (PLUMBING_KINDS.includes(kind)) return 'Plumbing';
  if (ELECTRICAL_KINDS.includes(kind)) return 'Electrical';
  return 'Other';
}

/** The lowest level is treated as the ground floor (gets foundations and surface beds). */
export function groundLevelId(p: Project): Id {
  return [...p.levels].sort((a, b) => a.elevation - b.elevation)[0]?.id ?? '';
}

export function computeTakeoff(p: Project): Takeoff {
  const ctx = projectCalcContext(p);
  const entries: TakeoffEntry[] = [];
  const infos: TakeoffInfo[] = [];
  const warnings: string[] = [];
  const all = Object.values(p.elements);
  const openings = all.filter((e): e is Opening => e.type === 'door' || e.type === 'window');
  const ground = groundLevelId(p);

  const push = (el: Element, group: CostGroup, res: ReturnType<typeof calcAssembly>) => {
    for (const l of res.lines) {
      entries.push({
        elementId: el.id, elementType: el.type, levelId: el.levelId, group, label: l.label, materialId: l.materialId,
        qty: l.qty, lengths: l.lengths, wastePct: l.wastePct,
      });
    }
    for (const i of res.infos) infos.push({ ...i, elementId: el.id, group });
  };

  const single = (el: Element, group: CostGroup, materialId: string | null | undefined, qty: number, label: string, lengths?: number[]) => {
    if (!materialId || qty <= 0) return;
    const mat = p.materials[materialId];
    if (!mat) {
      warnings.push(`${el.name || el.type}: material "${materialId}" is not in the library.`);
      return;
    }
    entries.push({
      elementId: el.id, elementType: el.type, levelId: el.levelId, group, label, materialId, qty, lengths,
      wastePct: mat.wastePct,
    });
  };

  for (const el of all) {
    switch (el.type) {
      case 'wall': {
        const w = el as Wall;
        const asm = p.assemblies[w.assemblyId];
        if (!asm) {
          warnings.push(`Wall "${w.name || w.id}" has no assembly; no materials calculated.`);
        } else {
          push(w, 'Walls', calcAssembly(asm, wallMeasures(w, openings), ctx, { heightMm: w.height }));
        }
        if (w.levelId === ground && w.foundationId) {
          const fd = p.assemblies[w.foundationId];
          if (fd) push(w, 'Foundations', calcAssembly(fd, foundationMeasures(w), ctx));
        }
        break;
      }
      case 'door':
      case 'window': {
        const op = el as Opening;
        if (op.materialId) single(op, 'Openings', op.materialId, openingUnitQty(op, p.materials[op.materialId]), op.type === 'door' ? 'Door set' : 'Window');
        break;
      }
      case 'slab': {
        const asm = p.assemblies[el.assemblyId];
        if (asm) push(el, 'Floors', calcAssembly(asm, slabMeasures(el), ctx));
        break;
      }
      case 'roof': {
        const asm = p.assemblies[el.assemblyId];
        if (asm) push(el, 'Roof', calcAssembly(asm, roofElementMeasures(el), ctx));
        break;
      }
      case 'room': {
        const r = el as Room;
        if (r.ceilingId) {
          const asm = p.assemblies[r.ceilingId];
          if (asm) push(r, 'Ceilings', calcAssembly(asm, ceilingMeasures(r), ctx));
        }
        break;
      }
      case 'column': {
        if (el.material === 'concrete') {
          const vol = (el.width / 1000) * (el.depth / 1000) * (el.height / 1000);
          infos.push({ elementId: el.id, group: 'Structure', label: 'Column concrete', value: vol, unit: 'm3' });
          const mix = p.mixes['mix-c25'];
          if (mix) {
            for (const c of mix.constituents) single(el, 'Structure', c.materialId, vol * c.perM3, `Column concrete (${mix.name})`);
          }
          single(el, 'Structure', 'rebar-y12', vol * 120, 'Column rebar estimate');
        }
        break;
      }
      case 'stair': {
        const going = el.run / Math.max(1, el.risers - 1);
        const riser = el.rise / Math.max(1, el.risers);
        const slope = Math.hypot(el.run, el.rise) / 1000;
        const vol = (el.width / 1000) * (slope * 0.15 + (el.risers * (going / 1000) * (riser / 1000)) / 2);
        infos.push({ elementId: el.id, group: 'Structure', label: 'Stair concrete', value: vol, unit: 'm3' });
        const mix = p.mixes['mix-c25'];
        if (mix) for (const c of mix.constituents) single(el, 'Structure', c.materialId, vol * c.perM3, `Stair concrete (${mix.name})`);
        break;
      }
      case 'fixture': {
        const f = el as Fixture;
        const mid = f.materialId === null ? defaultFixtureMaterial(f) : f.materialId;
        single(f, fixtureGroup(f.kind), mid, 1, f.kind);
        break;
      }
      case 'pipe': {
        const pp = el as Pipe;
        const mid = pp.materialId ?? defaultPipeMaterial(pp);
        let L = 0;
        for (let i = 0; i < pp.points.length - 1; i++) L += dist(pp.points[i], pp.points[i + 1]) / 1000;
        const mat = p.materials[mid];
        single(pp, 'Plumbing', mid, L, `${pp.kind} pipe Ø${pp.diameter}`, mat?.standardLengths?.length ? [L] : undefined);
        break;
      }
      default:
        break;
    }
  }
  return { entries, infos, warnings };
}

export interface BoqLine {
  material: Material;
  netQty: number;
  purchase: PurchaseResult;
  /** Cost excluding VAT, in the display currency. */
  cost: number;
  unitPrice: number;
  byGroup: Partial<Record<CostGroup, number>>;
  entries: TakeoffEntry[];
  missingRate: boolean;
}

export interface Boq {
  currency: string;
  lines: BoqLine[];
  groups: { group: CostGroup; cost: number }[];
  materials: number;
  extras: { label: string; amount: number }[];
  extrasTotal: number;
  subtotal: number;
  contingency: number;
  vat: number;
  total: number;
  floorArea: number;
  costPerM2: number;
  warnings: string[];
}

export function computeBoq(p: Project, takeoff: Takeoff = computeTakeoff(p)): Boq {
  const cur = p.settings.currency;
  const rates = p.settings.zarPerUnit;
  const vatDiv = p.settings.pricesIncludeVat ? 1 + p.settings.vatRate : 1;
  const warnings = [...takeoff.warnings];
  const byMat = new Map<Id, TakeoffEntry[]>();
  for (const e of takeoff.entries) {
    const list = byMat.get(e.materialId) ?? [];
    list.push(e);
    byMat.set(e.materialId, list);
  }
  const lines: BoqLine[] = [];
  const groupTotals = new Map<CostGroup, number>();
  for (const [mid, list] of byMat) {
    const mat = p.materials[mid];
    if (!mat) {
      warnings.push(`Material "${mid}" used by an assembly is missing from the library.`);
      continue;
    }
    const pur = purchase(mat, list);
    let cost = convert(pur.cost / vatDiv, mat.currency, cur, rates);
    let unitPrice = convert(mat.price / vatDiv, mat.currency, cur, rates);
    let missingRate = false;
    if (!Number.isFinite(cost)) {
      missingRate = true;
      warnings.push(`No exchange rate for ${mat.currency} → ${cur} (${mat.name}). Set it in Settings › Currency.`);
      cost = 0;
      unitPrice = 0;
    }
    const net = list.reduce((s, e) => s + e.qty, 0);
    const byGroup: Partial<Record<CostGroup, number>> = {};
    for (const e of list) {
      const share = net > 0 ? (e.qty / net) * cost : cost / list.length;
      byGroup[e.group] = (byGroup[e.group] ?? 0) + share;
    }
    for (const [g, v] of Object.entries(byGroup) as [CostGroup, number][]) groupTotals.set(g, (groupTotals.get(g) ?? 0) + v);
    lines.push({ material: mat, netQty: net, purchase: pur, cost, unitPrice, byGroup, entries: list, missingRate });
  }
  lines.sort((a, b) => a.material.category.localeCompare(b.material.category) || a.material.name.localeCompare(b.material.name));
  const materials = lines.reduce((s, l) => s + l.cost, 0);
  const floorArea = grossFloorArea(p);
  const extras = p.extras.map((x) => {
    let amount = 0;
    if (x.kind === 'fixed') amount = convert(x.amount / vatDiv, x.currency, cur, rates);
    else if (x.kind === 'perM2') amount = convert((x.amount * floorArea) / vatDiv, x.currency, cur, rates);
    else amount = (materials * x.amount) / 100;
    if (!Number.isFinite(amount)) {
      warnings.push(`No exchange rate for ${x.currency} → ${cur} (${x.label}).`);
      amount = 0;
    }
    return { label: x.label, amount };
  });
  const extrasTotal = extras.reduce((s, x) => s + x.amount, 0);
  const subtotal = materials + extrasTotal;
  const contingency = (subtotal * p.settings.contingencyPct) / 100;
  const vat = (subtotal + contingency) * p.settings.vatRate;
  const total = subtotal + contingency + vat;
  return {
    currency: cur,
    lines,
    groups: [...groupTotals.entries()].map(([group, cost]) => ({ group, cost })).sort(
      (a, b) => COST_GROUPS.indexOf(a.group) - COST_GROUPS.indexOf(b.group),
    ),
    materials,
    extras,
    extrasTotal,
    subtotal,
    contingency,
    vat,
    total,
    floorArea,
    costPerM2: floorArea > 0 ? total / floorArea : 0,
    warnings,
  };
}

/** Costed quantities for a single element (for the properties panel). */
export function elementCost(p: Project, takeoff: Takeoff, boq: Boq, elementId: Id) {
  const entries = takeoff.entries.filter((e) => e.elementId === elementId);
  const infos = takeoff.infos.filter((i) => i.elementId === elementId);
  let cost = 0;
  const rows = entries.map((e) => {
    const line = boq.lines.find((l) => l.material.id === e.materialId);
    const mat = p.materials[e.materialId];
    // proportional share of the line's purchase cost
    const share = line && line.netQty > 0 ? (e.qty / line.netQty) * line.cost : 0;
    cost += share;
    return { entry: e, material: mat, share };
  });
  return { rows, infos, cost };
}
