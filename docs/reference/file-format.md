<!-- order: 33 -->
# Project file format (.erf)

An ErfZero project is one UTF-8 JSON file with the extension `.erf` (earlier versions used `.erfz`; both open). It is self-contained: it carries its own copy of the materials, mixes and assemblies, so prices and wall types travel with the project. A house is typically 100–500 KB.

## Top level

```json
{
  "format": "erfzero",
  "version": 1,
  "meta": { "...": "title block and project details" },
  "settings": { "...": "units, currency, rates, VAT, contingency, climatic zone" },
  "site": { "...": "erf boundary, edge types, north, zoning" },
  "levels": [ { "id": "lvl-…", "name": "Ground floor", "elevation": 0, "height": 3000 } ],
  "elements": { "<id>": { "type": "wall", "...": "…" } },
  "materials": { "<id>": { "...": "…" } },
  "mixes": { "<id>": { "...": "…" } },
  "assemblies": { "<id>": { "...": "…" } },
  "extras": [ { "label": "Labour", "kind": "pctMaterials", "amount": 60, "currency": "ZAR" } ],
  "compliance": { "params": { "habitableMinHeight": 2500 }, "waived": { "K-04": "Engineer's beam detail E-03" } }
}
```

## Conventions

- **Lengths** are millimetres. **Angles** are degrees.
- Plan coordinates have x to the right and y down the screen. True north is given by `site.northAngle`.
- **Money** is stored in the material's own `currency` (ISO 4217). `settings.zarPerUnit` holds rand per unit of each currency.
- Every element has `id`, `type`, `levelId` and `name`.

## Element types

| `type` | Main fields |
| --- | --- |
| `wall` | `a`, `b` (centre-line points), `thickness`, `height`, `baseOffset`, `assemblyId`, `foundationId`, `external`, `loadBearing` |
| `door`, `window` | `wallId`, `offset` (from wall start to centre), `width`, `height`, `sill`, `doorKind`, `windowKind`, `hingeRight`, `flip`, `glazing`, `glazedFraction`, `openableFraction`, `materialId`, `isExit` |
| `room` | `points`, `usage`, `ceilingHeight`, `ceilingId`, `mechanicalVentilation`, `floorFinish` |
| `slab` | `points`, `assemblyId`, `topOffset`, `groundBearing` |
| `roof` | `center`, `length`, `span`, `rotation`, `shape` (`hip`, `gable`, `mono`, `flat`), `pitch`, `overhang`, `plateHeight`, `assemblyId` |
| `column` | `at`, `width`, `depth`, `height`, `rotation`, `material` |
| `stair` | `at`, `rotation`, `width`, `run`, `rise`, `risers` |
| `fixture` | `kind`, `at`, `rotation`, `mountHeight`, `circuit`, `geyserType`, `dripTray`, `vacuumBreakers`, `pressureValve`, `earthLeakage`, `accessible`, `materialId` (`null` = default item for the kind, `""` = not costed) |
| `pipe` | `points`, `kind` (`soil`, `waste`, `vent`, `storm`, `cold`, `hot`), `diameter`, `gradient` (1:n), `materialId` |
| `dimension` | `a`, `b`, `offset` |
| `label` | `at`, `text`, `size` (mm on paper) |

## Assemblies

An assembly has `kind` (`wall`, `floor`, `roof`, `ceiling` or `foundation`), `thickness`, `color` and flags (`masonry`, `hasDpc`, `hasDpm`, `roofCovering`, `rValue`). It also has a `components` list. Each component has a `kind`:

- `masonry`
- `layer`
- `cover`
- `linear`
- `members`
- `count`
- `lintel`

The parameters for each kind are described in [Calculation methods](calculations.md).

## Compatibility

When a file is opened, missing fields get defaults and standard library items missing from older files are added. Openings whose wall no longer exists are dropped. A file saved by a newer version of ErfZero (a higher `version`) is refused with a clear message instead of being misread.
