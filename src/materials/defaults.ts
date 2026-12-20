// Built-in South African materials library, mixes and assemblies.
// Prices are indicative ZAR retail prices incl. 15% VAT (late 2026) for planning only:
// replace them with your supplier's quotes before relying on a cost estimate.
import type { Assembly, Material, MaterialCategory, Mix, PurchaseUnit } from '../model/types';

type M = Omit<Material, 'currency' | 'bulk' | 'supplier' | 'sku' | 'notes' | 'increment' | 'wastePct'> &
  Partial<Pick<Material, 'bulk' | 'notes' | 'increment' | 'wastePct'>>;

function mat(m: M): Material {
  return {
    currency: 'ZAR',
    bulk: [],
    supplier: '',
    sku: '',
    notes: '',
    increment: 1,
    wastePct: 5,
    builtIn: true,
    ...m,
  };
}

const range = (from: number, to: number, step: number): number[] => {
  const out: number[] = [];
  for (let x = from; x <= to + 1e-9; x += step) out.push(Math.round(x * 100) / 100);
  return out;
};

const TIMBER_LENGTHS = [3.0, 3.6, 4.2, 4.8, 5.4, 6.0, 6.6];

function timber(id: string, w: number, h: number, pricePerM: number, use: string): Material {
  return mat({
    id,
    name: `SA pine ${w}×${h} mm (${use})`,
    category: 'Timber',
    unit: 'm',
    size: { length: 6600, width: w, height: h },
    standardLengths: TIMBER_LENGTHS,
    price: pricePerM,
    wastePct: 5,
    notes: 'Structural SA pine (S5/S7). Priced per metre; quantities are cut from standard lengths 3.0 to 6.6 m.',
  });
}

function each(id: string, name: string, category: MaterialCategory, price: number, notes = ''): Material {
  return mat({ id, name, category, unit: 'each', price, wastePct: 0, notes });
}

export const DEFAULT_MATERIALS: Material[] = [
  // ---- Masonry -------------------------------------------------------------
  mat({
    id: 'brick-clay-stock', name: 'Clay stock brick 222×106×73', category: 'Masonry', unit: 'each',
    size: { length: 222, width: 106, height: 73 }, price: 2.95, color: '#b5651d',
    bulk: [{ label: 'Pallet (500)', qty: 500, price: 1350 }, { label: 'Load (10 000)', qty: 10000, price: 25000 }],
    notes: 'SANS 227 standard brick size. Plaster or face as required.',
  }),
  mat({
    id: 'brick-clay-face', name: 'Clay face brick 222×106×73', category: 'Masonry', unit: 'each',
    size: { length: 222, width: 106, height: 73 }, price: 6.5, color: '#9c4a2a',
    bulk: [{ label: 'Pallet (500)', qty: 500, price: 3000 }],
  }),
  mat({
    id: 'brick-cement', name: 'Cement brick 222×106×73', category: 'Masonry', unit: 'each',
    size: { length: 222, width: 106, height: 73 }, price: 2.6, color: '#9ca3af',
    bulk: [{ label: 'Pallet (500)', qty: 500, price: 1200 }],
  }),
  mat({
    id: 'brick-maxi', name: 'Cement maxi brick 290×140×90', category: 'Masonry', unit: 'each',
    size: { length: 290, width: 140, height: 90 }, price: 5.2, color: '#9ca3af',
    bulk: [{ label: 'Pallet (300)', qty: 300, price: 1450 }],
  }),
  mat({
    id: 'block-m90', name: 'Hollow concrete block M90 390×90×190', category: 'Masonry', unit: 'each',
    size: { length: 390, width: 90, height: 190 }, price: 8.9, color: '#a3a3a3',
    bulk: [{ label: 'Pallet (160)', qty: 160, price: 1320 }],
  }),
  mat({
    id: 'block-m140', name: 'Hollow concrete block M140 390×140×190', category: 'Masonry', unit: 'each',
    size: { length: 390, width: 140, height: 190 }, price: 11.5, color: '#a3a3a3',
    bulk: [{ label: 'Pallet (120)', qty: 120, price: 1300 }],
  }),
  mat({
    id: 'block-m190', name: 'Hollow concrete block M190 390×190×190', category: 'Masonry', unit: 'each',
    size: { length: 390, width: 190, height: 190 }, price: 14.5, color: '#a3a3a3',
    bulk: [{ label: 'Pallet (90)', qty: 90, price: 1250 }],
  }),
  mat({
    id: 'brickforce-75', name: 'Brickforce 75 mm × 20 m roll', category: 'Masonry', unit: 'roll',
    coverage: 20, coverageUnit: 'm', price: 95, wastePct: 5,
    bulk: [{ label: 'Bundle (10 rolls)', qty: 10, price: 900 }],
  }),
  mat({
    id: 'brickforce-150', name: 'Brickforce 150 mm × 20 m roll', category: 'Masonry', unit: 'roll',
    coverage: 20, coverageUnit: 'm', price: 135, wastePct: 5,
    bulk: [{ label: 'Bundle (10 rolls)', qty: 10, price: 1290 }],
  }),
  mat({
    id: 'wall-tie', name: 'Galvanised wall tie (cavity)', category: 'Masonry', unit: 'each', price: 2.5, wastePct: 5,
    bulk: [{ label: 'Box (200)', qty: 200, price: 420 }],
  }),
  mat({
    id: 'lintel-psc', name: 'Prestressed concrete lintel 110×75', category: 'Masonry', unit: 'm',
    standardLengths: range(0.9, 6.0, 0.15), price: 95, wastePct: 0,
    notes: 'One lintel per 110 mm skin. Stocked from 0.9 m to 6.0 m in 150 mm steps.',
  }),

  // ---- Cement & aggregates ------------------------------------------------
  mat({
    id: 'cement-42', name: 'Cement CEM II 42.5N, 50 kg', category: 'Cement & aggregates', unit: 'bag',
    coverage: 50, coverageUnit: 'kg', price: 105, wastePct: 3,
    bulk: [{ label: 'Pallet (40 bags)', qty: 40, price: 3960 }],
  }),
  mat({
    id: 'cement-32', name: 'Cement CEM II 32.5R, 50 kg (masonry)', category: 'Cement & aggregates', unit: 'bag',
    coverage: 50, coverageUnit: 'kg', price: 92, wastePct: 3,
    bulk: [{ label: 'Pallet (40 bags)', qty: 40, price: 3480 }],
  }),
  mat({
    id: 'sand-building', name: 'Building sand', category: 'Cement & aggregates', unit: 'm3', increment: 0.5,
    price: 480, wastePct: 10,
    bulk: [{ label: 'Truck (6 m³)', qty: 6, price: 2600 }, { label: 'Truck (10 m³)', qty: 10, price: 4000 }],
  }),
  mat({
    id: 'sand-plaster', name: 'Plaster sand', category: 'Cement & aggregates', unit: 'm3', increment: 0.5,
    price: 520, wastePct: 10, bulk: [{ label: 'Truck (6 m³)', qty: 6, price: 2850 }],
  }),
  mat({
    id: 'sand-river', name: 'River sand (concrete)', category: 'Cement & aggregates', unit: 'm3', increment: 0.5,
    price: 560, wastePct: 10, bulk: [{ label: 'Truck (6 m³)', qty: 6, price: 3000 }],
  }),
  mat({
    id: 'stone-19', name: 'Concrete stone 19 mm', category: 'Cement & aggregates', unit: 'm3', increment: 0.5,
    price: 650, wastePct: 10, bulk: [{ label: 'Truck (6 m³)', qty: 6, price: 3600 }],
  }),
  mat({
    id: 'fill-g5', name: 'G5 fill material (compacted in 150 mm layers)', category: 'Cement & aggregates', unit: 'm3',
    increment: 1, price: 280, wastePct: 20, bulk: [{ label: 'Truck (10 m³)', qty: 10, price: 2500 }],
    notes: 'Waste allowance includes bulking/compaction.',
  }),

  // ---- Concrete & steel ---------------------------------------------------
  mat({
    id: 'ready-mix-25', name: 'Ready-mix concrete 25 MPa', category: 'Concrete & steel', unit: 'm3', increment: 0.5,
    price: 2300, wastePct: 5,
  }),
  mat({
    id: 'mesh-ref193', name: 'Ref 193 welded mesh 2.4 × 6.0 m', category: 'Concrete & steel', unit: 'sheet',
    size: { length: 6000, width: 2400, height: 5.6 }, coverage: 12.6, coverageUnit: 'm2', price: 1050, wastePct: 0,
    notes: 'Coverage allows for 200 mm laps.',
  }),
  mat({
    id: 'rebar-y10', name: 'Rebar Y10 (high-yield) 6 m', category: 'Concrete & steel', unit: 'm', standardLengths: [6],
    price: 22, wastePct: 5,
  }),
  mat({
    id: 'rebar-y12', name: 'Rebar Y12 (high-yield) 6 m', category: 'Concrete & steel', unit: 'm', standardLengths: [6],
    price: 30, wastePct: 5,
  }),

  // ---- Waterproofing ------------------------------------------------------
  mat({
    id: 'dpc-115', name: 'DPC 375 micron, 115 mm × 40 m', category: 'Waterproofing', unit: 'roll',
    coverage: 40, coverageUnit: 'm', price: 120, wastePct: 10,
  }),
  mat({
    id: 'dpc-230', name: 'DPC 375 micron, 230 mm × 40 m', category: 'Waterproofing', unit: 'roll',
    coverage: 40, coverageUnit: 'm', price: 220, wastePct: 10,
  }),
  mat({
    id: 'dpm-250', name: 'DPM 250 micron, 4 × 30 m', category: 'Waterproofing', unit: 'roll',
    coverage: 120, coverageUnit: 'm2', price: 1150, wastePct: 10, notes: 'Waste covers 300 mm laps.',
  }),
  mat({
    id: 'torch-on', name: 'Torch-on waterproofing 4 mm, 1 × 10 m', category: 'Waterproofing', unit: 'roll',
    coverage: 9, coverageUnit: 'm2', price: 950, wastePct: 5,
  }),
  mat({
    id: 'termite', name: 'Soil poisoning (termite treatment)', category: 'Other', unit: 'm2', price: 14, wastePct: 0,
  }),

  // ---- Timber -------------------------------------------------------------
  timber('pine-38x38', 38, 38, 14, 'battens, brandering'),
  timber('pine-38x50', 38, 50, 17, 'battens'),
  timber('pine-38x76', 38, 76, 24, 'studs'),
  timber('pine-38x114', 38, 114, 34, 'purlins, rafters'),
  timber('pine-38x152', 38, 152, 46, 'rafters, joists'),
  timber('pine-38x228', 38, 228, 72, 'beams'),
  mat({
    id: 'truss-timber', name: 'Prefabricated timber roof truss (per m of span)', category: 'Timber', unit: 'm',
    price: 240, wastePct: 0, notes: 'Engineered by the truss supplier (SANS 10243). Priced per metre of truss span.',
  }),
  mat({
    id: 'fascia-fc', name: 'Fibre-cement fascia 225 mm × 3.6 m', category: 'Timber', unit: 'm', standardLengths: [3.6],
    price: 85, wastePct: 5,
  }),
  mat({
    id: 'barge-fc', name: 'Fibre-cement barge board 225 mm × 3.6 m', category: 'Timber', unit: 'm',
    standardLengths: [3.6], price: 85, wastePct: 5,
  }),
  each('truss-strap', 'Galvanised truss anchor strap', 'Timber', 12),

  // ---- Roofing ------------------------------------------------------------
  mat({
    id: 'tile-concrete', name: 'Concrete roof tile (double-Roman profile)', category: 'Roofing', unit: 'each',
    coverage: 0.095, coverageUnit: 'm2', price: 11.5, wastePct: 5, color: '#6b3a2e',
    bulk: [{ label: 'Pallet (240)', qty: 240, price: 2600 }],
    notes: 'About 10.5 tiles per m² at standard batten gauge. Check the manufacturer for your profile.',
  }),
  mat({
    id: 'tile-clay', name: 'Clay roof tile', category: 'Roofing', unit: 'each', coverage: 0.08, coverageUnit: 'm2',
    price: 16, wastePct: 5, color: '#a5482c',
  }),
  mat({
    id: 'tile-ridge', name: 'Concrete ridge / hip tile', category: 'Roofing', unit: 'each', coverage: 0.42,
    coverageUnit: 'm', price: 38, wastePct: 5,
  }),
  mat({
    id: 'ibr-05', name: 'IBR sheeting 0.5 mm Z275 (686 mm cover)', category: 'Roofing', unit: 'm', coverage: 0.686,
    coverageUnit: 'm2', price: 135, wastePct: 5, color: '#7c8591',
    notes: 'Priced per metre of sheet. Sheets are cut to length (eaves to ridge) by the supplier.',
  }),
  mat({
    id: 'corr-05', name: 'Corrugated sheeting 0.5 mm (762 mm cover)', category: 'Roofing', unit: 'm', coverage: 0.762,
    coverageUnit: 'm2', price: 125, wastePct: 5, color: '#8a939e',
  }),
  mat({
    id: 'ridge-cap', name: 'Ridge capping 0.5 mm, 1.8 m', category: 'Roofing', unit: 'each', coverage: 1.7,
    coverageUnit: 'm', price: 140, wastePct: 5,
  }),
  mat({
    id: 'underlay', name: 'Roof underlay (reflective foil) 1.5 × 40 m', category: 'Roofing', unit: 'roll', coverage: 54,
    coverageUnit: 'm2', price: 1350, wastePct: 5,
  }),
  mat({
    id: 'gutter-pvc', name: 'PVC gutter 125 mm', category: 'Roofing', unit: 'm', standardLengths: [4, 6], price: 95,
    wastePct: 5,
  }),
  mat({
    id: 'downpipe-pvc', name: 'PVC downpipe 75 mm', category: 'Roofing', unit: 'm', standardLengths: [3, 6], price: 80,
    wastePct: 5,
  }),

  // ---- Ceilings & insulation ---------------------------------------------
  mat({
    id: 'gypsum-64', name: 'Gypsum ceiling board 6.4 mm, 1200×2700', category: 'Ceilings & insulation', unit: 'sheet',
    size: { length: 2700, width: 1200, height: 6.4 }, coverage: 3.24, coverageUnit: 'm2', price: 175, wastePct: 10,
    conductivity: 0.25,
  }),
  mat({
    id: 'gypsum-9', name: 'Gypsum board 9 mm, 1200×2700', category: 'Ceilings & insulation', unit: 'sheet',
    size: { length: 2700, width: 1200, height: 9 }, coverage: 3.24, coverageUnit: 'm2', price: 220, wastePct: 10,
    conductivity: 0.25,
  }),
  mat({
    id: 'cornice-75', name: 'Gypsum cornice 75 mm × 3 m', category: 'Ceilings & insulation', unit: 'm',
    standardLengths: [3], price: 26, wastePct: 5,
  }),
  mat({
    id: 'insulation-135', name: 'Glasswool insulation 135 mm (R 3.5), 10.2 m² roll', category: 'Ceilings & insulation',
    unit: 'roll', coverage: 10.2, coverageUnit: 'm2', price: 620, wastePct: 5, rValue: 3.5,
  }),
  mat({
    id: 'insulation-100', name: 'Glasswool insulation 100 mm (R 2.5), 13.2 m² roll', category: 'Ceilings & insulation',
    unit: 'roll', coverage: 13.2, coverageUnit: 'm2', price: 560, wastePct: 5, rValue: 2.5,
  }),

  // ---- Finishes -----------------------------------------------------------
  mat({
    id: 'paint-ext', name: 'Exterior acrylic paint (per litre)', category: 'Finishes', unit: 'l', coverage: 8,
    coverageUnit: 'm2', increment: 5, price: 76, wastePct: 5, color: '#e8e1d3',
    bulk: [{ label: '20 L tin', qty: 20, price: 1250 }],
    notes: 'Sold in 5 L and 20 L tins. Coverage per coat.',
  }),
  mat({
    id: 'paint-int', name: 'Interior PVA paint (per litre)', category: 'Finishes', unit: 'l', coverage: 9,
    coverageUnit: 'm2', increment: 5, price: 58, wastePct: 5, color: '#f3f1ec',
    bulk: [{ label: '20 L tin', qty: 20, price: 980 }],
  }),
  mat({
    id: 'tile-floor-600', name: 'Porcelain floor tile 600×600 (box 1.44 m²)', category: 'Finishes', unit: 'box',
    size: { length: 600, width: 600, height: 9 }, coverage: 1.44, coverageUnit: 'm2', price: 285, wastePct: 10,
    color: '#d6d0c4',
  }),
  mat({
    id: 'tile-wall-ceramic', name: 'Ceramic wall tile 250×400 (box 1.5 m²)', category: 'Finishes', unit: 'box',
    size: { length: 400, width: 250, height: 8 }, coverage: 1.5, coverageUnit: 'm2', price: 220, wastePct: 10,
  }),
  mat({
    id: 'tile-adhesive', name: 'Tile adhesive 20 kg', category: 'Finishes', unit: 'bag', coverage: 4,
    coverageUnit: 'm2', price: 150, wastePct: 5,
  }),
  mat({
    id: 'grout', name: 'Tile grout 5 kg', category: 'Finishes', unit: 'bag', coverage: 10, coverageUnit: 'm2',
    price: 95, wastePct: 5,
  }),
  mat({
    id: 'skirting-pvc', name: 'PVC skirting 70 mm × 2.4 m', category: 'Finishes', unit: 'm', standardLengths: [2.4],
    price: 38, wastePct: 5,
  }),
  mat({
    id: 'laminate', name: 'Laminate flooring 8 mm (box 2.2 m²)', category: 'Finishes', unit: 'box', coverage: 2.2,
    coverageUnit: 'm2', price: 420, wastePct: 8, color: '#b08a5a',
  }),

  // ---- Doors & windows ----------------------------------------------------
  each('door-int', 'Internal door set (hollow-core 813×2032, steel frame, lockset)', 'Doors & windows', 1450),
  each('door-ext', 'External door set (solid meranti 813×2032, frame, lockset)', 'Doors & windows', 3800),
  each('door-double', 'Double door set 1626×2032 with frame', 'Doors & windows', 6900),
  each('door-sliding', 'Aluminium sliding door 1800×2100, glazed', 'Doors & windows', 9500),
  each('door-garage', 'Sectional garage door 2450×2100', 'Doors & windows', 12500),
  mat({
    id: 'window-steel', name: 'Steel window incl. glazing (per m²)', category: 'Doors & windows', unit: 'm2',
    price: 1450, wastePct: 0, notes: 'Priced per m² of window opening.',
  }),
  mat({
    id: 'window-alu', name: 'Aluminium window incl. glazing (per m²)', category: 'Doors & windows', unit: 'm2',
    price: 2400, wastePct: 0,
  }),

  // ---- Plumbing -----------------------------------------------------------
  each('wc-suite', 'Close-coupled WC suite', 'Plumbing', 2200),
  each('basin', 'Wash-hand basin with pedestal and mixer', 'Plumbing', 1600),
  each('bath', 'Acrylic bath 1700 mm with mixer', 'Plumbing', 3900),
  each('shower', 'Shower tray, mixer and rose', 'Plumbing', 3200),
  each('sink', 'Stainless-steel kitchen sink with mixer', 'Plumbing', 1900),
  each('urinal', 'Urinal with flush valve', 'Plumbing', 2500),
  each('geyser-150', 'Electric geyser 150 L (drip tray, valves)', 'Plumbing', 5900),
  each('heat-pump-150', 'Heat-pump water heater 150 L (complete)', 'Plumbing', 18500),
  each('solar-150', 'Solar water heater 150 L (complete)', 'Plumbing', 16000),
  each('gully', 'Gully trap with grid', 'Plumbing', 380),
  each('rodding-eye', 'Rodding eye 110 mm', 'Plumbing', 190),
  each('inspection-eye', 'Inspection eye 110 mm', 'Plumbing', 220),
  each('vent-valve', 'Vent valve 110 mm', 'Plumbing', 320),
  each('stopcock', 'Stopcock 22 mm', 'Plumbing', 260),
  each('tap', 'Tap (garden / washing machine)', 'Plumbing', 160),
  mat({
    id: 'pipe-pvc-110', name: 'uPVC soil pipe 110 mm × 6 m', category: 'Plumbing', unit: 'm', standardLengths: [6],
    price: 85, wastePct: 5,
  }),
  mat({
    id: 'pipe-pvc-50', name: 'uPVC waste pipe 50 mm × 6 m', category: 'Plumbing', unit: 'm', standardLengths: [6],
    price: 40, wastePct: 5,
  }),
  mat({
    id: 'pipe-water-22', name: 'Multilayer water pipe 22 mm', category: 'Plumbing', unit: 'm', price: 55, wastePct: 10,
  }),

  // ---- Electrical ---------------------------------------------------------
  each('el-socket', 'Single socket outlet (SANS 164) with box', 'Electrical', 110),
  each('el-socket-double', 'Double socket outlet with box', 'Electrical', 165),
  each('el-light', 'Light point (LED fitting)', 'Electrical', 140),
  each('el-switch', 'Light switch 1-lever', 'Electrical', 75),
  each('el-db', 'Distribution board 12-way, main switch, 30 mA earth leakage', 'Electrical', 2800),
  each('el-isolator', 'Isolator 20 A', 'Electrical', 260),
  each('el-stove', 'Stove connection unit', 'Electrical', 350),
  each('el-data', 'Data point Cat6', 'Electrical', 220),
  each('el-smoke', 'Smoke detector', 'Electrical', 250),
  each('el-extractor', 'Extractor fan', 'Electrical', 650),
  each('fire-extinguisher', 'Fire extinguisher 9 kg DCP', 'Other', 850),
  each('fire-hose-reel', 'Fire hose reel 30 m', 'Other', 3800),
];

export const DEFAULT_MIXES: Mix[] = [
  {
    id: 'mix-c15', name: 'Concrete 15 MPa (footings)', kind: 'concrete', strengthMpa: 15, builtIn: true,
    constituents: [
      { materialId: 'cement-42', perM3: 5 },
      { materialId: 'sand-river', perM3: 0.75 },
      { materialId: 'stone-19', perM3: 0.75 },
    ],
    notes: 'Site-batched, 19 mm stone. Verify with your supplier or engineer.',
  },
  {
    id: 'mix-c20', name: 'Concrete 20 MPa', kind: 'concrete', strengthMpa: 20, builtIn: true,
    constituents: [
      { materialId: 'cement-42', perM3: 6 },
      { materialId: 'sand-river', perM3: 0.72 },
      { materialId: 'stone-19', perM3: 0.72 },
    ],
    notes: 'Interpolated between 15 and 25 MPa batches.',
  },
  {
    id: 'mix-c25', name: 'Concrete 25 MPa (surface beds, slabs)', kind: 'concrete', strengthMpa: 25, builtIn: true,
    constituents: [
      { materialId: 'cement-42', perM3: 7 },
      { materialId: 'sand-river', perM3: 0.7 },
      { materialId: 'stone-19', perM3: 0.7 },
    ],
    notes: 'Typical South African site batch per m³: 7 bags cement, 0.7 m³ sand, 0.7 m³ stone.',
  },
  {
    id: 'mix-c30', name: 'Concrete 30 MPa (suspended slabs)', kind: 'concrete', strengthMpa: 30, builtIn: true,
    constituents: [
      { materialId: 'cement-42', perM3: 10 },
      { materialId: 'sand-river', perM3: 0.65 },
      { materialId: 'stone-19', perM3: 0.65 },
    ],
    notes: 'High-strength batch. Structural concrete should follow the engineer\'s specification.',
  },
  {
    id: 'mix-readymix-25', name: 'Ready-mix 25 MPa (delivered)', kind: 'concrete', strengthMpa: 25, builtIn: true,
    constituents: [{ materialId: 'ready-mix-25', perM3: 1 }],
    notes: 'Use instead of site batching for larger pours.',
  },
  {
    id: 'mix-mortar-2', name: 'Mortar class II (1:6)', kind: 'mortar', builtIn: true,
    constituents: [
      { materialId: 'cement-32', perM3: 5.5 },
      { materialId: 'sand-building', perM3: 1.15 },
    ],
    notes: 'General masonry mortar. About 3 bags cement and 0.6 m³ sand per 1 000 bricks with allowances.',
  },
  {
    id: 'mix-mortar-1', name: 'Mortar class I (1:4, structural)', kind: 'mortar', builtIn: true,
    constituents: [
      { materialId: 'cement-42', perM3: 7.5 },
      { materialId: 'sand-building', perM3: 1.1 },
    ],
    notes: 'For foundations, retaining and highly loaded masonry.',
  },
  {
    id: 'mix-plaster', name: 'Plaster (1:5)', kind: 'plaster', builtIn: true,
    constituents: [
      { materialId: 'cement-32', perM3: 6.4 },
      { materialId: 'sand-plaster', perM3: 1.11 },
    ],
    notes: 'Wet volume basis with 1.33 dry-volume factor.',
  },
  {
    id: 'mix-screed', name: 'Screed (1:4)', kind: 'screed', builtIn: true,
    constituents: [
      { materialId: 'cement-42', perM3: 7.7 },
      { materialId: 'sand-river', perM3: 1.06 },
    ],
    notes: 'Sand-cement floor screed.',
  },
];

let cid = 0;
const c = () => `c${++cid}`;

export const DEFAULT_ASSEMBLIES: Assembly[] = [
  // ---- Walls ---------------------------------------------------------------
  {
    id: 'wa-230-plastered', name: '230 mm clay brick, plastered & painted both sides', kind: 'wall', thickness: 230,
    color: '#e9e2d4', masonry: true, hasDpc: true, builtIn: true,
    description: 'Two skins of clay stock brick in class II mortar, brickforce every 4th course, DPC, 15 mm plaster and two coats of paint each side.',
    components: [
      { id: c(), kind: 'masonry', label: 'Brickwork (2 skins)', materialId: 'brick-clay-stock', skins: 2, joint: 10, collarJoint: 10, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 50 },
      { id: c(), kind: 'linear', label: 'Brickforce', materialId: 'brickforce-150', basis: 'length', multiplier: 1, rowSpacing: 340 },
      { id: c(), kind: 'linear', label: 'DPC', materialId: 'dpc-230', basis: 'length', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'lintel', label: 'Lintels', materialId: 'lintel-psc', bearing: 190, perSkin: true, skins: 2 },
      { id: c(), kind: 'layer', label: 'Plaster 15 mm (both sides)', mixId: 'mix-plaster', thickness: 15, sides: 2, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Exterior paint (2 coats)', materialId: 'paint-ext', basis: 'netArea', sides: 1, coats: 2 },
      { id: c(), kind: 'cover', label: 'Interior paint (2 coats)', materialId: 'paint-int', basis: 'netArea', sides: 1, coats: 2 },
    ],
  },
  {
    id: 'wa-230-face', name: '230 mm face brick outside, plastered inside', kind: 'wall', thickness: 230,
    color: '#9c4a2a', masonry: true, hasDpc: true, builtIn: true,
    description: 'Outer skin of face brick, inner skin of stock brick, collar joint filled, plastered and painted inside.',
    components: [
      { id: c(), kind: 'masonry', label: 'Face brick skin', materialId: 'brick-clay-face', skins: 1, joint: 10, collarJoint: 0, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 50 },
      { id: c(), kind: 'masonry', label: 'Stock brick skin', materialId: 'brick-clay-stock', skins: 1, joint: 10, collarJoint: 0, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 50 },
      { id: c(), kind: 'layer', label: 'Collar joint 10 mm', mixId: 'mix-mortar-2', thickness: 10, sides: 1, basis: 'area' },
      { id: c(), kind: 'linear', label: 'Brickforce', materialId: 'brickforce-150', basis: 'length', multiplier: 1, rowSpacing: 340 },
      { id: c(), kind: 'linear', label: 'DPC', materialId: 'dpc-230', basis: 'length', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'lintel', label: 'Lintels', materialId: 'lintel-psc', bearing: 190, perSkin: true, skins: 2 },
      { id: c(), kind: 'layer', label: 'Plaster 15 mm (inside)', mixId: 'mix-plaster', thickness: 15, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Interior paint (2 coats)', materialId: 'paint-int', basis: 'netArea', sides: 1, coats: 2 },
    ],
  },
  {
    id: 'wa-280-cavity', name: '280 mm cavity wall (face brick / plastered inner skin)', kind: 'wall', thickness: 280,
    color: '#9c4a2a', masonry: true, hasDpc: true, builtIn: true,
    description: 'Two skins with a 50 mm cavity and galvanised wall ties, DPC under each skin.',
    components: [
      { id: c(), kind: 'masonry', label: 'Face brick outer skin', materialId: 'brick-clay-face', skins: 1, joint: 10, collarJoint: 0, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 50 },
      { id: c(), kind: 'masonry', label: 'Stock brick inner skin', materialId: 'brick-clay-stock', skins: 1, joint: 10, collarJoint: 0, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 50 },
      { id: c(), kind: 'count', label: 'Wall ties (2.5 per m²)', materialId: 'wall-tie', per: 'm2', qty: 2.5 },
      { id: c(), kind: 'linear', label: 'Brickforce (each skin)', materialId: 'brickforce-75', basis: 'length', multiplier: 2, rowSpacing: 340 },
      { id: c(), kind: 'linear', label: 'DPC (each skin)', materialId: 'dpc-115', basis: 'length', multiplier: 2, rowSpacing: 0 },
      { id: c(), kind: 'lintel', label: 'Lintels', materialId: 'lintel-psc', bearing: 190, perSkin: true, skins: 2 },
      { id: c(), kind: 'layer', label: 'Plaster 15 mm (inside)', mixId: 'mix-plaster', thickness: 15, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Interior paint (2 coats)', materialId: 'paint-int', basis: 'netArea', sides: 1, coats: 2 },
    ],
  },
  {
    id: 'wa-140-block', name: '140 mm hollow concrete block, plastered & painted', kind: 'wall', thickness: 140,
    color: '#e5e7eb', masonry: true, hasDpc: true, builtIn: true,
    description: 'M140 hollow blocks in class II mortar, brickforce, DPC, plastered and painted both sides.',
    components: [
      { id: c(), kind: 'masonry', label: 'Blockwork', materialId: 'block-m140', skins: 1, joint: 10, collarJoint: 0, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 30 },
      { id: c(), kind: 'linear', label: 'Brickforce', materialId: 'brickforce-75', basis: 'length', multiplier: 1, rowSpacing: 400 },
      { id: c(), kind: 'linear', label: 'DPC', materialId: 'dpc-230', basis: 'length', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'lintel', label: 'Lintels', materialId: 'lintel-psc', bearing: 190, perSkin: false, skins: 1 },
      { id: c(), kind: 'layer', label: 'Plaster 15 mm (both sides)', mixId: 'mix-plaster', thickness: 15, sides: 2, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Exterior paint (2 coats)', materialId: 'paint-ext', basis: 'netArea', sides: 1, coats: 2 },
      { id: c(), kind: 'cover', label: 'Interior paint (2 coats)', materialId: 'paint-int', basis: 'netArea', sides: 1, coats: 2 },
    ],
  },
  {
    id: 'wa-110-internal', name: '110 mm brick internal wall, plastered & painted', kind: 'wall', thickness: 110,
    color: '#f1ede4', masonry: true, hasDpc: true, builtIn: true,
    description: 'Single skin of stock brick, brickforce, DPC, plastered and painted both sides.',
    components: [
      { id: c(), kind: 'masonry', label: 'Brickwork (1 skin)', materialId: 'brick-clay-stock', skins: 1, joint: 10, collarJoint: 0, mortarMixId: 'mix-mortar-2', mortarAllowancePct: 50 },
      { id: c(), kind: 'linear', label: 'Brickforce', materialId: 'brickforce-75', basis: 'length', multiplier: 1, rowSpacing: 340 },
      { id: c(), kind: 'linear', label: 'DPC', materialId: 'dpc-115', basis: 'length', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'lintel', label: 'Lintels', materialId: 'lintel-psc', bearing: 190, perSkin: true, skins: 1 },
      { id: c(), kind: 'layer', label: 'Plaster 15 mm (both sides)', mixId: 'mix-plaster', thickness: 15, sides: 2, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Interior paint (2 coats, both sides)', materialId: 'paint-int', basis: 'netArea', sides: 2, coats: 2 },
    ],
  },
  {
    id: 'wa-drywall', name: 'Drywall partition 102 mm (gypsum on timber studs)', kind: 'wall', thickness: 102,
    color: '#f5f5f4', masonry: false, hasDpc: false, builtIn: true,
    description: 'Non-load-bearing partition: 38×76 studs at 600 mm centres, 9 mm gypsum board both sides, painted.',
    components: [
      { id: c(), kind: 'members', label: 'Studs @ 600', materialId: 'pine-38x76', spacing: 600, spacedAlong: 'length', memberLength: 'span', perSlope: false },
      { id: c(), kind: 'linear', label: 'Head and sole plates', materialId: 'pine-38x76', basis: 'length', multiplier: 2, rowSpacing: 0 },
      { id: c(), kind: 'cover', label: 'Gypsum board (both sides)', materialId: 'gypsum-9', basis: 'netArea', sides: 2, coats: 1 },
      { id: c(), kind: 'cover', label: 'Interior paint (2 coats, both sides)', materialId: 'paint-int', basis: 'netArea', sides: 2, coats: 2 },
    ],
  },

  // ---- Floors --------------------------------------------------------------
  {
    id: 'fa-bed-tiled', name: '100 mm surface bed, screed and porcelain tiles', kind: 'floor', thickness: 100,
    color: '#d6d0c4', hasDpm: true, builtIn: true,
    description: '150 mm compacted G5 fill, soil poisoning, 250 µm DPM, Ref 193 mesh, 100 mm 25 MPa concrete, 30 mm screed, 600×600 porcelain tiles, PVC skirting.',
    components: [
      { id: c(), kind: 'layer', label: 'Compacted fill 150 mm', materialId: 'fill-g5', thickness: 150, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Soil poisoning', materialId: 'termite', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'DPM 250 µm', materialId: 'dpm-250', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'Mesh Ref 193', materialId: 'mesh-ref193', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'layer', label: 'Concrete 25 MPa, 100 mm', mixId: 'mix-c25', thickness: 100, sides: 1, basis: 'area' },
      { id: c(), kind: 'layer', label: 'Screed 30 mm', mixId: 'mix-screed', thickness: 30, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Floor tiles', materialId: 'tile-floor-600', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'Tile adhesive', materialId: 'tile-adhesive', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'Grout', materialId: 'grout', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'linear', label: 'Skirting', materialId: 'skirting-pvc', basis: 'perimeter', multiplier: 1, rowSpacing: 0 },
    ],
  },
  {
    id: 'fa-bed-screed', name: '100 mm surface bed with 30 mm screed (to receive finish)', kind: 'floor', thickness: 100,
    color: '#cfcac0', hasDpm: true, builtIn: true,
    description: 'Fill, soil poisoning, DPM, mesh, 100 mm 25 MPa concrete and 30 mm screed.',
    components: [
      { id: c(), kind: 'layer', label: 'Compacted fill 150 mm', materialId: 'fill-g5', thickness: 150, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Soil poisoning', materialId: 'termite', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'DPM 250 µm', materialId: 'dpm-250', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'Mesh Ref 193', materialId: 'mesh-ref193', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'layer', label: 'Concrete 25 MPa, 100 mm', mixId: 'mix-c25', thickness: 100, sides: 1, basis: 'area' },
      { id: c(), kind: 'layer', label: 'Screed 30 mm', mixId: 'mix-screed', thickness: 30, sides: 1, basis: 'area' },
    ],
  },
  {
    id: 'fa-bed-floated', name: '125 mm power-floated surface bed (garages, halls)', kind: 'floor', thickness: 125,
    color: '#b9b5ad', hasDpm: true, builtIn: true,
    description: 'Fill, DPM, mesh and 125 mm 25 MPa concrete power-floated to a smooth finish.',
    components: [
      { id: c(), kind: 'layer', label: 'Compacted fill 150 mm', materialId: 'fill-g5', thickness: 150, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'DPM 250 µm', materialId: 'dpm-250', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'Mesh Ref 193', materialId: 'mesh-ref193', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'layer', label: 'Concrete 25 MPa, 125 mm', mixId: 'mix-c25', thickness: 125, sides: 1, basis: 'area' },
    ],
  },
  {
    id: 'fa-suspended', name: '170 mm suspended RC slab (engineer designed)', kind: 'floor', thickness: 170,
    color: '#c7c2b8', hasDpm: false, builtIn: true,
    description: 'Reinforced concrete slab to the engineer\'s design, 30 mm screed and laminate flooring. Rebar is an estimate (about 100 kg/m³).',
    components: [
      { id: c(), kind: 'layer', label: 'Concrete 30 MPa, 170 mm', mixId: 'mix-c30', thickness: 170, sides: 1, basis: 'area' },
      { id: c(), kind: 'count', label: 'Rebar Y12 estimate (19 m/m²)', materialId: 'rebar-y12', per: 'm2', qty: 19 },
      { id: c(), kind: 'layer', label: 'Screed 30 mm', mixId: 'mix-screed', thickness: 30, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Laminate flooring', materialId: 'laminate', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'linear', label: 'Skirting', materialId: 'skirting-pvc', basis: 'perimeter', multiplier: 1, rowSpacing: 0 },
    ],
  },

  // ---- Roofs ---------------------------------------------------------------
  {
    id: 'ra-concrete-tile', name: 'Concrete tiles on battens, trusses @ 760 mm', kind: 'roof', thickness: 0,
    color: '#5b3a32', roofCovering: 'concrete-tile', builtIn: true,
    description: 'Prefabricated timber trusses at 760 mm centres, reflective underlay, 38×38 battens at 345 mm gauge, concrete tiles, ridge and hip tiles, fibre-cement fascia and barge boards, PVC gutters.',
    components: [
      { id: c(), kind: 'members', label: 'Roof trusses @ 760', materialId: 'truss-timber', spacing: 760, spacedAlong: 'length', memberLength: 'span', perSlope: false },
      { id: c(), kind: 'count', label: 'Truss anchor straps (2 per truss)', materialId: 'truss-strap', per: 'truss', qty: 2 },
      { id: c(), kind: 'cover', label: 'Underlay', materialId: 'underlay', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'members', label: 'Battens 38×38 @ 345 gauge', materialId: 'pine-38x38', spacing: 345, spacedAlong: 'rafter', memberLength: 'length', perSlope: true },
      { id: c(), kind: 'cover', label: 'Concrete roof tiles', materialId: 'tile-concrete', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'linear', label: 'Ridge tiles', materialId: 'tile-ridge', basis: 'ridge', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Hip tiles', materialId: 'tile-ridge', basis: 'hips', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Fascia', materialId: 'fascia-fc', basis: 'eaves', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Barge boards', materialId: 'barge-fc', basis: 'barge', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Gutters', materialId: 'gutter-pvc', basis: 'eaves', multiplier: 1, rowSpacing: 0 },
    ],
  },
  {
    id: 'ra-ibr', name: 'IBR sheeting on purlins, trusses @ 1200 mm', kind: 'roof', thickness: 0,
    color: '#7c8591', roofCovering: 'metal-sheet', builtIn: true,
    description: 'Prefabricated trusses at 1 200 mm centres, 38×114 purlins at 1 000 mm, IBR 0.5 mm sheeting, ridge capping, fascia, barge boards and gutters.',
    components: [
      { id: c(), kind: 'members', label: 'Roof trusses @ 1200', materialId: 'truss-timber', spacing: 1200, spacedAlong: 'length', memberLength: 'span', perSlope: false },
      { id: c(), kind: 'count', label: 'Truss anchor straps (2 per truss)', materialId: 'truss-strap', per: 'truss', qty: 2 },
      { id: c(), kind: 'members', label: 'Purlins 38×114 @ 1000', materialId: 'pine-38x114', spacing: 1000, spacedAlong: 'rafter', memberLength: 'length', perSlope: true },
      { id: c(), kind: 'cover', label: 'IBR sheeting', materialId: 'ibr-05', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'linear', label: 'Ridge capping', materialId: 'ridge-cap', basis: 'ridge', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Hip capping', materialId: 'ridge-cap', basis: 'hips', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Fascia', materialId: 'fascia-fc', basis: 'eaves', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Barge boards', materialId: 'barge-fc', basis: 'barge', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Gutters', materialId: 'gutter-pvc', basis: 'eaves', multiplier: 1, rowSpacing: 0 },
    ],
  },
  {
    id: 'ra-corrugated', name: 'Corrugated sheeting on purlins, trusses @ 1200 mm', kind: 'roof', thickness: 0,
    color: '#8a939e', roofCovering: 'metal-sheet', builtIn: true,
    description: 'Trusses at 1 200 mm, 38×114 purlins at 1 000 mm and 0.5 mm corrugated sheeting.',
    components: [
      { id: c(), kind: 'members', label: 'Roof trusses @ 1200', materialId: 'truss-timber', spacing: 1200, spacedAlong: 'length', memberLength: 'span', perSlope: false },
      { id: c(), kind: 'count', label: 'Truss anchor straps (2 per truss)', materialId: 'truss-strap', per: 'truss', qty: 2 },
      { id: c(), kind: 'members', label: 'Purlins 38×114 @ 1000', materialId: 'pine-38x114', spacing: 1000, spacedAlong: 'rafter', memberLength: 'length', perSlope: true },
      { id: c(), kind: 'cover', label: 'Corrugated sheeting', materialId: 'corr-05', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'linear', label: 'Ridge capping', materialId: 'ridge-cap', basis: 'ridge', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Fascia', materialId: 'fascia-fc', basis: 'eaves', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'linear', label: 'Gutters', materialId: 'gutter-pvc', basis: 'eaves', multiplier: 1, rowSpacing: 0 },
    ],
  },
  {
    id: 'ra-flat-slab', name: 'Flat concrete roof slab with torch-on (engineer designed)', kind: 'roof', thickness: 170,
    color: '#9ca3af', roofCovering: 'membrane', builtIn: true,
    description: '170 mm RC slab, 40 mm screed to falls and 4 mm torch-on waterproofing.',
    components: [
      { id: c(), kind: 'layer', label: 'Concrete 30 MPa, 170 mm', mixId: 'mix-c30', thickness: 170, sides: 1, basis: 'area' },
      { id: c(), kind: 'count', label: 'Rebar Y12 estimate (19 m/m²)', materialId: 'rebar-y12', per: 'm2', qty: 19 },
      { id: c(), kind: 'layer', label: 'Screed to falls 40 mm', mixId: 'mix-screed', thickness: 40, sides: 1, basis: 'area' },
      { id: c(), kind: 'cover', label: 'Torch-on waterproofing', materialId: 'torch-on', basis: 'netArea', sides: 1, coats: 1 },
    ],
  },

  // ---- Ceilings ------------------------------------------------------------
  {
    id: 'ca-gypsum-insulated', name: 'Gypsum ceiling with 135 mm insulation', kind: 'ceiling', thickness: 6.4,
    color: '#ffffff', builtIn: true,
    description: '6.4 mm gypsum board on 38×38 brandering at 400 mm, 75 mm cornice, 135 mm glasswool (R 3.5), painted.',
    components: [
      { id: c(), kind: 'members', label: 'Brandering 38×38 @ 400', materialId: 'pine-38x38', spacing: 400, spacedAlong: 'length', memberLength: 'span', perSlope: false },
      { id: c(), kind: 'cover', label: 'Gypsum board 6.4 mm', materialId: 'gypsum-64', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'linear', label: 'Cornice', materialId: 'cornice-75', basis: 'perimeter', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'cover', label: 'Insulation 135 mm', materialId: 'insulation-135', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'cover', label: 'Ceiling paint (2 coats)', materialId: 'paint-int', basis: 'netArea', sides: 1, coats: 2 },
    ],
  },
  {
    id: 'ca-gypsum-plain', name: 'Gypsum ceiling (no insulation)', kind: 'ceiling', thickness: 6.4, color: '#ffffff',
    builtIn: true, description: '6.4 mm gypsum board on brandering with cornice, painted. Add insulation to meet SANS 10400-XA.',
    components: [
      { id: c(), kind: 'members', label: 'Brandering 38×38 @ 400', materialId: 'pine-38x38', spacing: 400, spacedAlong: 'length', memberLength: 'span', perSlope: false },
      { id: c(), kind: 'cover', label: 'Gypsum board 6.4 mm', materialId: 'gypsum-64', basis: 'netArea', sides: 1, coats: 1 },
      { id: c(), kind: 'linear', label: 'Cornice', materialId: 'cornice-75', basis: 'perimeter', multiplier: 1, rowSpacing: 0 },
      { id: c(), kind: 'cover', label: 'Ceiling paint (2 coats)', materialId: 'paint-int', basis: 'netArea', sides: 1, coats: 2 },
    ],
  },

  // ---- Foundations ---------------------------------------------------------
  {
    id: 'fd-strip-600', name: 'Strip footing 600 × 200 with 230 mm foundation walls', kind: 'foundation', thickness: 200,
    color: '#9ca3af', builtIn: true,
    description: '600 mm wide × 200 mm 15 MPa strip footing; two skins of stock brick in class I mortar up to floor level.',
    components: [
      { id: c(), kind: 'layer', label: 'Footing concrete 15 MPa', mixId: 'mix-c15', thickness: 200, width: 600, sides: 1, basis: 'strip' },
      { id: c(), kind: 'masonry', label: 'Foundation brickwork (2 skins)', materialId: 'brick-clay-stock', skins: 2, joint: 10, collarJoint: 10, mortarMixId: 'mix-mortar-1', mortarAllowancePct: 50, foundationHeight: 600 },
    ],
  },
  {
    id: 'fd-strip-700', name: 'Strip footing 700 × 250 (double storey) with 230 mm foundation walls', kind: 'foundation',
    thickness: 250, color: '#9ca3af', builtIn: true,
    description: '700 mm wide × 250 mm 15 MPa strip footing for double-storey load-bearing walls.',
    components: [
      { id: c(), kind: 'layer', label: 'Footing concrete 15 MPa', mixId: 'mix-c15', thickness: 250, width: 700, sides: 1, basis: 'strip' },
      { id: c(), kind: 'masonry', label: 'Foundation brickwork (2 skins)', materialId: 'brick-clay-stock', skins: 2, joint: 10, collarJoint: 10, mortarMixId: 'mix-mortar-1', mortarAllowancePct: 50, foundationHeight: 600 },
    ],
  },
  {
    id: 'fd-strip-400', name: 'Strip footing 400 × 200 with 110 mm foundation wall (internal)', kind: 'foundation',
    thickness: 200, color: '#9ca3af', builtIn: true,
    description: 'For lightly loaded internal walls. Confirm with the engineer on poor soils.',
    components: [
      { id: c(), kind: 'layer', label: 'Footing concrete 15 MPa', mixId: 'mix-c15', thickness: 200, width: 400, sides: 1, basis: 'strip' },
      { id: c(), kind: 'masonry', label: 'Foundation brickwork (1 skin)', materialId: 'brick-clay-stock', skins: 1, joint: 10, collarJoint: 0, mortarMixId: 'mix-mortar-1', mortarAllowancePct: 50, foundationHeight: 600 },
    ],
  },
];

export const UNIT_NAMES: Record<PurchaseUnit, string> = {
  each: 'each', bag: 'bag', m: 'm', m2: 'm²', m3: 'm³', kg: 'kg', l: 'litre', roll: 'roll', sheet: 'sheet',
  box: 'box', tin: 'tin', length: 'length', set: 'set', pallet: 'pallet', load: 'load',
};

export function toRecord<T extends { id: string }>(list: T[]): Record<string, T> {
  const out: Record<string, T> = {};
  for (const item of list) out[item.id] = structuredClone(item);
  return out;
}
