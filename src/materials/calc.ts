// Material quantity calculation: element measures x assembly components -> net quantities.
import type {
  Assembly, Component, Material, MeasureBasis, Mix, Opening, Project, Roof, Room, Slab, Wall,
} from '../model/types';
import { area, bounds, dist, perimeter } from '../geometry/geom';
import { roofMeasures } from '../geometry/roof';

export interface ElementMeasures {
  netArea: number; // m2
  grossArea: number; // m2
  planArea: number; // m2
  length: number; // m
  perimeter: number; // m
  height: number; // m
  span: number; // m
  rafter: number; // m
  ridge: number; // m
  hips: number; // m
  eaves: number; // m
  barge: number; // m
  slopes: number;
  /** Length of one full batten/purlin row (m). */
  rowLength: number;
  openings: number;
  openingWidths: number[]; // m
}

export interface CalcLine {
  materialId: string;
  /** Net quantity in purchase units (metres for standard-length items). */
  qty: number;
  /** Individual member lengths (m) for standard-length cutting. */
  lengths?: number[];
  wastePct: number;
  label: string;
}

export interface CalcInfo {
  label: string;
  value: number;
  unit: 'm3' | 'm2' | 'm' | 'each';
}

const ZERO: ElementMeasures = {
  netArea: 0, grossArea: 0, planArea: 0, length: 0, perimeter: 0, height: 0, span: 0, rafter: 0, ridge: 0,
  hips: 0, eaves: 0, barge: 0, slopes: 0, rowLength: 0, openings: 0, openingWidths: [],
};

export function wallMeasures(w: Wall, openings: Opening[]): ElementMeasures {
  const L = dist(w.a, w.b) / 1000;
  const H = w.height / 1000;
  const mine = openings.filter((o) => o.wallId === w.id);
  let openArea = 0;
  for (const o of mine) {
    const sill = o.type === 'door' ? 0 : o.sill;
    const h = Math.max(0, Math.min(w.height, sill + o.height) - sill);
    openArea += (o.width / 1000) * (h / 1000);
  }
  const gross = L * H;
  return {
    ...ZERO,
    netArea: Math.max(0, gross - openArea),
    grossArea: gross,
    planArea: L * (w.thickness / 1000),
    length: L,
    height: H,
    span: H,
    rowLength: L,
    openings: mine.length,
    openingWidths: mine.map((o) => o.width / 1000),
  };
}

export function polygonMeasures(points: { x: number; y: number }[]): ElementMeasures {
  const b = bounds(points);
  const w = (b.maxX - b.minX) / 1000;
  const h = (b.maxY - b.minY) / 1000;
  const a = area(points) / 1e6;
  return {
    ...ZERO,
    netArea: a,
    grossArea: a,
    planArea: a,
    perimeter: perimeter(points) / 1000,
    length: Math.max(w, h),
    span: Math.min(w, h),
    rowLength: Math.max(w, h),
  };
}

export function slabMeasures(s: Slab): ElementMeasures {
  return polygonMeasures(s.points);
}

export function ceilingMeasures(r: Room): ElementMeasures {
  return polygonMeasures(r.points);
}

export function roofElementMeasures(r: Roof): ElementMeasures {
  const m = roofMeasures(r);
  const Lo = m.length + (2 * r.overhang) / 1000;
  return {
    ...ZERO,
    netArea: m.slopeArea,
    grossArea: m.slopeArea,
    planArea: m.planArea,
    length: m.length,
    perimeter: m.eaves,
    height: m.riseHeight,
    span: m.span,
    rafter: m.rafterLength,
    ridge: m.ridge,
    hips: m.hips,
    eaves: m.eaves,
    barge: m.barge,
    slopes: m.slopes,
    rowLength: r.shape === 'hip' ? Math.max(1, Lo - (r.span + 2 * r.overhang) / 2000) : Lo,
  };
}

export function foundationMeasures(w: Wall): ElementMeasures {
  const L = dist(w.a, w.b) / 1000;
  return { ...ZERO, length: L, rowLength: L };
}

function basisValue(m: ElementMeasures, basis: MeasureBasis): number {
  switch (basis) {
    case 'netArea': return m.netArea;
    case 'grossArea': return m.grossArea;
    case 'planArea': return m.planArea;
    case 'length': return m.length;
    case 'perimeter': return m.perimeter;
    case 'ridge': return m.ridge;
    case 'eaves': return m.eaves;
    case 'barge': return m.barge;
    case 'hips': return m.hips;
    case 'openings': return m.openings;
    default: return 0;
  }
}

export interface CalcContext {
  materials: Record<string, Material>;
  mixes: Record<string, Mix>;
}

function waste(comp: Component, mat: Material | undefined): number {
  return comp.wastePct ?? mat?.wastePct ?? 0;
}

function mixLines(mixId: string, volume: number, label: string, ctx: CalcContext): CalcLine[] {
  const mix = ctx.mixes[mixId];
  if (!mix || volume <= 0) return [];
  return mix.constituents.map((c) => ({
    materialId: c.materialId,
    qty: volume * c.perM3,
    wastePct: ctx.materials[c.materialId]?.wastePct ?? 0,
    label: `${label} (${mix.name})`,
  }));
}

/** Masonry units per m2 of one skin, and mortar m3 per m2 of one skin, from unit size and joint. */
export function masonryRates(size: { length: number; width: number; height: number }, joint: number) {
  const perM2 = 1e6 / ((size.length + joint) * (size.height + joint));
  const unitVol = (size.length * size.width * size.height) / 1e9;
  const mortarPerM2 = Math.max(0, size.width / 1000 - perM2 * unitVol);
  return { perM2, mortarPerM2 };
}

function trussCount(assembly: Assembly, m: ElementMeasures): number {
  const truss = assembly.components.find(
    (c): c is Extract<Component, { kind: 'members' }> => c.kind === 'members' && c.spacedAlong === 'length',
  );
  if (!truss || truss.spacing <= 0) return 0;
  return Math.floor(m.length / (truss.spacing / 1000)) + 1;
}

/** Quantities for one assembly applied to one element's measures. */
export function calcAssembly(
  assembly: Assembly,
  m: ElementMeasures,
  ctx: CalcContext,
  opts: { heightMm?: number } = {},
): { lines: CalcLine[]; infos: CalcInfo[] } {
  const lines: CalcLine[] = [];
  const infos: CalcInfo[] = [];
  for (const comp of assembly.components) {
    const mat = 'materialId' in comp && comp.materialId ? ctx.materials[comp.materialId] : undefined;
    switch (comp.kind) {
      case 'masonry': {
        const size = comp.sizeOverride ?? mat?.size ?? { length: 222, width: 106, height: 73 };
        const ar = comp.foundationHeight ? m.length * (comp.foundationHeight / 1000) : m.netArea;
        if (ar <= 0) break;
        const r = masonryRates(size, comp.joint);
        const units = ar * r.perM2 * comp.skins;
        lines.push({ materialId: comp.materialId, qty: units, wastePct: waste(comp, mat), label: comp.label });
        const mortar =
          ar * (comp.skins * r.mortarPerM2 + Math.max(0, comp.skins - 1) * (comp.collarJoint / 1000)) *
          (1 + comp.mortarAllowancePct / 100);
        infos.push({ label: `${comp.label}: mortar`, value: mortar, unit: 'm3' });
        lines.push(...mixLines(comp.mortarMixId, mortar, `${comp.label} mortar`, ctx));
        break;
      }
      case 'layer': {
        const base = comp.basis === 'strip' ? m.length * ((comp.width ?? 0) / 1000) : m.netArea * comp.sides;
        const vol = base * (comp.thickness / 1000);
        if (vol <= 0) break;
        infos.push({ label: comp.label, value: vol, unit: 'm3' });
        if (comp.mixId) lines.push(...mixLines(comp.mixId, vol, comp.label, ctx));
        else if (comp.materialId) {
          const lm = ctx.materials[comp.materialId];
          const cov = lm?.coverageUnit === 'm3' && lm.coverage ? lm.coverage : 1;
          lines.push({ materialId: comp.materialId, qty: vol / cov, wastePct: waste(comp, lm), label: comp.label });
        }
        break;
      }
      case 'cover': {
        const measure = basisValue(m, comp.basis) * comp.sides * comp.coats;
        if (measure <= 0) break;
        const sizeCov = mat?.size ? (mat.size.length * mat.size.width) / 1e6 : undefined;
        const cov = comp.coverageOverride ?? mat?.coverage ?? sizeCov ?? 1;
        lines.push({ materialId: comp.materialId, qty: measure / cov, wastePct: waste(comp, mat), label: comp.label });
        break;
      }
      case 'linear': {
        const heightMm = opts.heightMm ?? m.height * 1000;
        const rows = comp.rowSpacing > 0 ? Math.max(1, Math.floor(heightMm / comp.rowSpacing)) : 1;
        const run = basisValue(m, comp.basis);
        if (run <= 0) break;
        const runs = rows * comp.multiplier;
        const total = run * runs;
        if (mat?.standardLengths?.length) {
          lines.push({
            materialId: comp.materialId, qty: total, lengths: new Array(Math.max(1, Math.round(runs))).fill(run),
            wastePct: waste(comp, mat), label: comp.label,
          });
        } else {
          const cov = mat?.coverage ?? 1;
          lines.push({ materialId: comp.materialId, qty: total / cov, wastePct: waste(comp, mat), label: comp.label });
        }
        break;
      }
      case 'members': {
        const s = comp.spacing / 1000;
        if (s <= 0) break;
        const memberLen =
          comp.memberLength === 'span' ? m.span
            : comp.memberLength === 'rafter' ? m.rafter
              : comp.memberLength === 'length' ? (comp.spacedAlong === 'rafter' ? m.rowLength : m.length)
                : (comp.fixedLength ?? 0) / 1000;
        let count: number;
        if (comp.spacedAlong === 'rafter') {
          // rows across all slopes: slope area / spacing gives the total run length
          const totalRun = m.netArea / s;
          count = memberLen > 0 ? Math.ceil(totalRun / memberLen) : 0;
        } else {
          const along = comp.spacedAlong === 'span' ? m.span : m.length;
          count = along > 0 ? Math.floor(along / s) + 1 : 0;
        }
        if (count <= 0 || memberLen <= 0) break;
        infos.push({ label: `${comp.label}: members`, value: count, unit: 'each' });
        if (mat?.unit === 'each') {
          lines.push({ materialId: comp.materialId, qty: count, wastePct: waste(comp, mat), label: comp.label });
        } else if (mat?.standardLengths?.length) {
          lines.push({
            materialId: comp.materialId, qty: count * memberLen, lengths: new Array(count).fill(memberLen),
            wastePct: waste(comp, mat), label: comp.label,
          });
        } else {
          lines.push({ materialId: comp.materialId, qty: count * memberLen, wastePct: waste(comp, mat), label: comp.label });
        }
        break;
      }
      case 'count': {
        const factor =
          comp.per === 'element' ? 1
            : comp.per === 'opening' ? m.openings
              : comp.per === 'm2' ? m.netArea
                : comp.per === 'm' ? m.length
                  : trussCount(assembly, m);
        const qty = comp.qty * factor;
        if (qty > 0) lines.push({ materialId: comp.materialId, qty, wastePct: waste(comp, mat), label: comp.label });
        break;
      }
      case 'lintel': {
        const lengths: number[] = [];
        const per = comp.perSkin ? Math.max(1, comp.skins) : 1;
        for (const w of m.openingWidths) {
          const need = w + (2 * comp.bearing) / 1000;
          for (let i = 0; i < per; i++) lengths.push(need);
        }
        if (lengths.length) {
          lines.push({
            materialId: comp.materialId, qty: lengths.reduce((a, b) => a + b, 0), lengths,
            wastePct: waste(comp, mat), label: comp.label,
          });
        }
        break;
      }
    }
  }
  return { lines, infos };
}

/** Thermal resistance estimate of an assembly (m2.K/W) from declared or layer values. */
export function assemblyRValue(assembly: Assembly, materials: Record<string, Material>): number {
  if (assembly.rValue && assembly.rValue > 0) return assembly.rValue;
  let r = 0;
  for (const comp of assembly.components) {
    if (comp.kind === 'cover') {
      const mat = materials[comp.materialId];
      if (mat?.rValue) r += mat.rValue;
      else if (mat?.conductivity && mat.size) r += mat.size.height / 1000 / mat.conductivity;
    } else if (comp.kind === 'layer' && comp.materialId) {
      const mat = materials[comp.materialId];
      if (mat?.conductivity) r += comp.thickness / 1000 / mat.conductivity;
    }
  }
  return r;
}

export function openingUnitQty(op: Opening, mat: Material | undefined): number {
  if (!mat) return 0;
  if (mat.unit === 'm2') return (op.width / 1000) * (op.height / 1000);
  return 1;
}

export function projectCalcContext(p: Project): CalcContext {
  return { materials: p.materials, mixes: p.mixes };
}
