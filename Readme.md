# ErfZero

ErfZero is a Windows desktop application for designing and building houses, malls, halls, schools and other buildings in South Africa. You:

- draw the building in **2D** and see it in **3D**;
- choose wall, floor, roof, ceiling and foundation types, and ErfZero **works out every material** (bricks, cement, sand, stone, timber, roof sheets and more) with **single and bulk prices in any currency**;
- **check the design against SANS 10400** and the zoning rules for your erf;
- **export a municipal drawing set** as PDF, DXF, SVG, a 3D model and an Excel bill of quantities.

ZAR and the metric system are the defaults. Switch to any currency or to feet and inches at any time.

![ErfZero design workspace](docs/images/design-2d.png)

## Features

| Area | What you get |
| --- | --- |
| **2D design** | Walls with mitred corners, doors, windows, rooms detected from the walls, floor slabs, hipped/gable/mono/flat roofs, columns, stairs, plumbing and electrical fixtures, drains and pipes, dimensions, text and the erf boundary. Snapping, ortho, typed exact lengths (`4500`, `4.5m`, `14'9"`), multi-level buildings and 200-step undo. |
| **3D view** | Live model with real openings, roofs, fixtures and the site. Orbit, section cut, level filtering and click-to-select. It only redraws when something changes, so it runs cool on laptop graphics. |
| **Materials** | South African standard sizes (SANS 227 bricks, hollow blocks, SA pine stock lengths, IBR and corrugated sheeting, gypsum boards, tiles…) plus custom materials and sizes. Coverage, waste, stock lengths, single prices, bulk packs (pallets, bundles, 20 L tins, truck loads), any currency, CSV price lists. |
| **Assemblies** | Wall, floor, roof, ceiling and foundation types built from components (masonry + mortar, layers and mixes, coverings, linear items, members at centres, counts, lintels). Draw a wall at the size you want and its materials are calculated automatically. A built-in calculator lets you try a type at any size. |
| **Costing** | Bill of quantities with net quantities, what to buy (cheapest mix of single and bulk prices; timber cut from stock lengths), cost per element group, labour and fees, contingency, VAT and cost per m². CSV export for Excel. |
| **Plan checks** | 67 automated checks across SANS 10400 Parts A, C, H, J, K, L, M, N, O, P, S, T, W and XA, SANS 10142-1 (electrical), SANS 10252-1 and SANS 10254 (plumbing, water heating), and your zoning scheme (building lines, coverage, FAR, height, storeys). Adjustable parameters, waivers with reasons, PDF report. |
| **Drawing set** | Site plan, floor plans, roof plan, elevations, section A–A, drainage and electrical layouts, and schedules, on A0–A4 sheets with a South African title block (erf, owner, SACAP-registered designer, municipal stamp box). Vector PDF, SVG, DXF (layered, mm), GLB and CSV. |
| **Desktop** | Native menus and file dialogs, `.erfz` file association, autosave and crash recovery, light and dark themes, offline operation. |

## Quick start

1. Install with `ErfZero-Setup-1.0.0.exe`, or run `ErfZero-Portable-1.0.0.exe` (see [Installation](docs/installation.md)).
2. ErfZero opens a sample 3-bedroom house on first start. Explore the tabs, then press **Ctrl+N** for a blank project or the hall and school templates.
3. Follow the [15-minute quick start](docs/quick-start.md).

All guides are inside the app (**Guides** tab, or **F1**) and in [docs/](docs/index.md).

## System requirements

| | Minimum | Recommended |
| --- | --- | --- |
| OS | Windows 10 64-bit | Windows 11 64-bit |
| CPU | Dual-core 2 GHz | Quad-core / 8 threads (e.g. Core i5 11th gen) |
| RAM | 4 GB | 8 GB+ |
| Graphics | WebGL 2 GPU (Intel HD 520 or newer) | Intel Iris Xe or better |
| Screen | 1366 × 768 | 1920 × 1080 |
| Disk | 400 MB | 1 GB free |

Measured on the reference **Dell Latitude 5320** (i5-1145G7, 16 GB, Iris Xe, Windows 11):

- under 1.5 s from start to a drawn plan;
- about 420 MB of memory;
- 0 % CPU when idle;
- about 2 ms to cost a house;
- about 70 fps while orbiting a 1 140-element model in 3D.

Full figures and tuning tips are in [System requirements](docs/system-requirements.md).

## Building from source

You need Node.js 20 or newer (tested with 24.14).

```bash
npm install
npm run dev        # development with hot reload
npm start          # build and run
npm test           # unit tests (Vitest)
npm run e2e        # end-to-end tests against the real Electron app (Playwright)
npm run dist       # Windows installer and portable exe in release/
```

See the [Developer guide](docs/reference/architecture.md) for the source layout and design.

## Documentation

- [Quick start](docs/quick-start.md) · [System requirements](docs/system-requirements.md) · [Installation](docs/installation.md)
- Guides:
  - [Drawing in 2D](docs/guides/drawing-2d.md)
  - [Walls, doors and windows](docs/guides/walls-openings.md)
  - [Rooms, floors, roofs and levels](docs/guides/rooms-floors-roofs.md)
  - [3D view](docs/guides/view-3d.md)
  - [Plumbing, drainage and electrical](docs/guides/services.md)
  - [Site and zoning](docs/guides/site-zoning.md)
  - [Materials](docs/guides/materials.md)
  - [Assemblies](docs/guides/assemblies.md)
  - [Quantities and cost](docs/guides/costing.md)
  - [Units and currencies](docs/guides/units-currency.md)
  - [Plan checks](docs/guides/plan-checks.md)
  - [Plans and export](docs/guides/plans-export.md)
  - [Submitting plans to a municipality](docs/guides/municipal-submission.md)
- Reference:
  - [Shortcuts](docs/reference/keyboard-shortcuts.md)
  - [Calculations](docs/reference/calculations.md)
  - [Plan check rules](docs/reference/compliance-rules.md)
  - [File format](docs/reference/file-format.md)
  - [Troubleshooting](docs/reference/troubleshooting.md)
  - [FAQ](docs/reference/faq.md)

## Disclaimer

ErfZero is a design, estimating and checking aid:

- Its plan checks use published deemed-to-satisfy values, which you can adjust. They do not replace the municipality's building control officer, the appointed competent person or a professional engineer's rational design.
- Building plans must be submitted by a SACAP-registered person.
- Material prices in the standard library are indicative. Use your suppliers' quotes for real estimates.

## Original brief

> this is a tool used to design and build architecture buildings, ike houses, malls, halls, schools, etc. should allow for 2d and 3d designs. can allow for adding different merials and standard meterial sizes or custom sizes. can allow for adding costs to single or bulk meterials used to plan. should be compatible with all curencies but standardize ZAR and metric system with option to switch. When adding grouped structures like walls, roofing, flooring, one can define materials and when building a wall with desired sizes it will auto culculate required meterials. One should also be able to export RSA relevent building plans and validate approved plan requirements, like structre, plumbing, electrical,  etc
