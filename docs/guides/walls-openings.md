<!-- order: 11 -->
# Walls, doors and windows

## Walls

A wall is a straight centre line with a thickness, a height and a **wall type** (an assembly). The wall type decides the materials; see [Assemblies](assemblies.md).

| Property | Meaning |
| --- | --- |
| External / Internal | External walls are checked for minimum thickness, building lines and fenestration. The tool bar has separate presets for each. |
| Load-bearing | Load-bearing walls need foundations. The footing size, the number of storeys and the wall height on it are checked against SANS 10400-H and 10400-K. |
| Wall type | For example *230 mm clay brick, plastered & painted both sides*. Choosing a type sets its nominal thickness. |
| Length, thickness, height | Edit the numbers directly. Length keeps the start point and moves the end. |
| Base offset | Raises the wall above the level's floor (for example a parapet on a slab). |
| Foundation | Strip footing used under ground-floor walls (600 × 200, 700 × 250 or 400 × 200 in the standard library). |

Corners are mitred automatically where wall ends meet. T-junctions overlap cleanly. **Reverse** swaps start and end, and **Split** cuts a wall in two at the middle (openings stay on the correct half).

### Standard wall types

| Type | Thickness | Typical use |
| --- | --- | --- |
| 230 mm clay brick, plastered & painted both sides | 230 | External walls of houses |
| 230 mm face brick outside, plastered inside | 230 | Face-brick houses |
| 280 mm cavity wall | 280 | Better thermal and damp performance |
| 140 mm hollow concrete block, plastered & painted | 140 | Economical single-storey buildings |
| 110 mm brick internal wall | 110 | Partitions |
| Drywall partition 102 mm | 102 | Non-load-bearing partitions |

## Doors

Place a door with the **Door** tool by clicking on a wall. It opens towards the side of the wall you click.

| Property | Notes |
| --- | --- |
| Type | Hinged, double, sliding, garage, or *Opening* (a gap with no door) |
| Width × height | Structural opening, for example 900 × 2100 for an 813 mm leaf in a frame |
| From wall start | Distance from the wall's start point to the opening centre |
| Swap hinge side / Open to other side | Change the swing |
| Glazing | None, standard or safety glass. Glazed doors must have safety glass (SANS 10400-N) |
| Catalogue item | The door set that is costed (frame, leaf and lockset) |
| Escape / exit door | Counts as an exit in the fire checks (Part T). Doors in external walls count automatically. |

## Windows

| Property | Notes |
| --- | --- |
| Width × height, sill | Sill height above the floor. Glazing below 500 mm must be safety glass (adjustable parameter). |
| Glazed % | Share of the opening that is glass (85 % for steel windows). Used for natural lighting (Part O) and fenestration (XA). |
| Openable % | Share that opens. Used for natural ventilation (Part O). |
| Catalogue item | Steel or aluminium windows are priced per m² of opening |

The room properties show each room's glazing and openable area as a percentage of its floor area, so you can size windows before running the checks.

## Lintels

Every masonry wall type includes a lintel component. ErfZero adds prestressed concrete lintels over each opening:

- length = opening width + 190 mm bearing at each end, rounded up to the next stock length (0.9 m to 6.0 m in 150 mm steps);
- one lintel per 110 mm skin.

Openings wider than 3 m are flagged: they need an engineer-designed lintel or beam (Part K).
