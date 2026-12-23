// Compliance parameters: the deemed-to-satisfy values the checks use. Every value can be changed
// per project (Compliance › Parameters) because editions, municipalities and site conditions differ.
import type { OccupancyClass, Project } from '../model/types';

export interface ParamDef {
  key: string;
  label: string;
  unit: string;
  default: number;
  group: string;
  ref: string;
  note?: string;
}

export const PARAMS: ParamDef[] = [
  // Part C
  { key: 'habitableMinArea', label: 'Habitable room minimum floor area', unit: 'm²', default: 6, group: 'Dimensions', ref: 'SANS 10400-C', note: 'Excludes kitchens, sculleries and laundries.' },
  { key: 'habitableMinDim', label: 'Habitable room minimum dimension', unit: 'mm', default: 2000, group: 'Dimensions', ref: 'SANS 10400-C' },
  { key: 'habitableMinHeight', label: 'Habitable room ceiling height', unit: 'mm', default: 2400, group: 'Dimensions', ref: 'SANS 10400-C', note: 'Required over at least 70% of the floor area; some municipalities ask for 2 500 mm.' },
  { key: 'otherMinHeight', label: 'Other rooms ceiling height', unit: 'mm', default: 2100, group: 'Dimensions', ref: 'SANS 10400-C' },
  // Part H / J
  { key: 'footingWidth1', label: 'Strip footing width, single storey', unit: 'mm', default: 600, group: 'Foundations & floors', ref: 'SANS 10400-H', note: 'Deemed-to-satisfy on stable soils; poor soils need an engineer.' },
  { key: 'footingThk1', label: 'Strip footing thickness, single storey', unit: 'mm', default: 200, group: 'Foundations & floors', ref: 'SANS 10400-H' },
  { key: 'footingWidth2', label: 'Strip footing width, double storey', unit: 'mm', default: 700, group: 'Foundations & floors', ref: 'SANS 10400-H', note: 'Starting size. The current Part H sizes strip footings for single storeys only, so have an engineer confirm it for your site class.' },
  { key: 'footingThk2', label: 'Strip footing thickness, double storey', unit: 'mm', default: 250, group: 'Foundations & floors', ref: 'SANS 10400-H' },
  { key: 'footingMaxHeight1', label: 'Tallest wall on strip footings, single storey', unit: 'mm', default: 5000, group: 'Foundations & floors', ref: 'SANS 10400-H', note: 'From the floor to the top of the wall or gable. Above this an engineer designs the foundations.' },
  { key: 'footingMaxHeight2', label: 'Tallest wall on strip footings, double storey', unit: 'mm', default: 8000, group: 'Foundations & floors', ref: 'SANS 10400-K 4.2.1.1', note: 'From the ground floor to the top of the wall or gable.' },
  { key: 'slabMinThk', label: 'Surface bed minimum thickness', unit: 'mm', default: 75, group: 'Foundations & floors', ref: 'SANS 10400-J' },
  { key: 'floorAboveGroundMin', label: 'Floor level above natural ground', unit: 'mm', default: 150, group: 'Foundations & floors', ref: 'SANS 10400-J', note: 'Common municipal requirement; check local by-laws.' },
  // Part K
  { key: 'extWallMinThk1', label: 'External masonry wall minimum thickness, single storey', unit: 'mm', default: 140, group: 'Walls', ref: 'SANS 10400-K' },
  { key: 'extWallMinThk2', label: 'External masonry wall minimum thickness, ground floor of double storey', unit: 'mm', default: 190, group: 'Walls', ref: 'SANS 10400-K' },
  { key: 'maxSlenderness', label: 'Maximum wall height ÷ thickness', unit: 'ratio', default: 25, group: 'Walls', ref: 'SANS 10400-K', note: 'Beyond this the wall needs piers, returns or an engineer.' },
  { key: 'maxOpeningWidth', label: 'Opening width needing an engineered lintel or beam', unit: 'mm', default: 3000, group: 'Walls', ref: 'SANS 10400-K' },
  { key: 'minPier', label: 'Minimum masonry between opening and wall end (external walls)', unit: 'mm', default: 230, group: 'Walls', ref: 'SANS 10400-K (good practice)' },
  // Part L
  { key: 'pitchTileUnderlay', label: 'Minimum pitch: tiles with underlay', unit: '°', default: 17, group: 'Roofs', ref: 'SANS 10400-L', note: 'Check the tile manufacturer for your profile.' },
  { key: 'pitchTileNoUnderlay', label: 'Minimum pitch: tiles without underlay', unit: '°', default: 26, group: 'Roofs', ref: 'SANS 10400-L' },
  { key: 'pitchMetal', label: 'Minimum pitch: profiled metal sheeting', unit: '°', default: 5, group: 'Roofs', ref: 'Manufacturer / SANS 10400-L' },
  { key: 'pitchFibreCement', label: 'Minimum pitch: fibre-cement sheeting', unit: '°', default: 10, group: 'Roofs', ref: 'Manufacturer / SANS 10400-L' },
  { key: 'pitchThatch', label: 'Minimum pitch: thatch', unit: '°', default: 45, group: 'Roofs', ref: 'SANS 10400-L' },
  { key: 'pitchSlate', label: 'Minimum pitch: slate', unit: '°', default: 20, group: 'Roofs', ref: 'Manufacturer' },
  { key: 'maxFlatPitch', label: 'Maximum pitch for membrane (flat) roofs', unit: '°', default: 5, group: 'Roofs', ref: 'Manufacturer' },
  { key: 'trussSpacingTile', label: 'Maximum truss spacing under tiles', unit: 'mm', default: 760, group: 'Roofs', ref: 'SANS 10400-L / truss supplier' },
  { key: 'trussSpacingSheet', label: 'Maximum truss spacing under sheeting', unit: 'mm', default: 1200, group: 'Roofs', ref: 'SANS 10400-L / truss supplier' },
  { key: 'maxRoofSpan', label: 'Roof span needing a competent person\'s design', unit: 'mm', default: 10000, group: 'Roofs', ref: 'SANS 10400-L / SANS 10243' },
  // Part M
  { key: 'stairMaxRiser', label: 'Stair maximum riser', unit: 'mm', default: 200, group: 'Stairs', ref: 'SANS 10400-M' },
  { key: 'stairMinGoing', label: 'Stair minimum going', unit: 'mm', default: 250, group: 'Stairs', ref: 'SANS 10400-M' },
  { key: 'stairMinWidthDwelling', label: 'Stair minimum width (dwellings)', unit: 'mm', default: 750, group: 'Stairs', ref: 'SANS 10400-M' },
  { key: 'stairMinWidthOther', label: 'Stair minimum width (other buildings)', unit: 'mm', default: 1100, group: 'Stairs', ref: 'SANS 10400-M / T' },
  // Part N / O
  { key: 'safetyGlazingSill', label: 'Glazing below this sill height must be safety glass', unit: 'mm', default: 500, group: 'Glazing, lighting & ventilation', ref: 'SANS 10400-N', note: 'Glazing in doors and side panels is always checked.' },
  { key: 'lightingPct', label: 'Natural lighting: glazed area ≥ % of floor area', unit: '%', default: 10, group: 'Glazing, lighting & ventilation', ref: 'SANS 10400-O' },
  { key: 'ventilationPct', label: 'Natural ventilation: openable area ≥ % of floor area', unit: '%', default: 5, group: 'Glazing, lighting & ventilation', ref: 'SANS 10400-O' },
  { key: 'minOpenable', label: 'Minimum openable area per room', unit: 'm²', default: 0.2, group: 'Glazing, lighting & ventilation', ref: 'SANS 10400-O' },
  // Part P
  { key: 'soilDrainMinDia', label: 'Soil drain minimum nominal diameter', unit: 'mm', default: 100, group: 'Drainage & plumbing', ref: 'SANS 10400-P' },
  { key: 'drainMaxGradient100', label: 'Flattest fall for 100–110 mm drains (1 : n)', unit: 'n', default: 60, group: 'Drainage & plumbing', ref: 'SANS 10400-P', note: 'A drain at 1:80 is flatter than 1:60 and fails.' },
  { key: 'drainMaxGradient150', label: 'Flattest fall for 150 mm and larger drains (1 : n)', unit: 'n', default: 100, group: 'Drainage & plumbing', ref: 'SANS 10400-P' },
  { key: 'fixtureToDrainMax', label: 'Wet fixture distance to nearest drain', unit: 'mm', default: 3000, group: 'Drainage & plumbing', ref: 'Drawing check' },
  // Electrical
  { key: 'socketWetDistance', label: 'Socket outlets: minimum distance from bath/shower/basin', unit: 'mm', default: 600, group: 'Electrical', ref: 'SANS 10142-1', note: 'Confirm bathroom zones with a registered electrician.' },
  { key: 'maxPointsPerCircuit', label: 'Maximum points per circuit', unit: 'points', default: 10, group: 'Electrical', ref: 'SANS 10142-1 (design practice)' },
  // Fire / accessibility
  { key: 'travelDistanceMax', label: 'Maximum travel distance to an exit (non-dwellings)', unit: 'mm', default: 45000, group: 'Fire & access', ref: 'SANS 10400-T', note: 'Straight-line estimate; the regulation measures the actual route.' },
  { key: 'twoExitsPopulation', label: 'Population above which two exits are expected', unit: 'persons', default: 25, group: 'Fire & access', ref: 'SANS 10400-T' },
  { key: 'extinguisherArea', label: 'Floor area served by one fire extinguisher', unit: 'm²', default: 200, group: 'Fire & access', ref: 'SANS 10400-T / W' },
  { key: 'accessibleDoorClear', label: 'Accessible entrance door clear width', unit: 'mm', default: 750, group: 'Fire & access', ref: 'SANS 10400-S' },
  { key: 'rampMaxGradient', label: 'Steepest ramp (1 : n)', unit: 'n', default: 12, group: 'Fire & access', ref: 'SANS 10400-S' },
  // Energy (XA)
  { key: 'fenestrationMaxPct', label: 'Fenestration ≤ % of net floor area (deemed-to-satisfy)', unit: '%', default: 15, group: 'Energy (XA)', ref: 'SANS 10400-XA', note: 'The 2021 edition replaced the fenestration formulas; above this, do a calculation.' },
  { key: 'roofSpaceR', label: 'R-value credited to roof covering, roof space and air films', unit: 'm²K/W', default: 0.35, group: 'Energy (XA)', ref: 'SANS 10400-XA' },
  { key: 'roofRZone1', label: 'Roof assembly minimum R, zone 1', unit: 'm²K/W', default: 3.7, group: 'Energy (XA)', ref: 'SANS 10400-XA 4.2.1' },
  { key: 'roofRZone2', label: 'Roof assembly minimum R, zone 2', unit: 'm²K/W', default: 3.2, group: 'Energy (XA)', ref: 'SANS 10400-XA 4.2.1' },
  { key: 'roofRZone3', label: 'Roof assembly minimum R, zone 3', unit: 'm²K/W', default: 2.7, group: 'Energy (XA)', ref: 'SANS 10400-XA 4.2.1' },
  { key: 'roofRZone4', label: 'Roof assembly minimum R, zone 4', unit: 'm²K/W', default: 3.7, group: 'Energy (XA)', ref: 'SANS 10400-XA 4.2.1' },
  { key: 'roofRZone5', label: 'Roof assembly minimum R, zone 5', unit: 'm²K/W', default: 2.7, group: 'Energy (XA)', ref: 'SANS 10400-XA 4.2.1' },
  { key: 'roofRZone6', label: 'Roof assembly minimum R, zone 6', unit: 'm²K/W', default: 3.5, group: 'Energy (XA)', ref: 'SANS 10400-XA 4.2.1' },
  { key: 'hotWaterNonResistancePct', label: 'Hot water from non-resistance heating', unit: '%', default: 50, group: 'Energy (XA)', ref: 'SANS 10400-XA (XA2)' },
];

const DEFAULTS: Record<string, number> = Object.fromEntries(PARAMS.map((p) => [p.key, p.default]));

export function param(p: Project, key: string): number {
  const v = p.compliance.params[key];
  return typeof v === 'number' && Number.isFinite(v) ? v : (DEFAULTS[key] ?? 0);
}

export const OCCUPANCY: Record<OccupancyClass, { name: string; m2PerPerson: number }> = {
  A1: { name: 'Entertainment and public assembly', m2PerPerson: 1 },
  A2: { name: 'Theatrical and indoor sport', m2PerPerson: 1 },
  A3: { name: 'Places of instruction', m2PerPerson: 5 },
  A4: { name: 'Worship', m2PerPerson: 1 },
  A5: { name: 'Outdoor sport', m2PerPerson: 1 },
  B1: { name: 'High-risk commercial service', m2PerPerson: 15 },
  B2: { name: 'Moderate-risk commercial service', m2PerPerson: 15 },
  B3: { name: 'Low-risk commercial service', m2PerPerson: 15 },
  C1: { name: 'Exhibition hall', m2PerPerson: 10 },
  C2: { name: 'Museum', m2PerPerson: 20 },
  D1: { name: 'High-risk industrial', m2PerPerson: 15 },
  D2: { name: 'Moderate-risk industrial', m2PerPerson: 15 },
  D3: { name: 'Low-risk industrial', m2PerPerson: 15 },
  D4: { name: 'Plant room', m2PerPerson: 50 },
  E1: { name: 'Place of detention', m2PerPerson: 10 },
  E2: { name: 'Hospital', m2PerPerson: 10 },
  E3: { name: 'Other institutional (residential)', m2PerPerson: 10 },
  E4: { name: 'Health care', m2PerPerson: 10 },
  F1: { name: 'Large shop', m2PerPerson: 5 },
  F2: { name: 'Small shop', m2PerPerson: 10 },
  F3: { name: 'Wholesalers\' store', m2PerPerson: 20 },
  G1: { name: 'Offices', m2PerPerson: 15 },
  H1: { name: 'Hotel', m2PerPerson: 15 },
  H2: { name: 'Dormitory', m2PerPerson: 5 },
  H3: { name: 'Domestic residence', m2PerPerson: 15 },
  H4: { name: 'Dwelling house', m2PerPerson: 0 },
  H5: { name: 'Hospitality', m2PerPerson: 15 },
  J1: { name: 'High-risk storage', m2PerPerson: 50 },
  J2: { name: 'Moderate-risk storage', m2PerPerson: 50 },
  J3: { name: 'Low-risk storage', m2PerPerson: 50 },
  J4: { name: 'Parking garage', m2PerPerson: 50 },
};

export function isDwelling(occ: OccupancyClass): boolean {
  return occ === 'H3' || occ === 'H4';
}
