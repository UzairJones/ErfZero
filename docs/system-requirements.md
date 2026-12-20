<!-- order: 2 -->
# System requirements

ErfZero is a Windows desktop application (Electron with WebGL 2 for 3D). It works offline. It only goes online if you press **Update from ECB** for exchange rates.

## Requirements

| | Minimum | Recommended |
| --- | --- | --- |
| Operating system | Windows 10 64-bit | Windows 11 64-bit |
| Processor | Dual-core 64-bit, 2 GHz (e.g. Intel Core i3 6th gen) | Quad-core, 8 threads (e.g. Intel Core i5 11th gen or AMD Ryzen 5) |
| Memory (RAM) | 4 GB (close other programs) | 8 GB or more |
| Graphics | WebGL 2 capable GPU with a current driver (Intel HD Graphics 520 or newer) | Intel Iris Xe, AMD Radeon Vega or any dedicated GPU |
| Screen | 1366 × 768 | 1920 × 1080 |
| Disk space | 400 MB for the program, plus your projects (a house is about 0.1–0.5 MB) | 1 GB free |
| Pointing device | Mouse or touchpad | Mouse with a scroll wheel (zoom, middle-button pan) |
| Internet | Not needed | Optional, for exchange-rate updates |

Use **Help › System check** in the app to compare your computer with these figures. It also shows how much memory ErfZero is using.

## Measured on a Dell Latitude 5320

These figures were measured on 20 December 2026 on the reference laptop, using the packaged app (`ErfZero.exe`) and `scripts/perf.mjs`. Where two runs differed, both values are shown.

- Intel Core i5-1145G7 (4 cores, 8 threads)
- 16 GB RAM
- Intel Iris Xe graphics
- 1920 × 1080 display
- Windows 11 Pro 26200

| Measurement | Result |
| --- | --- |
| Start-up to a drawn plan (sample house) | 0.8–1.4 s (slower on the very first start) |
| Memory after start-up (all ErfZero processes) | 410–420 MB |
| Memory with a 1 140-element model open in 3D | about 800 MB |
| CPU while idle, 2D view | 0 % |
| CPU while idle, 3D view | 0.3–0.4 % |
| Quantities and costs, sample house (95 elements) | 1.5–2.3 ms |
| Plan checks, sample house | under 1 ms |
| Quantities and costs, 12 houses (1 140 elements) | 20–21 ms |
| Plan checks, 12 houses | 10–11 ms |
| 2D redraw after loading the 12-house model | 83–90 ms |
| 3D frame while orbiting the 12-house model (2 319 draw calls, 44 k triangles) | about 13.6 ms median, 18–21 ms 95th percentile (about 70 frames per second) |

ErfZero runs comfortably on this class of laptop. The 3D view only draws when the camera or the model changes, so it uses no GPU or battery while you read, edit in 2D or work in the other tabs.

## Getting the best performance

- **Settings › Performance › 3D quality** has three choices:
  - **Balanced** (default): antialiasing, no shadows, slightly reduced resolution. Best for integrated graphics.
  - **High**: adds sun shadows and full resolution.
  - **Battery saver**: lowers resolution, turns off antialiasing and asks Windows for the low-power GPU.
- On laptops with two GPUs, choose the high-performance GPU for ErfZero under **Windows Settings › System › Display › Graphics**. Laptops with only Iris Xe don't need this.
- For very large projects (shopping centres, school campuses), use **Active level only** in the 3D toolbar, or hide the roof.
- Keep the graphics driver current. Most 3D problems come from very old Intel drivers (see [Troubleshooting](reference/troubleshooting.md)).

## Project sizes

ErfZero is designed for single buildings and small complexes. Everything stays responsive up to a few thousand elements (walls, openings, rooms, fixtures and pipes). Above that, split the work into separate project files, for example one per building on a campus.
