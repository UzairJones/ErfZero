<!-- order: 1 -->
# Quick start: a small house in 15 minutes

This walk-through builds a two-bedroom house on a 15 × 30 m erf and produces a costed bill of quantities and a drawing set. On first start ErfZero opens a finished sample house. Look around it first, or follow the steps below from a blank project.

## 1. Start a project

1. Press **Ctrl+N** (or the **New** button), choose **Blank project** and press **Create**.
2. Open the **Project** tab and fill in the erf number, address, municipality, owner and designer. These appear in the title block of every drawing.
3. Under **Site and zoning**, enter the values from your zoning scheme: maximum coverage, floor area ratio, height and building lines. If you don't know them yet, leave the defaults and change them later.

## 2. Draw the erf

1. Go back to **Design** and pick **Erf boundary** (key **B**).
2. Click the four corners of the erf. Start with the two corners on the street side, then close the shape by clicking the first corner again.
   - Edge 1 is treated as the street boundary.
   - To change an edge's type, select the boundary and use the Properties panel.

The orange dashed line shows the building lines (setbacks). The building must stay inside it.

## 3. Draw the walls

1. Pick **Wall** (key **W**). In the tool bar choose **External** and a wall type, such as *230 mm clay brick, plastered & painted both sides*.
2. Click once to start, move the mouse to the right, type `10000` and press **Enter**. ErfZero draws an exact 10 m wall.
3. Move the mouse down, type `7000` and press **Enter**. Continue left with `10000`, then up with `7000`. When the chain reaches its first point, it closes.
4. Switch the tool bar to **Internal** (110 mm walls) and draw the partitions. Clicks snap to wall ends, midpoints and to any point on a wall, so internal walls join cleanly.

> Tip: press **F8**, or hold **Shift**, for ortho mode (only horizontal and vertical lines). Typed lengths accept `3.2m`, `320cm` or `3200`. In imperial mode they accept `10'6"`.

## 4. Doors, windows and rooms

1. Pick **Door** (**D**) or **Window** (**N**), set the size in the tool bar and click on a wall.
   - Doors open towards the side of the wall you click.
   - Fine-tune the position in Properties.
2. Pick **Room** (**R**), choose the use (bedroom, kitchen, bathroom and so on) and click inside each space. ErfZero finds the walls around the click and creates the room with its net floor area.

## 5. Floor slab and roof

1. Pick **Floor slab** (**S**) and click inside the building. A surface bed is created under the outside face of the walls.
2. Pick **Roof** (**O**), choose a shape (hipped, gable, mono-pitch or flat), the pitch, the overhang and a roof type, then click inside the building. The roof is fitted to the building outline.
3. Press **3** for split view to see the 3D model next to the plan.

![Split view](images/design-split.png)

## 6. Services

1. Pick **Fixture** (**E**) and place WCs, basins, a shower, a kitchen sink and a water heater (geyser). Then place the electrical points: lights, socket outlets and a distribution board.
2. Pick **Pipe / drain** (**P**), choose *Soil drain* and click a route from the WCs to the sewer connection. Double-click to finish. Add a *Vent pipe*, *Rodding eyes* at bends and a *Sewer connection* point.

## 7. Check the plan

Open **Plan checks**. Every failing check says what is wrong, with a **Show** link that selects the element. Fix the issues, or mark a check as not applicable with a reason. The reason is printed in the compliance report.

## 8. Quantities and cost

Open **Quantities & cost**. You will see:

- every material ErfZero worked out (bricks, cement, sand, stone, mesh, timber, roof tiles and more);
- what to buy, rounded to bags, rolls, sheets, truck loads and stock lengths;
- the cheapest mix of single and bulk prices;
- the total with your extras, contingency and VAT.

Add labour as a percentage of materials or a rate per m².

## 9. Export

Open **Plans & export**:

1. Check the paper size.
2. Choose the section position.
3. Press **PDF drawing set**.

You can also export a DXF for CAD, a GLB 3D model, the bill of quantities as CSV for Excel, and the compliance report. Save the project with **Ctrl+S**: every home saves as a single `.erf` file.

Next: read [Submitting plans to a municipality](guides/municipal-submission.md) for the documents you need besides the drawings.
