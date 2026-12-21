// Repairs what a project file says before the app uses it. A file can be damaged (a sync conflict, a
// half-written copy, hand editing) or crafted, so nothing in it is trusted: every element, material,
// mix and assembly is checked against the shape the app itself makes. A value of the wrong type falls
// back to a sensible default; an element without usable geometry is dropped; keys such as "__proto__"
// are ignored. Whatever comes out can be drawn, costed, checked and exported without throwing.
import type {
  Assembly, Component, Element, ExtraCost, Level, Material, Mix, Project, ProjectMeta, ProjectSettings, Site, Vec2,
} from './types';

/** Keys that must never be copied from a file. */
export const UNSAFE_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
/** Largest coordinate or length accepted, in millimetres (10 km). */
export const LIMIT_MM = 1e7;

type Obj = Record<string, unknown>;

export function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Own, safe entries of an object (none for anything that is not a plain object). */
export function safeEntries(v: unknown): [string, unknown][] {
  return isObj(v) ? Object.keys(v).filter((k) => !UNSAFE_KEYS.has(k)).map((k) => [k, v[k]]) : [];
}

export function num(v: unknown, fallback: number, min = -LIMIT_MM, max = LIMIT_MM): number {
  return typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max ? v : fallback;
}

export function str(v: unknown, fallback: string): string {
  return typeof v === 'string' ? v : fallback;
}

export function oneOf<T extends string>(v: unknown, allowed: readonly T[], fallback: T): T {
  return typeof v === 'string' && (allowed as readonly string[]).includes(v) ? (v as T) : fallback;
}

export function vec(v: unknown): Vec2 | null {
  if (!isObj(v)) return null;
  const { x, y } = v;
  return typeof x === 'number' && typeof y === 'number' && Math.abs(x) <= LIMIT_MM && Math.abs(y) <= LIMIT_MM && Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
}

export function points(v: unknown, min: number): Vec2[] | null {
  if (!Array.isArray(v)) return null;
  // Array.from, not map: map keeps the holes of a sparse array, and every() would skip them
  const pts = Array.from(v, vec);
  return pts.length >= min && pts.every(Boolean) ? (pts as Vec2[]) : null;
}

/** Fields whose value must be above zero (sizes): anything else falls back to the default. */
const POSITIVE = new Set(['thickness', 'height', 'width', 'depth', 'length', 'span', 'run', 'rise', 'risers', 'diameter', 'size', 'plateHeight', 'ceilingHeight']);
/** References that may be empty (no material, no ceiling, no footing). */
const NULLABLE = new Set(['materialId', 'foundationId', 'ceilingId']);
/** Allowed ranges for fields that are not plain coordinates. */
const RANGES: Record<string, [number, number]> = {
  pitch: [0, 75], rotation: [-3600, 3600], gradient: [0, 10000], openableFraction: [0, 1], glazedFraction: [0, 1],
  risers: [1, 200], size: [0.5, 100], overhang: [0, 5000], mountHeight: [0, 20000],
};

/**
 * Conform a raw object to a template: the template's keys and types, the raw values where they fit.
 * Strings, booleans and finite numbers the template does not know are kept; anything else is dropped.
 */
function conform<T extends object>(raw: Obj, template: T, enums: Record<string, readonly string[]> = {}): T {
  const out: Obj = {};
  const t = template as Obj;
  for (const [k, def] of Object.entries(t)) {
    const r = raw[k];
    if (enums[k]) out[k] = oneOf(r, enums[k], def as string);
    else if (typeof def === 'number') {
      const [lo, hi] = RANGES[k] ?? (POSITIVE.has(k) && def > 0 ? [Number.EPSILON, LIMIT_MM] : [-LIMIT_MM, LIMIT_MM]);
      out[k] = num(r, def, lo, hi);
    } else if (NULLABLE.has(k) && r === null) out[k] = null;
    else if (typeof def === 'string') out[k] = str(r, def);
    else if (typeof def === 'boolean') out[k] = typeof r === 'boolean' ? r : def;
    else if (def === null) out[k] = typeof r === 'string' ? r : null;
    else if (isObj(def) && 'x' in def && 'y' in def) out[k] = vec(r) ?? def;
    else out[k] = def;
  }
  for (const [k, v] of safeEntries(raw)) {
    if (k in out) continue;
    if (typeof v === 'string' || typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= LIMIT_MM)) out[k] = v;
  }
  return out as T;
}

// ---- enumerations (kept in step with types.ts) ---------------------------------------------------
export const OCCUPANCY_CLASSES = ['A1', 'A2', 'A3', 'A4', 'A5', 'B1', 'B2', 'B3', 'C1', 'C2', 'D1', 'D2', 'D3', 'D4', 'E1', 'E2', 'E3', 'E4',
  'F1', 'F2', 'F3', 'G1', 'H1', 'H2', 'H3', 'H4', 'H5', 'J1', 'J2', 'J3', 'J4'] as const;
export const MATERIAL_CATEGORIES = ['Masonry', 'Cement & aggregates', 'Concrete & steel', 'Timber', 'Roofing', 'Ceilings & insulation', 'Finishes',
  'Waterproofing', 'Doors & windows', 'Plumbing', 'Electrical', 'Other'] as const;
export const PURCHASE_UNITS = ['each', 'bag', 'm', 'm2', 'm3', 'kg', 'l', 'roll', 'sheet', 'box', 'tin', 'length', 'set', 'pallet', 'load'] as const;
export const FIXTURE_KINDS = ['wc', 'basin', 'shower', 'bath', 'sink', 'geyser', 'washing-machine', 'dishwasher', 'urinal', 'gully', 'stopcock',
  'rodding-eye', 'inspection-eye', 'vent-valve', 'sewer-connection', 'tap', 'socket', 'socket-double', 'light', 'switch', 'db', 'isolator',
  'stove', 'data', 'smoke-detector', 'extractor', 'extinguisher', 'hose-reel'] as const;
const ENUMS: Record<string, Record<string, readonly string[]>> = {
  door: { doorKind: ['hinged', 'double', 'sliding', 'garage', 'opening'], windowKind: ['casement', 'sliding', 'fixed', 'top-hung', 'louvre'], glazing: ['none', 'standard', 'safety'] },
  window: { doorKind: ['hinged', 'double', 'sliding', 'garage', 'opening'], windowKind: ['casement', 'sliding', 'fixed', 'top-hung', 'louvre'], glazing: ['none', 'standard', 'safety'] },
  room: { usage: ['living', 'dining', 'kitchen', 'bedroom', 'study', 'bathroom', 'toilet', 'laundry', 'scullery', 'passage', 'entrance', 'garage',
    'store', 'office', 'classroom', 'hall', 'retail', 'restaurant', 'plant', 'stair', 'patio', 'other'] },
  roof: { shape: ['gable', 'hip', 'mono', 'flat'] },
  column: { material: ['concrete', 'steel', 'brick', 'timber'] },
  fixture: { kind: FIXTURE_KINDS, geyserType: ['electric', 'solar', 'heat-pump', 'gas', 'solar-electric'] },
  pipe: { kind: ['soil', 'waste', 'vent', 'storm', 'cold', 'hot'] },
};

// ---- elements ------------------------------------------------------------------------------------
/** Templates for each element type, made by the app's own factories (passed in to avoid a cycle). */
export type ElementTemplates = Record<Element['type'], Element>;

/** What each type needs to exist at all; without it the element is dropped. */
function geometry(type: string, raw: Obj): Obj | null {
  switch (type) {
    case 'wall':
    case 'dimension': {
      const a = vec(raw.a);
      const b = vec(raw.b);
      return a && b && Math.hypot(a.x - b.x, a.y - b.y) >= 1 ? { a, b } : null;
    }
    case 'door':
    case 'window':
      return typeof raw.wallId === 'string' ? { wallId: raw.wallId } : null;
    case 'room':
    case 'slab': {
      const p = points(raw.points, 3);
      return p ? { points: p } : null;
    }
    case 'pipe': {
      const p = points(raw.points, 2);
      return p ? { points: p } : null;
    }
    case 'roof': {
      const c = vec(raw.center);
      return c ? { center: c } : null;
    }
    case 'column':
    case 'stair':
    case 'fixture':
    case 'label': {
      const at = vec(raw.at);
      return at ? { at } : null;
    }
    default:
      return null;
  }
}

export function repairElement(id: string, raw: unknown, templates: ElementTemplates, levelIds: Set<string>, fallbackLevel: string): Element | null {
  if (UNSAFE_KEYS.has(id) || !isObj(raw) || typeof raw.type !== 'string' || !(raw.type in templates)) return null;
  const type = raw.type as Element['type'];
  const geo = geometry(type, raw);
  if (!geo) return null;
  const el = { ...conform(raw, templates[type] as unknown as Obj, ENUMS[type] ?? {}), ...geo, id, type } as Obj;
  if (typeof el.levelId !== 'string' || !levelIds.has(el.levelId)) el.levelId = fallbackLevel;
  return el as unknown as Element;
}

// ---- library -------------------------------------------------------------------------------------
export function repairMaterial(id: string, raw: unknown, standard?: Material): Material | null {
  if (UNSAFE_KEYS.has(id) || !isObj(raw)) return null;
  const base: Material = standard ?? {
    id, name: id, category: 'Other', unit: 'each', increment: 1, price: 0, currency: 'ZAR', bulk: [], wastePct: 5, supplier: '', sku: '', notes: '',
  };
  const name = str(raw.name, '').trim() || base.name;
  const m: Material = {
    id,
    name,
    category: oneOf(raw.category, MATERIAL_CATEGORIES, base.category),
    unit: oneOf(raw.unit, PURCHASE_UNITS, base.unit),
    increment: num(raw.increment, base.increment, 1e-6, 1e6),
    price: num(raw.price, base.price, 0, 1e9),
    currency: typeof raw.currency === 'string' && /^[A-Za-z]{3}$/.test(raw.currency) ? raw.currency.toUpperCase() : base.currency,
    bulk: Array.isArray(raw.bulk)
      ? raw.bulk.filter(isObj).map((b) => ({ label: str(b.label, 'Bulk'), qty: num(b.qty, 0, 0, 1e9), price: num(b.price, -1, 0, 1e12) })).filter((b) => b.qty > 0 && b.price >= 0)
      : base.bulk,
    wastePct: num(raw.wastePct, base.wastePct, 0, 100),
    supplier: str(raw.supplier, base.supplier),
    sku: str(raw.sku, base.sku),
    notes: str(raw.notes, base.notes),
  };
  const size = isObj(raw.size) ? raw.size : undefined;
  if (size) {
    const s = { length: num(size.length, 0, 0, LIMIT_MM), width: num(size.width, 0, 0, LIMIT_MM), height: num(size.height, 0, 0, LIMIT_MM) };
    if (s.length || s.width || s.height) m.size = s;
  } else if (raw.size === undefined && base.size) m.size = base.size;
  const cov = num(raw.coverage, 0, 0, 1e9);
  if (cov > 0) m.coverage = cov;
  const cu = oneOf(raw.coverageUnit, ['m2', 'm', 'm3', 'kg'] as const, '' as 'm2');
  if (cu) m.coverageUnit = cu;
  if (Array.isArray(raw.standardLengths)) {
    const ls = raw.standardLengths.filter((x): x is number => typeof x === 'number' && Number.isFinite(x) && x > 0 && x <= 100);
    if (ls.length) m.standardLengths = ls;
  }
  for (const k of ['conductivity', 'rValue'] as const) {
    const v = num(raw[k], -1, 0, 1e6);
    if (v >= 0 && raw[k] !== undefined) m[k] = v;
  }
  if (typeof raw.color === 'string') m.color = raw.color;
  if (typeof raw.builtIn === 'boolean') m.builtIn = raw.builtIn;
  return m;
}

export function repairMix(id: string, raw: unknown): Mix | null {
  if (UNSAFE_KEYS.has(id) || !isObj(raw)) return null;
  const mix: Mix = {
    id,
    name: str(raw.name, '').trim() || id,
    kind: oneOf(raw.kind, ['concrete', 'mortar', 'plaster', 'screed'] as const, 'concrete'),
    constituents: Array.isArray(raw.constituents)
      ? raw.constituents.filter(isObj).filter((c) => typeof c.materialId === 'string').map((c) => ({ materialId: c.materialId as string, perM3: num(c.perM3, 0, 0, 1e6) }))
      : [],
    notes: str(raw.notes, ''),
  };
  const s = num(raw.strengthMpa, -1, 0, 1000);
  if (s >= 0 && raw.strengthMpa !== undefined) mix.strengthMpa = s;
  if (typeof raw.builtIn === 'boolean') mix.builtIn = raw.builtIn;
  return mix;
}

const BASES = ['netArea', 'grossArea', 'planArea', 'length', 'perimeter', 'ridge', 'eaves', 'barge', 'hips', 'openings'] as const;
const COMPONENT_TEMPLATES: Record<Component['kind'], { template: Obj; enums?: Record<string, readonly string[]>; optional?: string[] }> = {
  masonry: { template: { materialId: '', skins: 2, joint: 10, collarJoint: 10, mortarMixId: '', mortarAllowancePct: 0 }, optional: ['foundationHeight'] },
  layer: { template: { thickness: 0, sides: 1, basis: 'area' }, enums: { basis: ['area', 'strip'] }, optional: ['width', 'mixId', 'materialId'] },
  cover: { template: { materialId: '', basis: 'netArea', sides: 1, coats: 1 }, enums: { basis: BASES }, optional: ['coverageOverride'] },
  linear: { template: { materialId: '', basis: 'length', multiplier: 1, rowSpacing: 0 }, enums: { basis: BASES } },
  members: {
    template: { materialId: '', spacing: 600, spacedAlong: 'length', memberLength: 'fixed', perSlope: false },
    enums: { spacedAlong: ['length', 'rafter', 'span'], memberLength: ['span', 'rafter', 'length', 'fixed'] }, optional: ['fixedLength'],
  },
  count: { template: { materialId: '', per: 'element', qty: 0 }, enums: { per: ['element', 'opening', 'm2', 'm', 'truss'] } },
  lintel: { template: { materialId: '', bearing: 150, perSkin: false, skins: 1 } },
};

function repairComponent(raw: unknown, i: number): Component | null {
  if (!isObj(raw) || typeof raw.kind !== 'string' || !(raw.kind in COMPONENT_TEMPLATES)) return null;
  const spec = COMPONENT_TEMPLATES[raw.kind as Component['kind']];
  const c: Obj = { id: str(raw.id, `c${i}`), kind: raw.kind, label: str(raw.label, raw.kind) };
  for (const [k, def] of Object.entries(spec.template)) {
    const r = raw[k];
    if (spec.enums?.[k]) c[k] = oneOf(r, spec.enums[k], def as string);
    else if (typeof def === 'number') c[k] = num(r, def, 0, 1e6);
    else if (typeof def === 'boolean') c[k] = typeof r === 'boolean' ? r : def;
    else c[k] = str(r, def as string);
  }
  for (const k of spec.optional ?? []) {
    if (typeof raw[k] === 'string') c[k] = raw[k];
    else if (typeof raw[k] === 'number' && Number.isFinite(raw[k]) && (raw[k] as number) >= 0) c[k] = raw[k];
  }
  const w = num(raw.wastePct, -1, 0, 100);
  if (w >= 0 && raw.wastePct !== undefined) c.wastePct = w;
  if (raw.kind === 'masonry' && isObj(raw.sizeOverride)) {
    const s = raw.sizeOverride;
    const size = { length: num(s.length, 0, 0, 1e5), width: num(s.width, 0, 0, 1e5), height: num(s.height, 0, 0, 1e5) };
    if (size.length && size.width && size.height) c.sizeOverride = size;
  }
  return c as unknown as Component;
}

export function repairAssembly(id: string, raw: unknown): Assembly | null {
  if (UNSAFE_KEYS.has(id) || !isObj(raw)) return null;
  const kind = oneOf(raw.kind, ['wall', 'floor', 'roof', 'ceiling', 'foundation'] as const, '' as 'wall');
  if (!kind) return null;
  const a: Obj = {
    id,
    name: str(raw.name, '').trim() || id,
    kind,
    description: str(raw.description, ''),
    thickness: num(raw.thickness, 0, 0, 1e5),
    color: str(raw.color, '#d6d3d1'),
    components: Array.isArray(raw.components) ? raw.components.map(repairComponent).filter(Boolean) : [],
  };
  const r = num(raw.rValue, -1, 0, 1000);
  if (r >= 0 && raw.rValue !== undefined) a.rValue = r;
  const cov = oneOf(raw.roofCovering, ['concrete-tile', 'clay-tile', 'metal-sheet', 'fibre-cement', 'membrane', 'thatch', 'slate'] as const, '' as 'slate');
  if (cov) a.roofCovering = cov;
  for (const k of ['masonry', 'hasDpc', 'hasDpm', 'builtIn']) if (typeof raw[k] === 'boolean') a[k] = raw[k];
  return a as unknown as Assembly;
}

// ---- project-wide parts --------------------------------------------------------------------------
export function repairMeta(raw: unknown, base: ProjectMeta): ProjectMeta {
  const r = isObj(raw) ? raw : {};
  const out = conform(r, base, { occupancyClass: OCCUPANCY_CLASSES, workType: ['new', 'addition', 'alteration'] });
  return out;
}

export function repairSettings(raw: unknown, base: ProjectSettings): ProjectSettings {
  const r = isObj(raw) ? raw : {};
  const rates: Record<string, number> = { ...base.zarPerUnit };
  for (const [k, v] of safeEntries(r.zarPerUnit)) {
    if (/^[A-Z]{3}$/.test(k) && typeof v === 'number' && Number.isFinite(v) && v > 0 && v < 1e9) rates[k] = v;
  }
  return {
    units: oneOf(r.units, ['metric', 'imperial'] as const, base.units),
    currency: typeof r.currency === 'string' && /^[A-Za-z]{3}$/.test(r.currency) ? r.currency.toUpperCase() : base.currency,
    zarPerUnit: rates,
    ratesUpdated: str(r.ratesUpdated, base.ratesUpdated),
    ratesSource: str(r.ratesSource, base.ratesSource),
    vatRate: num(r.vatRate, base.vatRate, 0, 1),
    pricesIncludeVat: typeof r.pricesIncludeVat === 'boolean' ? r.pricesIncludeVat : base.pricesIncludeVat,
    contingencyPct: num(r.contingencyPct, base.contingencyPct, 0, 100),
    climaticZone: Math.round(num(r.climaticZone, base.climaticZone, 1, 6)),
  };
}

export function repairSite(raw: unknown, base: Site): Site {
  const r = isObj(raw) ? raw : {};
  const boundary = points(r.boundary, 3) ?? [];
  const kinds = Array.isArray(r.edgeKinds) ? r.edgeKinds : [];
  const z = isObj(r.zoning) ? r.zoning : {};
  return {
    boundary,
    edgeKinds: boundary.map((_, i) => oneOf(kinds[i], ['street', 'side', 'rear'] as const, i === 0 ? 'street' : 'side')),
    northAngle: num(r.northAngle, base.northAngle, -360, 360),
    floorAboveGround: num(r.floorAboveGround, base.floorAboveGround, -10000, 10000),
    zoning: {
      maxCoveragePct: num(z.maxCoveragePct, base.zoning.maxCoveragePct, 0, 100),
      maxFar: num(z.maxFar, base.zoning.maxFar, 0, 100),
      maxHeight: num(z.maxHeight, base.zoning.maxHeight, 0, 1e6),
      maxStoreys: Math.round(num(z.maxStoreys, base.zoning.maxStoreys, 0, 200)),
      streetSetback: num(z.streetSetback, base.zoning.streetSetback, 0, 1e5),
      sideSetback: num(z.sideSetback, base.zoning.sideSetback, 0, 1e5),
      rearSetback: num(z.rearSetback, base.zoning.rearSetback, 0, 1e5),
    },
  };
}

export function repairLevels(raw: unknown, base: Level[]): Level[] {
  if (!Array.isArray(raw)) return base;
  const seen = new Set<string>();
  const levels: Level[] = [];
  raw.forEach((l, i) => {
    if (!isObj(l) || typeof l.id !== 'string' || !l.id || UNSAFE_KEYS.has(l.id) || seen.has(l.id)) return;
    seen.add(l.id);
    levels.push({ id: l.id, name: str(l.name, `Level ${i}`), elevation: num(l.elevation, i * 3000, -1e5, 1e6), height: num(l.height, 3000, 1000, 1e5) });
  });
  return levels.length ? levels : base;
}

export function repairExtras(raw: unknown): ExtraCost[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isObj).map((x, i) => ({
    id: str(x.id, `x${i}`),
    label: str(x.label, 'Extra'),
    kind: oneOf(x.kind, ['fixed', 'perM2', 'pctMaterials'] as const, 'fixed'),
    amount: num(x.amount, 0, 0, 1e12),
    currency: typeof x.currency === 'string' && /^[A-Za-z]{3}$/.test(x.currency) ? x.currency.toUpperCase() : 'ZAR',
  }));
}

export function repairCompliance(raw: unknown): Project['compliance'] {
  const r = isObj(raw) ? raw : {};
  const params: Record<string, number> = {};
  for (const [k, v] of safeEntries(r.params)) if (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e9) params[k] = v;
  const waived: Record<string, string> = {};
  for (const [k, v] of safeEntries(r.waived)) if (typeof v === 'string') waived[k] = v;
  return { params, waived };
}
