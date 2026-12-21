<!-- order: 10 -->
# Drawing in 2D

The **Design** tab is where you draw. It has five areas:

- **Left:** the tool palette.
- **Top:** the tool bar, with the level selector, the 2D/3D/split switch, the options of the current tool and the snap toggles.
- **Middle:** the plan.
- **Right:** the properties of what you selected.
- **Bottom:** the status bar, with cursor position, floor area, estimate and check status.

![Design workspace](../images/design-2d.png)

## Light and dark

ErfZero follows the Windows light or dark setting. To choose one yourself, use **Settings › Appearance**. The night theme keeps the black cladding and oak of the brand, with amber for selection:

![The night theme](../images/design-dark.png)

## Moving around

| Action | How |
| --- | --- |
| Zoom | Mouse wheel (zooms towards the cursor), or the + / − buttons |
| Pan | Middle mouse button drag, **Space** + drag, or the **Pan** tool (**H**) |
| Fit everything | **F**, or the ⤢ button |
| Switch view | **1** plan, **2** 3D, **3** split |

The north arrow shows true north (**Project › Site › True north**). The scale bar at the bottom left changes with the zoom.

## Tools

| Tool | Key | What it does |
| --- | --- | --- |
| Select | V | Select, move and reshape |
| Pan | H | Drag to pan |
| Measure | Q | Click two points to read a distance |
| Wall | W | Draw chains of walls |
| Door | D | Place a door on a wall |
| Window | N | Place a window on a wall |
| Room | R | Create a room by clicking inside walls, or draw it |
| Floor slab | S | Slab under the building outline, or drawn |
| Roof | O | Roof fitted to the building, or drawn as a rectangle |
| Column | C | Column at a point |
| Stair | K | Straight stair at a point |
| Fixture | E | Plumbing, drainage, electrical and fire fixtures |
| Pipe / drain | P | Soil, waste, vent, stormwater and water pipes |
| Dimension | M | Aligned dimension: two points, then the offset |
| Text | T | Text label |
| Erf boundary | B | The site boundary polygon |

**Esc** cancels the current drawing. A second **Esc** clears the selection, and a third returns to Select.

## Snapping and exact input

- **Object snap** catches wall ends (square marker), wall midpoints (triangle) and any point along a wall (circle) within 10 pixels. It also catches room, slab and pipe corners.
- **Grid snap** rounds to the grid step (50 mm by default; change it in the tool bar).
- **Ortho** (**F8**, or hold **Shift**) restricts lines to horizontal and vertical.
- **Typed lengths:** while drawing walls or pipes, type a length and press **Enter**. The segment follows the direction from the last point towards the mouse. Accepted forms:
  - metric: `4500`, `4.5m`, `450cm`;
  - imperial: `14'9"` or `14ft 9in`.

## Selecting and editing

- **Click** an element to select it, **Shift+click** to add or remove it, and drag on empty space for a box selection:
  - left-to-right selects what is fully inside the box;
  - right-to-left selects what the box touches.
- **Click again** on the same spot to cycle through stacked elements, for example a room, then the slab under it.
- **Drag** a selection to move it. Walls drag their connected neighbours along, so corners stay joined. A single door or window slides along its wall.
- **Handles** (white squares) appear on a single selected wall, room, slab, pipe, dimension, roof or erf boundary. Drag a handle to reshape the element.
- **Arrow keys** nudge the selection 10 mm (100 mm with Shift).
- **Ctrl+C / Ctrl+V / Ctrl+D** copy, paste and duplicate. **Ctrl+R** rotates fixtures, columns, stairs, roofs and walls by 90°. **Delete** removes the selection. Deleting a wall also deletes its openings.
- **Ctrl+Z / Ctrl+Y** undo and redo, up to 200 steps. A whole drag counts as one step.

## Levels

Pick the level in the tool bar. With **Underlay** on, the walls of the level below are shown dashed so you can stack storeys. Manage levels on the **Project** tab (see [Rooms, floors, roofs and levels](rooms-floors-roofs.md)).

## Annotations

- **Auto-dimension exterior** (tool bar, Select tool) adds a dimension along every outside face of the building.
- Dimensions show millimetres in metric mode. In imperial mode they show feet and inches.
- Exported floor plans get exterior dimensions automatically if you haven't added any.
