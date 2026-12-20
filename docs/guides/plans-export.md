<!-- order: 21 -->
# Plans and export

The **Plans & export** tab turns the model into a drawing set laid out the way South African municipalities expect. It also exports the model and the data in other formats.

![Plans and export](../images/plans.png)

## The drawing set

| Sheet | Contents | Default scale |
| --- | --- | --- |
| Site plan | Erf boundary with edge types and lengths, building lines, footprint and area, distances to boundaries, roof outline, drains, north arrow | 1:100 or 1:200 |
| Floor plan (one per level) | Hatched walls, doors with swings, windows with tags, room names and areas, fixtures and electrical points, dimensions (automatic exterior chains if you drew none), section line A–A, north arrow | 1:100 |
| Roof plan | Roof outlines, ridges and hips, pitch, roof type and slope area per roof | 1:100 |
| Elevations | Four elevations named by compass direction, with windows, doors and roof, ground line and level marks (NGL, FFL, top) | 1:100 |
| Section A–A | Cut walls and footings (hatched), slab, ceiling line, roof profile, room names, level marks and construction notes from the assemblies | 1:100 |
| Drainage layout | Plumbing fixtures, soil, waste, vent and stormwater drains with sizes and falls, gullies, rodding and inspection eyes, sewer connection | 1:100 |
| Electrical layout | Lights, switches, sockets, DB, isolators and other points with room names | 1:100 |
| Schedules and notes | Door and window schedule, room schedule, area schedule (gross and net floor area, coverage, FAR, height), general SANS notes, compliance summary | – |

Untick the sheets you don't need. *Automatic* scale picks the largest standard scale (1:100, 1:200…) that fits each view on the chosen paper. Choose a fixed scale to override it.

**Paper:** A0 to A4, landscape. A2 is the default and suits most houses. Use A1 for large buildings.

**Section A–A:** choose a vertical or horizontal cut line on plan and its position. The default crosses the middle of the building, across its short side, so the roof profile shows.

### Title block

Every sheet has a title block on the right with:

- project name and description;
- erf number, township, address, municipality and zoning;
- occupancy class;
- owner, with a signature line;
- designer with SACAP category and registration number, with a signature line;
- engineer, if entered;
- drawing title, scale, paper size, date, revision and drawing number (prefix + sheet number);
- standard notes;
- an empty box for the **municipal approval stamp**.

Fill in the details on the **Project** tab first.

## Export formats

| Button | File | Use |
| --- | --- | --- |
| PDF drawing set | `.pdf` (vector, one sheet per page) | Printing, e-submission, sharing |
| SVG (this sheet) | `.svg` | Editing a sheet in Inkscape or Illustrator |
| DXF (active level) | `.dxf` (AutoCAD R12, millimetres) | Opening the plan in AutoCAD, BricsCAD, LibreCAD or DraftSight. Layers follow common naming: `A-WALL`, `A-DOOR`, `A-GLAZ`, `A-AREA`, `A-ROOF`, `C-PROP`, `P-SANR`, `E-POWR`, `A-ANNO-DIMS`… |
| 3D model (GLB) | `.glb` (binary glTF, metres) | Viewing or rendering in other 3D software |
| BOQ (CSV) | `.csv` | Excel or your QS software |
| Compliance report | `.pdf` (A4) | Records and design review |

**File › Export** in the menu bar runs the same exports. **Ctrl+P** exports the PDF set.

## Submission checklist

The right-hand panel lists the documents South African municipalities usually ask for. Some items show *model OK* or *see checks*, based on the plan checks. See [Submitting plans to a municipality](municipal-submission.md).
