<!-- order: 36 -->
# Developer guide

ErfZero is an Electron desktop app with a React + TypeScript renderer, Three.js for 3D and a plain SVG 2D editor. The design, quantity, costing and compliance engines are pure TypeScript modules with no UI dependencies, so they are unit-tested in Node.

## Source layout

```
electron/
  main.cjs           main process: window, menu, file dialogs, PDF printing, autosave, ECB rates
  preload.cjs        contextBridge API exposed as window.erf (no Node in the renderer)
src/
  model/             types, project factories and file loading, units, currency, area schedule, templates
  geometry/          2D maths, mitred wall outlines and openings, room and outline detection, roof geometry
  materials/         standard library, quantity engine (calc), purchasing and bulk pricing, take-off and BOQ
  compliance/        parameters and the SANS 10400 / SANS 10142 / SANS 10252 / zoning rules
  state/             zustand store with undo/redo; cached derived calculations
  editor2d/          plan primitives (shared with exports), the SVG editor, drawing tools
  viewer3d/          Three.js scene builder and the on-demand 3D viewer
  export/            drawing sheets (SVG/PDF), DXF, CSV, GLB, compliance report
  ui/                tabs, panels, dialogs and controls
  App.tsx, main.tsx  shell, commands, shortcuts, autosave
docs/                these guides (bundled into the app's Guides tab)
tests/               Vitest unit tests (engine, geometry, pricing, templates, docs)
e2e/                 Playwright tests that drive the built Electron app
scripts/             dev server launcher, icons, docs screenshots, performance check, sheet preview
build/               icons for the installer
```

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Vite dev server on port 5183 and Electron with hot reload |
| `npm start` | Build the renderer and run Electron on it |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm test` | Unit tests |
| `npm run e2e` | Build, then the end-to-end suite (draws a building, exports PDF/DXF/GLB/CSV, saves and reopens) |
| `npm run dist` / `npm run dist:dir` | Package with electron-builder (NSIS installer and portable exe / unpacked folder), with Electron's fuses set |
| `npm run dist:test` | The same app in `release-test/` with only the inspector fuse on, for ErfZeroTests (Playwright drives Electron through it) |
| `npm run icons` | Regenerate `build/icon.*` from `src/assets/logo.svg` (runs in Electron) |
| `npm run perf` or `node scripts/perf.mjs [ErfZero.exe]` | Performance figures for [System requirements](../system-requirements.md) |
| `npm run screenshots` | Refresh `docs/images` |
| `UPDATE_DOCS=1 npx vitest run tests/docs.test.ts` | Regenerate the rule reference after changing rules or parameters |

## Key design decisions

- **One drawing source.** `editor2d/prims.ts` turns the model into drawing primitives. The editor renders them as interactive SVG, the sheet generator renders them to print SVG/PDF, and the DXF writer converts them to CAD entities. What you see on screen is what gets exported.
- **Immutable state.** Edits go through Immer, so every project snapshot is immutable. Undo keeps the last 200 snapshots, and a drag is one transaction. Heavy calculations (take-off, BOQ, checks, footprints) are cached per snapshot in WeakMaps.
- **Millimetres everywhere.** Units only affect display and input parsing.
- **Self-contained projects.** The library is copied into each project, so old projects keep their prices and assemblies.
- **On-demand 3D.** Nothing renders in a loop. Camera changes and model changes schedule a single frame. Idle CPU and GPU use is close to zero on laptops.
- **Security.**
  - The renderer is sandboxed with `contextIsolation`, no Node integration, and a strict Content-Security-Policy in production builds.
  - The page is served from `app://erfzero/` (out of `dist/` in `app.asar`), not `file://`, and IPC is accepted only from that page in the main window.
  - It can only write files to paths chosen in a save dialog or opened this session.
  - Navigation and new windows are blocked.
  - PDF printing uses a hidden window with JavaScript disabled, a policy that allows only inline content, and a session of its own that refuses every request except the document (nothing from the internet, no local files).
  - User-entered text is escaped in exported SVG/HTML, and CSV cells are protected against formula injection.
  - Project files and price lists are repaired as they are read (`src/model/repair.ts`): wrong types get defaults, broken elements are dropped, and keys such as `__proto__` are ignored. Each tab, the plan, the 3D view and the properties panel are wrapped in an error boundary, so a problem shows a message instead of a blank window.
  - Packaged builds set Electron's fuses: no `ELECTRON_RUN_AS_NODE`, `NODE_OPTIONS` or `--inspect`, `app.asar` integrity checked and the only code loaded, no extra `file://` privileges. `ERFZERO_DEV_URL` is ignored when packaged.

## Adding a plan check

1. Add a `RuleDef` to `RULES` in `src/compliance/rules.ts`, with an id, category, title, reference and a `check(ctx)` that returns findings or `'na'`.
2. Put any numbers in `PARAMS` (`src/compliance/params.ts`) so users can adjust them.
3. Regenerate the reference page (`UPDATE_DOCS=1 …`) and add a unit test.

## Adding a material or assembly

Edit `src/materials/defaults.ts`. Built-in items are marked `builtIn`, and older projects receive new built-ins automatically when they are opened.

## Testing

- **Unit tests** cover:
  - units and currency;
  - wall mitres, opening cut-outs, room and outline detection, roof measures;
  - masonry rates, the 230 mm wall take-off, bulk pricing, stock-length cutting;
  - the three templates passing all checks with complete costing;
  - file round-trips;
  - the docs.
- **End-to-end tests** launch the real Electron app with a throw-away profile (`ERFZERO_USER_DATA`) and stub the native dialogs.
