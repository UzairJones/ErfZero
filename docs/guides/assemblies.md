<!-- order: 17 -->
# Assemblies and automatic quantities

An **assembly** is a grouped structure: a wall type, floor type, roof type, ceiling type or foundation type. It lists the materials and the rule for how much of each is needed. When you draw a wall 6 m long and 2.7 m high with two windows, ErfZero applies the wall type to those dimensions. It then works out the bricks, mortar (cement and sand), brickforce, DPC, lintels, plaster and paint without any further input.

![Assembly editor and calculator](../images/assemblies.png)

## Component kinds

| Kind | Calculates | Example |
| --- | --- | --- |
| **Masonry units + mortar** | Units per m² from the unit size and joint, multiplied by the number of skins and the net wall area. Mortar volume is the wall volume less the units, plus the collar joint and an allowance; it is split into cement and sand by the mortar mix. | 2 skins of 222 × 106 × 73 bricks, 10 mm joints: 103.9 bricks per m² |
| **Layer** | Area × thickness (× sides), or length × width × thickness for strip footings. It becomes a mix (concrete, plaster, screed) or a bulk material (fill). | 15 mm plaster both sides; 600 × 200 footing |
| **Covering** | Area × sides × coats ÷ coverage per unit | Two coats of paint, roof tiles, gypsum boards, DPM, IBR sheets |
| **Linear item** | Length × multiplier × rows (rows = height ÷ row spacing). Either divided by the length per unit, or cut from stock lengths. | Brickforce every 340 mm (4th course), DPC, gutters, fascias |
| **Members at centres** | Count = length ÷ spacing + 1; each member is the span, length or rafter length. Members spaced up the slope are run lengths = roof area ÷ spacing. | Trusses at 760 mm; battens at 345 mm gauge; brandering at 400 mm |
| **Count** | A quantity per element, opening, m², m or truss | 2.5 wall ties per m²; 2 anchor straps per truss |
| **Lintels over openings** | Opening width + 2 × bearing, one per skin, cut from stock lengths | Prestressed lintels with 190 mm bearing |

Each component can override the material's waste allowance. A masonry component can use a **custom unit size** without creating a new material.

## Mixes

Mixes turn volumes into bags and cubes. The ingredients are quantities per m³ of finished mix:

| Mix | Per m³ |
| --- | --- |
| Concrete 15 MPa (footings) | 5 bags cement, 0.75 m³ sand, 0.75 m³ stone |
| Concrete 25 MPa (surface beds) | 7 bags cement, 0.70 m³ sand, 0.70 m³ stone |
| Concrete 30 MPa | 10 bags cement, 0.65 m³ sand, 0.65 m³ stone |
| Mortar class II (1:6) | 5.5 bags cement, 1.15 m³ building sand |
| Plaster (1:5) | 6.4 bags cement, 1.11 m³ plaster sand |
| Screed (1:4) | 7.7 bags cement, 1.06 m³ river sand |

With the default 50 % mortar allowance, brickwork uses about 3 bags of cement and 0.6 m³ of sand per 1 000 bricks. This agrees with the usual South African rule of thumb. Edit the mixes to match your supplier's batching table or the engineer's specification.

## Trying an assembly

Every assembly has a **material calculator** at the bottom. Enter a length and a height or width (and, for walls, the number of windows). It shows:

- the net area or length;
- every material with its net quantity and what to buy;
- the cost.

Use it to compare wall or roof options before you draw.

## Making your own

- Press **+** next to a group to make an empty type, or **Duplicate** a standard one.
- Add components, choose materials and mixes, and set thickness, sides, coats and spacing.
- Set the flags the plan checks use: masonry wall, has DPC, has DPM, roof covering and declared R-value.

Changes apply immediately to every element that uses the assembly.
