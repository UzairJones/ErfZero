<!-- order: 12 -->
# Rooms, floors, roofs and levels

## Rooms

Rooms carry the name, use, ceiling and floor finish that appear on the plans. Several checks use them: room sizes, ceiling heights, natural lighting and ventilation, lights in every room, and roof insulation.

- **Auto** (default): pick a use in the tool bar and click inside a closed ring of walls. ErfZero follows the wall centre lines, including T-junctions, and draws the room on the inside faces of the walls. The area shown is the net floor area.
- **Draw**: click the corners and press **Enter**, or click the first corner again. Use this for open-plan zones or verandas without walls.

| Property | Notes |
| --- | --- |
| Use | Living, bedroom, kitchen, bathroom, classroom, hall, retail and others. Habitable uses get the stricter SANS 10400-C/O checks. |
| Ceiling height | Habitable rooms need 2 400 mm, others 2 100 mm (adjustable) |
| Ceiling | A ceiling assembly (gypsum with insulation, gypsum without, or none). It is costed per room. |
| Mechanically ventilated | Exempts the room from the natural ventilation check |

## Floor slabs

- **From building outline** (default): click inside the building. The slab follows the outside face of the external walls.
- **Draw**: click the corners of any shape.

On the ground floor, slabs are ground-bearing surface beds:

- standard type: 100 mm 25 MPa concrete on a 250 µm DPM, with fill, mesh, screed and tiles;
- checked for thickness and DPM (Part J).

On upper levels the default is a 170 mm suspended slab, which is flagged for engineer design.

## Roofs

- **Fit to building** (default): click inside the building. ErfZero finds the smallest rectangle that encloses the outline and puts the ridge along its long side.
- **Draw**: click two opposite corners.

| Property | Notes |
| --- | --- |
| Shape | Hipped, gable, mono-pitch or flat |
| Pitch | Degrees. Checked against the covering: tiles 17° with underlay or 26° without, metal sheeting 5°, and so on. |
| Length, span, rotation | The rectangle at wall-plate line. Overhang is added outside it. |
| Overhang | Eaves projection, 600 mm by default |
| Wall plate height | Usually the wall height |
| Roof type | Concrete tiles on trusses at 760 mm, IBR or corrugated sheeting on purlins with trusses at 1 200 mm, or a flat concrete slab with torch-on |

The roof quantities include trusses, anchor straps, battens or purlins, underlay, tiles or sheets, ridge and hip tiles or capping, fascias, barge boards and gutters. For L-shaped or more complex buildings, add one roof per wing.

## Ceilings

Each room has a ceiling assembly. The standard *Gypsum ceiling with 135 mm insulation* is 6.4 mm gypsum board on 38 × 38 brandering at 400 mm, with cornice, glasswool of R 3.5 and paint. Roof and ceiling insulation is checked against the SANS 10400-XA R-value for your climatic zone.

## Columns and stairs

- **Columns:** concrete, steel, brick or timber, with width, depth, height and rotation. Concrete columns are costed with 25 MPa concrete and a rebar allowance.
- **Stairs:** straight flights placed by their bottom step, with width, total rise, run and number of risers. The properties show the riser, the going and 2R + G. Part M checks risers of 200 mm or less, goings of 250 mm or more and the minimum width.

## Levels (storeys)

The **Project** tab lists the levels:

- **Add level** creates the next storey on top, using the floor-to-floor height.
- **Copy walls from below** copies the external walls up to start a new storey.
- **Upgrade footings to 700 × 250 mm** appears when a second storey needs bigger footings than the ground-floor walls have. One click changes them all. Have an engineer confirm the size for your soil.
- From three storeys a message says that an engineer must design the foundations. The strip footing sizes do not cover taller buildings.
- Each level has a name, a finished floor level (FFL) and a floor-to-floor height.

Elements belong to the level that was active when you drew them. The 3D view shows all levels, the levels up to the active one, or only the active one.
