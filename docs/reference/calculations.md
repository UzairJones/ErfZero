<!-- order: 31 -->
# Calculation methods

This page documents the formulas ErfZero uses, so that a quantity surveyor or builder can verify any number. All internal lengths are millimetres. Quantities are reported in purchase units.

## Element measures

| Element | Measures |
| --- | --- |
| Wall | Length L = centre-line length; height H; gross area = L × H; openings area = Σ width × height of its doors and windows; **net area** = gross − openings |
| Floor slab, room (ceiling) | Area and perimeter of the polygon; *length* and *span* = longer and shorter side of its bounding box |
| Roof | See *Roof geometry* below |
| Foundation (per wall) | Length L of the wall it supports |

Centre-line lengths are the standard method for walls that meet at corners: the overlap at one corner balances the gap at the other.

## Masonry

For a unit of length *l*, width *w* and height *h* with joint *j* (mm):

- units per m² of one skin = 10⁶ ÷ ((l + j) × (h + j))
  - 222 × 106 × 73 brick, 10 mm joints: **51.9 per m²** (103.9 for a 230 mm double-skin wall)
- mortar per m² of one skin = w/1000 − units per m² × (l × w × h / 10⁹)
- mortar volume = area × (skins × mortar per m² + (skins − 1) × collar joint) × (1 + mortar allowance)
- With the default 50 % allowance and class II (1:6) mortar, this gives about **3 bags of cement and 0.6 m³ of sand per 1 000 bricks**.

## Layers and mixes

- Layer volume = area × sides × thickness, or length × width × thickness for strip footings.
- Each mix lists purchase units per m³ (for example 25 MPa: 7 bags cement, 0.70 m³ sand, 0.70 m³ stone).
- Ingredient quantity = volume × amount per m³. Each ingredient then gets its own waste allowance (3 % cement, 10 % aggregates).

## Coverings

quantity = measure × sides × coats ÷ coverage per unit

| Example | Coverage |
| --- | --- |
| Paint | 8 m² per litre per coat |
| Roof tiles | 0.095 m² each (about 10.5 per m²) |
| IBR sheeting | 0.686 m² per metre of sheet |
| Gypsum board 1 200 × 2 700 | 3.24 m² per sheet |
| DPM roll | 120 m² |
| Ref 193 mesh | 12.6 m² per sheet after laps |

## Linear items

- runs = rows × multiplier, where rows = floor(wall height ÷ row spacing) for walls (brickforce every 340 mm ≈ every 4th course of 85 mm), else 1
- quantity = run length × runs ÷ length per unit (20 m brickforce rolls, 40 m DPC rolls), or the runs are cut from stock lengths

## Members at centres

- Spaced along a length or span: count = floor(dimension ÷ spacing) + 1; each member = span, length, rafter or a fixed length.
- Spaced up a roof slope (battens, purlins): total run = slope area ÷ spacing; count = ceil(total run ÷ row length).
- Priced per truss span metre (prefabricated trusses), per piece, or cut from stock lengths.

## Lintels

For each opening of width *b*: one lintel per skin of length *b* + 2 × bearing (190 mm), cut from stock lengths 0.9–6.0 m in 150 mm steps.

## Roof geometry

For a roof of length *L* and span *S* at the wall plate, overhang *o* and pitch θ:

| Measure | Gable | Hip | Mono-pitch | Flat |
| --- | --- | --- | --- | --- |
| Plan area | (L+2o)(S+2o) | same | same | same |
| Slope area | plan area ÷ cos θ | plan area ÷ cos θ | plan area ÷ cos θ | plan area |
| Rafter | (S/2 + o) ÷ cos θ | same as gable | (S + 2o) ÷ cos θ | – |
| Ridge | L + 2o | L − S | L + 2o (top edge) | – |
| Hips | – | 4 × √(2a² + (a tan θ)²), a = S/2 + o | – | – |
| Eaves | 2(L + 2o) | 2(L + S + 4o) | L + 2o | perimeter |
| Barge / verge | 4 × rafter | – | 2 × rafter | – |
| Ridge height above plate | (S/2) tan θ | (S/2) tan θ | (S + o) tan θ | 250 mm |

Trusses: count = floor(L ÷ spacing) + 1, each priced by span *S*.

## Purchase rounding

### Cut from stock lengths

1. Member lengths are packed into stock lengths, longest first. New pieces start at the longest stock length, and each piece is then shortened to the smallest stock length that fits what was cut from it.
2. Members longer than the longest stock length are spliced.
3. Waste adds ceil(pieces × waste %) of the most-used length.

### Everything else

1. gross = Σ net × (1 + waste %)
2. Round up to the purchase increment.
3. Pick the cheapest combination of single units and bulk packs, so that at least the gross quantity is covered. This uses an exact search for normal quantities and a greedy method above 300 000 increments.

## Costs

- Unit prices entered including VAT are divided by (1 + VAT rate).
- Each currency is converted through ZAR: amount × rand-per-unit(from) ÷ rand-per-unit(to).
- Group costs share each material's purchase cost in proportion to each group's net quantity.
- Total = (materials + extras) × (1 + contingency) × (1 + VAT).

## Areas

| Area | Definition |
| --- | --- |
| Gross floor area (GFA) | Area inside the outside faces of the external walls, all levels. Found by tracing the faces of the wall centre-line network and offsetting by half the wall thickness. Walls standing free inside other walls (a service core) are not added again. An open courtyard is still counted, so take it off yourself for coverage and FAR. |
| Net floor area | Sum of room areas (inside faces of walls) |
| Coverage | Ground-floor GFA ÷ erf area |
| FAR | GFA of all levels ÷ erf area |
| Height | Highest wall top or roof ridge above natural ground |
