// ErfZero project data model.
// All lengths are stored in millimetres, angles in degrees, money in the material's own currency.
// The model uses plan coordinates with x to the right and y downwards (screen convention);
// "north" is given by site.northAngle (0 = up the screen).

export type Id = string;

export interface Vec2 {
  x: number;
  y: number;
}

export type UnitSystem = 'metric' | 'imperial';

export type OccupancyClass =
  | 'A1' | 'A2' | 'A3' | 'A4' | 'A5'
  | 'B1' | 'B2' | 'B3'
  | 'C1' | 'C2'
  | 'D1' | 'D2' | 'D3' | 'D4'
  | 'E1' | 'E2' | 'E3' | 'E4'
  | 'F1' | 'F2' | 'F3'
  | 'G1'
  | 'H1' | 'H2' | 'H3' | 'H4' | 'H5'
  | 'J1' | 'J2' | 'J3' | 'J4';

export interface ProjectMeta {
  name: string;
  description: string;
  buildingType: string;
  occupancyClass: OccupancyClass;
  workType: 'new' | 'addition' | 'alteration';
  erfNumber: string;
  township: string;
  streetAddress: string;
  municipality: string;
  province: string;
  titleDeed: string;
  sgDiagram: string;
  zoning: string;
  ownerName: string;
  designerName: string;
  designerCompany: string;
  sacapRegNo: string;
  sacapCategory: string;
  engineerName: string;
  drawingPrefix: string;
  revision: string;
  createdAt: string;
  modifiedAt: string;
}

export interface Level {
  id: Id;
  name: string;
  /** Finished floor level relative to the ground floor FFL (mm). */
  elevation: number;
  /** Floor-to-floor height (mm). */
  height: number;
}

export type SiteEdgeKind = 'street' | 'side' | 'rear';

export interface Site {
  /** Erf boundary polygon (mm). Empty when no site has been drawn. */
  boundary: Vec2[];
  /** One entry per boundary edge (edge i runs from boundary[i] to boundary[i+1]). */
  edgeKinds: SiteEdgeKind[];
  /** Plan rotation of true north, degrees clockwise from "up". */
  northAngle: number;
  /** Finished ground floor level above natural ground level (mm). */
  floorAboveGround: number;
  zoning: {
    maxCoveragePct: number;
    maxFar: number;
    maxHeight: number;
    maxStoreys: number;
    streetSetback: number;
    sideSetback: number;
    rearSetback: number;
  };
}

export interface ProjectSettings {
  units: UnitSystem;
  /** Display currency (ISO 4217). Prices keep their own currency and are converted. */
  currency: string;
  /** ZAR per 1 unit of each currency (ZAR = 1). */
  zarPerUnit: Record<string, number>;
  ratesUpdated: string;
  ratesSource: string;
  vatRate: number;
  /** Whether material prices are entered including VAT. */
  pricesIncludeVat: boolean;
  contingencyPct: number;
  /** SANS 10400-XA climatic zone 1-6. */
  climaticZone: number;
}

// ---------------------------------------------------------------------------
// Materials, mixes and assemblies
// ---------------------------------------------------------------------------

export type MaterialCategory =
  | 'Masonry'
  | 'Cement & aggregates'
  | 'Concrete & steel'
  | 'Timber'
  | 'Roofing'
  | 'Ceilings & insulation'
  | 'Finishes'
  | 'Waterproofing'
  | 'Doors & windows'
  | 'Plumbing'
  | 'Electrical'
  | 'Other';

export type PurchaseUnit =
  | 'each' | 'bag' | 'm' | 'm2' | 'm3' | 'kg' | 'l' | 'roll' | 'sheet' | 'box' | 'tin' | 'length' | 'set' | 'pallet' | 'load';

export interface BulkPrice {
  label: string;
  /** Number of purchase units in this pack. */
  qty: number;
  price: number;
}

export interface Material {
  id: Id;
  name: string;
  category: MaterialCategory;
  unit: PurchaseUnit;
  /** Nominal size in mm (masonry units, boards, tiles, sheets, timber sections). */
  size?: { length: number; width: number; height: number };
  /** What one purchase unit covers, in coverageUnit (e.g. 8 m2 per litre of paint, 20 m per roll). */
  coverage?: number;
  coverageUnit?: 'm2' | 'm' | 'm3' | 'kg';
  /** Standard stock lengths in metres (timber, lintels, gutters); quantities are cut from these. */
  standardLengths?: number[];
  /** Smallest amount that can be bought (e.g. 0.5 m3 of sand). Discrete units use 1. */
  increment: number;
  price: number;
  currency: string;
  bulk: BulkPrice[];
  wastePct: number;
  supplier: string;
  sku: string;
  notes: string;
  /** Thermal conductivity W/(m.K) for R-value estimates, or a declared R-value (m2.K/W) for products. */
  conductivity?: number;
  rValue?: number;
  /** Finish colour used in the 3D view. */
  color?: string;
  builtIn?: boolean;
}

export interface MixConstituent {
  materialId: Id;
  /** Purchase units per m3 of mix (e.g. 7 bags of cement per m3 of 25 MPa concrete). */
  perM3: number;
}

export interface Mix {
  id: Id;
  name: string;
  kind: 'concrete' | 'mortar' | 'plaster' | 'screed';
  strengthMpa?: number;
  constituents: MixConstituent[];
  notes: string;
  builtIn?: boolean;
}

export type AssemblyKind = 'wall' | 'floor' | 'roof' | 'ceiling' | 'foundation';

/** Measures an element exposes to its assembly's components. */
export type MeasureBasis =
  | 'netArea'      // wall area less openings, floor area, ceiling area, roof slope area
  | 'grossArea'
  | 'planArea'     // roof plan area
  | 'length'       // wall length, roof length
  | 'perimeter'    // floor/ceiling perimeter
  | 'ridge'
  | 'eaves'
  | 'barge'
  | 'hips'
  | 'openings';    // number of openings

export type Component =
  | MasonryComponent
  | LayerComponent
  | CoverComponent
  | LinearComponent
  | MembersComponent
  | CountComponent
  | LintelComponent;

interface ComponentBase {
  id: Id;
  label: string;
  /** Overrides the material's waste allowance when set. */
  wastePct?: number;
}

/** Bricks or blocks laid in mortar. Quantity per m2 is derived from the unit size and joints. */
export interface MasonryComponent extends ComponentBase {
  kind: 'masonry';
  materialId: Id;
  /** Custom unit size in mm; when absent the material's size is used. */
  sizeOverride?: { length: number; width: number; height: number };
  skins: number;
  joint: number;
  collarJoint: number;
  mortarMixId: Id;
  /** Extra mortar for frogs, droppings and uneven joints (%). */
  mortarAllowancePct: number;
  /** For foundations: height of foundation walling (mm) instead of the wall area. */
  foundationHeight?: number;
}

/** A layer with thickness: concrete, screed, plaster, fill. Uses a mix or a volumetric material. */
export interface LayerComponent extends ComponentBase {
  kind: 'layer';
  mixId?: Id;
  materialId?: Id;
  thickness: number;
  /** Faces of a wall the layer covers (plaster both sides = 2). */
  sides: number;
  /** 'area' uses the element area; 'strip' uses length x width (footings). */
  basis: 'area' | 'strip';
  width?: number;
}

/** Products that cover an area: paint, tiles, boards, membranes, roof tiles, sheeting. */
export interface CoverComponent extends ComponentBase {
  kind: 'cover';
  materialId: Id;
  basis: MeasureBasis;
  sides: number;
  coats: number;
  /** Overrides the material coverage (area per purchase unit). */
  coverageOverride?: number;
}

/** Products measured along a length: DPC, brickforce, skirting, cornice, gutters, ridge capping. */
export interface LinearComponent extends ComponentBase {
  kind: 'linear';
  materialId: Id;
  basis: MeasureBasis;
  /** Multiplier, e.g. one DPC strip per skin. */
  multiplier: number;
  /** For walls: vertical spacing (mm) of courses that get this item (brickforce). 0 = once. */
  rowSpacing: number;
}

/** Members at regular centres: trusses, rafters, battens, purlins, brandering, joists. */
export interface MembersComponent extends ComponentBase {
  kind: 'members';
  materialId: Id;
  spacing: number;
  /** Direction along which members are spaced. */
  spacedAlong: 'length' | 'rafter' | 'span';
  /** Length of each member. */
  memberLength: 'span' | 'rafter' | 'length' | 'fixed';
  fixedLength?: number;
  /** Repeat for each roof slope (battens and purlins). */
  perSlope: boolean;
}

export interface CountComponent extends ComponentBase {
  kind: 'count';
  materialId: Id;
  per: 'element' | 'opening' | 'm2' | 'm' | 'truss';
  qty: number;
}

/** Lintels over every opening in a wall, cut from standard lengths. */
export interface LintelComponent extends ComponentBase {
  kind: 'lintel';
  materialId: Id;
  /** Bearing at each end (mm). */
  bearing: number;
  /** One lintel per skin of masonry. */
  perSkin: boolean;
  skins: number;
}

export interface Assembly {
  id: Id;
  name: string;
  kind: AssemblyKind;
  description: string;
  /** Nominal thickness (walls, floors) in mm. */
  thickness: number;
  color: string;
  components: Component[];
  /** Declared total R-value (m2.K/W); when absent it is estimated from layers. */
  rValue?: number;
  /** Roof covering class used by compliance checks. */
  roofCovering?: 'concrete-tile' | 'clay-tile' | 'metal-sheet' | 'fibre-cement' | 'membrane' | 'thatch' | 'slate';
  /** Masonry assembly flags used by compliance checks. */
  masonry?: boolean;
  hasDpc?: boolean;
  hasDpm?: boolean;
  builtIn?: boolean;
}

// ---------------------------------------------------------------------------
// Elements
// ---------------------------------------------------------------------------

export type ElementType =
  | 'wall' | 'door' | 'window' | 'room' | 'slab' | 'roof' | 'column'
  | 'stair' | 'fixture' | 'pipe' | 'dimension' | 'label';

interface ElementBase {
  id: Id;
  levelId: Id;
  name: string;
}

export interface Wall extends ElementBase {
  type: 'wall';
  a: Vec2;
  b: Vec2;
  thickness: number;
  height: number;
  /** Base offset above the level's FFL (mm). */
  baseOffset: number;
  assemblyId: Id;
  /** Foundation assembly used for strip footings under this wall (ground level only). */
  foundationId: Id | null;
  external: boolean;
  loadBearing: boolean;
}

export type DoorKind = 'hinged' | 'double' | 'sliding' | 'garage' | 'opening';
export type WindowKind = 'casement' | 'sliding' | 'fixed' | 'top-hung' | 'louvre';

export interface Opening extends ElementBase {
  type: 'door' | 'window';
  wallId: Id;
  /** Distance from the wall's start point to the opening centre (mm). */
  offset: number;
  width: number;
  height: number;
  /** Sill height above floor (0 for doors). */
  sill: number;
  doorKind: DoorKind;
  windowKind: WindowKind;
  /** Hinge side and which face the door opens to. */
  hingeRight: boolean;
  flip: boolean;
  glazing: 'none' | 'standard' | 'safety';
  /** Fraction of the opening area that can be opened (windows). */
  openableFraction: number;
  /** Glazed fraction of the opening area. */
  glazedFraction: number;
  /** Catalogue item for the frame/unit (counted once per opening). */
  materialId: Id | null;
  /** Escape/exit door for fire checks. */
  isExit: boolean;
}

export type RoomUsage =
  | 'living' | 'dining' | 'kitchen' | 'bedroom' | 'study' | 'bathroom' | 'toilet' | 'laundry'
  | 'scullery' | 'passage' | 'entrance' | 'garage' | 'store' | 'office' | 'classroom' | 'hall'
  | 'retail' | 'restaurant' | 'plant' | 'stair' | 'patio' | 'other';

export interface Room extends ElementBase {
  type: 'room';
  points: Vec2[];
  usage: RoomUsage;
  ceilingHeight: number;
  ceilingId: Id | null;
  mechanicalVentilation: boolean;
  floorFinish: string;
}

export interface Slab extends ElementBase {
  type: 'slab';
  points: Vec2[];
  assemblyId: Id;
  /** Top of slab relative to the level FFL (mm), normally 0. */
  topOffset: number;
  /** Ground-bearing surface bed (true) or suspended slab. */
  groundBearing: boolean;
}

export type RoofShape = 'gable' | 'hip' | 'mono' | 'flat';

export interface Roof extends ElementBase {
  type: 'roof';
  /** Centre of the roof footprint (wall line, excluding overhang). */
  center: Vec2;
  /** Dimension along the ridge (mm). */
  length: number;
  /** Span across the ridge (mm). */
  span: number;
  /** Rotation of the ridge direction, degrees clockwise from the +x axis. */
  rotation: number;
  shape: RoofShape;
  pitch: number;
  overhang: number;
  /** Height of the wall plate above the level FFL (mm). */
  plateHeight: number;
  assemblyId: Id;
}

export interface Column extends ElementBase {
  type: 'column';
  at: Vec2;
  width: number;
  depth: number;
  height: number;
  rotation: number;
  material: 'concrete' | 'steel' | 'brick' | 'timber';
}

export interface Stair extends ElementBase {
  type: 'stair';
  /** Centre of the bottom step's nosing line. */
  at: Vec2;
  rotation: number;
  width: number;
  /** Horizontal going of the flight (mm). */
  run: number;
  /** Total rise (mm); normally the level height. */
  rise: number;
  risers: number;
}

export type FixtureKind =
  // plumbing
  | 'wc' | 'basin' | 'shower' | 'bath' | 'sink' | 'geyser' | 'washing-machine' | 'dishwasher' | 'urinal'
  | 'gully' | 'stopcock' | 'rodding-eye' | 'inspection-eye' | 'vent-valve' | 'sewer-connection' | 'tap'
  // electrical
  | 'socket' | 'socket-double' | 'light' | 'switch' | 'db' | 'isolator' | 'stove' | 'data' | 'smoke-detector' | 'extractor'
  // fire
  | 'extinguisher' | 'hose-reel';

export type GeyserType = 'electric' | 'solar' | 'heat-pump' | 'gas' | 'solar-electric';

export interface Fixture extends ElementBase {
  type: 'fixture';
  kind: FixtureKind;
  at: Vec2;
  rotation: number;
  /** Mounting height above FFL (mm). */
  mountHeight: number;
  circuit: string;
  geyserType: GeyserType;
  /** Geyser safety items (SANS 10254). */
  dripTray: boolean;
  vacuumBreakers: boolean;
  pressureValve: boolean;
  /** Distribution board earth leakage (30 mA RCD). */
  earthLeakage: boolean;
  accessible: boolean;
  materialId: Id | null;
}

export type PipeKind = 'soil' | 'waste' | 'vent' | 'storm' | 'cold' | 'hot';

export interface Pipe extends ElementBase {
  type: 'pipe';
  points: Vec2[];
  kind: PipeKind;
  diameter: number;
  /** Fall expressed as 1:gradient (e.g. 60 for 1:60). 0 = level/pressure pipe. */
  gradient: number;
  materialId: Id | null;
}

export interface Dimension extends ElementBase {
  type: 'dimension';
  a: Vec2;
  b: Vec2;
  /** Perpendicular offset of the dimension line from a-b (mm, signed). */
  offset: number;
}

export interface Label extends ElementBase {
  type: 'label';
  at: Vec2;
  text: string;
  /** Text height on a 1:100 plan (mm on paper). */
  size: number;
}

export type Element =
  | Wall | Opening | Room | Slab | Roof | Column | Stair | Fixture | Pipe | Dimension | Label;

export interface ExtraCost {
  id: Id;
  label: string;
  kind: 'fixed' | 'perM2' | 'pctMaterials';
  amount: number;
  currency: string;
}

export interface Project {
  format: 'erfzero';
  version: number;
  meta: ProjectMeta;
  settings: ProjectSettings;
  site: Site;
  levels: Level[];
  elements: Record<Id, Element>;
  materials: Record<Id, Material>;
  mixes: Record<Id, Mix>;
  assemblies: Record<Id, Assembly>;
  extras: ExtraCost[];
  compliance: {
    params: Record<string, number>;
    /** Rules the designer has marked as not applicable, with a reason. */
    waived: Record<string, string>;
  };
}
