<!-- order: 13 -->
# The 3D view

Press **2** for the 3D model, or **3** for split view with the plan and the model side by side. The model is built from the same data as the plan: walls with real openings, slabs, roofs, columns, stairs, fixtures, the erf boundary and building lines on the ground, and drains drawn at ground level.

![Split view](../images/design-split.png)

| Action | How |
| --- | --- |
| Orbit | Left-drag |
| Pan | Right-drag |
| Zoom | Mouse wheel |
| Select | Click an element. The selection is shared with the plan and the properties panel. |
| Views | **Fit**, **Top**, **North**, **South** buttons |
| Roof | Tick or untick **Roof** to look inside |
| Levels | All levels, up to the active level, or the active level only |
| Section cut | Drag **Cut** to slice the model horizontally (for example at 1.2 m to see the floor plan in 3D) |

Colours come from the assemblies (wall, roof and floor types) and can be changed on the **Assemblies** tab.

## Performance

The 3D view draws only when something changes. The corner readout shows the number of draw calls, triangles and the last frame time. On the reference laptop (Intel Iris Xe), a house draws in under 7 ms. A 1 140-element model draws in about 14 ms, which is fluid orbiting.

If the 3D view is blank or shows *3D view unavailable*:

1. Update the graphics driver.
2. Set **Settings › Performance › 3D quality** to *Battery saver*.
3. Switch views (2D, then 3D) to recreate the view.

See [Troubleshooting](../reference/troubleshooting.md).

## Export

**Plans & export › 3D model (GLB)** saves the model as binary glTF. You can open it in Windows 3D Viewer, Blender, SketchUp (with an importer) or online viewers. Units are metres.
