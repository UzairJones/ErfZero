<!-- order: 16 -->
# Materials library

The **Materials** tab holds every material that can be costed. Each project has its own copy of the library, so prices and changes travel with the `.erfz` file.

![Materials](../images/materials.png)

## Standard materials and sizes

The standard library covers common South African building materials in their usual sizes:

| Category | Examples |
| --- | --- |
| Masonry | Clay stock and face bricks 222 × 106 × 73 (SANS 227), cement bricks, maxi bricks 290 × 140 × 90, hollow blocks M90, M140 and M190, brickforce, wall ties, prestressed lintels |
| Cement and aggregates | CEM II 42.5N and 32.5R 50 kg bags, building, plaster and river sand, 19 mm stone, G5 fill |
| Concrete and steel | Ready-mix 25 MPa, Ref 193 mesh, Y10 and Y12 rebar |
| Timber | SA pine 38 × 38 to 38 × 228 in stock lengths 3.0 to 6.6 m, prefabricated trusses, fibre-cement fascia and barge boards |
| Roofing | Concrete and clay tiles, ridge tiles, IBR and corrugated sheeting, ridge capping, underlay, gutters, downpipes |
| Ceilings and insulation | Gypsum boards, cornice, glasswool 100 and 135 mm |
| Finishes | Paint (5 L and 20 L), floor and wall tiles, adhesive, grout, skirting, laminate |
| Waterproofing | DPC, DPM, torch-on membrane |
| Doors and windows | Door sets, steel and aluminium windows (per m²) |
| Plumbing / Electrical / Fire | Sanitaryware, geysers, heat pumps, solar water heaters, pipes, electrical points, extinguishers |

The **prices are indicative** ZAR retail prices including VAT (late 2026), for planning only. Update them with your supplier's quotes. The quickest way is a price-list CSV import (below).

## Editing a material

| Field | Meaning |
| --- | --- |
| Purchase unit | How it is sold: each, bag, m, m², m³, litre, roll, sheet, box and so on |
| Smallest purchase | The increment it is bought in, for example 0.5 m³ of sand or 5 L of paint |
| Waste allowance | Added to the net quantity before rounding (5 % bricks, 10 % sand, 3 % cement…) |
| Size L × W × H | For masonry units, boards, tiles and timber sections. Bricks per m² are calculated from it. |
| Coverage per unit | What one unit covers: 8 m² per litre of paint (per coat), 20 m per brickforce roll, 1.44 m² per box of tiles, 0.686 m² per metre of IBR |
| Standard lengths | Stock lengths in metres. Members are cut from these, reusing offcuts. |
| Price and currency | Price per purchase unit, in any currency (see [Units and currencies](units-currency.md)) |
| Bulk prices | Packs: pallets, bundles, 20 L tins, truck loads. Each has a quantity and a price. |
| R-value / conductivity | For the SANS 10400-XA insulation check |
| 3D colour | Finish colour |

## Custom materials and sizes

- **New** creates a blank material.
- **Duplicate** copies the selected one, for example to make a 240 × 115 × 71 brick or a different tile.
- Custom sizes can also be set per assembly component without a new material; see [Assemblies](assemblies.md).
- **Delete** is refused while an assembly, mix or element uses the material.
- **Reset to standard values** restores a standard item.

## Single and bulk prices

ErfZero always buys the **cheapest combination** that covers what you need. For example, with clay stock bricks at R 2.95 each or R 1 350 per pallet of 500:

| Bricks needed | Bought as | Cost |
| --- | --- | --- |
| 480 | 1 pallet (cheaper than 480 singles at R 1 416) | R 1 350 |
| 1 200 | 2 pallets + 200 singles | R 3 290 |

The same logic picks 20 L tins over 5 L tins, truck loads of sand, pallets of cement and so on.

## Price lists (CSV)

- **Export CSV** writes the library with columns `id, name, category, unit, price, currency, increment, waste_pct, coverage, coverage_unit, length_mm, width_mm, height_mm, standard_lengths_m, bulk, supplier, sku, notes`.
- **Import prices (CSV)** updates materials that match by `id` or by `name`, and adds new ones. Only `id` or `name`, and `price`, are required. Bulk prices are written as `Pallet (500):500:1350 | Load:10000:25000`.

A typical workflow is to export the library, paste your supplier's prices into Excel, save as CSV and import it again.

## Your default library

**Save as my default** stores this project's materials, mixes and assemblies in your profile. New projects then start with them. **Settings › Library** can merge the saved library into an existing project, or restore the standard items.
