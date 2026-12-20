// Performance check on this machine: start-up time, memory, CPU at idle, calculation and 3D timings.
// Usage: node scripts/perf.mjs [path-to-ErfZero.exe]   (defaults to the dev build via electron .)
import { _electron as electron } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const exe = process.argv[2];
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'erfzero-perf-'));
const env = { ...process.env, ERFZERO_USER_DATA: profile, ERFZERO_TEST: '1' };
const t0 = Date.now();
const app = exe ? await electron.launch({ executablePath: exe, env }) : await electron.launch({ args: [root], cwd: root, env });
const win = await app.firstWindow();
await win.waitForSelector('[data-testid="editor2d"]');
await win.waitForFunction(() => document.querySelectorAll('polygon.wall-fill').length > 0);
const startMs = Date.now() - t0;
const metrics = async () => app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({ type: m.type, cpu: m.cpu.percentCPUUsage, mem: m.memory.workingSetSize / 1024 })));
const memSum = (ms) => Math.round(ms.reduce((s, m) => s + m.mem, 0));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const r = {};
r.machine = { cpu: os.cpus()[0].model, threads: os.cpus().length, ramGb: Math.round(os.totalmem() / 1024 ** 3 * 10) / 10, os: `${os.type()} ${os.release()}` };
r.startToPlanMs = startMs;
await sleep(3000);
r.memAfterStartMb = memSum(await metrics());

// idle CPU over 10 s with the sample house open in 2D
await metrics();
await sleep(10000);
r.idleCpuPct2D = Math.round((await metrics()).reduce((s, m) => s + m.cpu, 0) * 10) / 10;

// calculation timings on the sample house and a 12-house stress model
const calc = await win.evaluate(() => {
  const z = window.__erfzero;
  const time = (fn, n = 5) => { const t = performance.now(); for (let i = 0; i < n; i++) fn(); return (performance.now() - t) / n; };
  const house = z.createFromTemplate('house');
  const big = structuredClone(house);
  big.elements = {};
  let k = 0;
  for (let gx = 0; gx < 4; gx++) for (let gy = 0; gy < 3; gy++) {
    const map = new Map();
    for (const e of Object.values(house.elements)) map.set(e.id, `${e.id}-${k}`);
    for (const e of Object.values(house.elements)) {
      const c = structuredClone(e); c.id = map.get(e.id);
      const dx = gx * 22000, dy = gy * 32000;
      const mv = (p) => ({ x: p.x + dx, y: p.y + dy });
      if (c.a) { c.a = mv(c.a); c.b = mv(c.b); }
      if (c.points) c.points = c.points.map(mv);
      if (c.center) c.center = mv(c.center);
      if (c.at) c.at = mv(c.at);
      if (c.wallId) c.wallId = map.get(c.wallId);
      big.elements[c.id] = c;
    }
    k++;
  }
  big.site.boundary = [{ x: 0, y: 0 }, { x: 88000, y: 0 }, { x: 88000, y: 96000 }, { x: 0, y: 96000 }];
  big.site.edgeKinds = ['street', 'side', 'rear', 'side'];
  const res = {
    houseElements: Object.keys(house.elements).length,
    houseBoqMs: time(() => z.computeBoq(house, z.computeTakeoff(house))),
    houseChecksMs: time(() => z.runCompliance(house)),
    bigElements: Object.keys(big.elements).length,
    bigBoqMs: time(() => z.computeBoq(big, z.computeTakeoff(big)), 2),
    bigChecksMs: time(() => z.runCompliance(big), 2),
  };
  window.__big = big;
  return res;
});
Object.assign(r, Object.fromEntries(Object.entries(calc).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 10) / 10 : v])));

// 2D redraw of the stress model
r.bigPlanRenderMs = await win.evaluate(async () => {
  const t = performance.now();
  window.__erfzero.getState().loadProject(window.__big, null);
  await new Promise((res) => requestAnimationFrame(() => requestAnimationFrame(res)));
  return Math.round(performance.now() - t);
});

// 3D: open, then orbit with the mouse and read the frame time
await win.keyboard.press('2');
await win.waitForSelector('.viewer3d-stats:has-text("draws")', { timeout: 30000 });
const box = await win.locator('.viewer3d-host').boundingBox();
const frameTimes = [];
for (let i = 0; i < 40; i++) {
  await win.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await win.mouse.down();
  await win.mouse.move(box.x + box.width / 2 + 30 + i, box.y + box.height / 2 + 5, { steps: 3 });
  await win.mouse.up();
  const txt = await win.locator('.viewer3d-stats').innerText();
  const m = txt.match(/([\d.]+) ms/);
  if (m) frameTimes.push(parseFloat(m[1]));
}
const stats = await win.locator('.viewer3d-stats').innerText();
frameTimes.sort((a, b) => a - b);
r.big3D = { stats, medianFrameMs: frameTimes[Math.floor(frameTimes.length / 2)], p95FrameMs: frameTimes[Math.floor(frameTimes.length * 0.95)] };
await sleep(2000);
r.memWithBig3DMb = memSum(await metrics());
await metrics();
await sleep(10000);
r.idleCpuPct3D = Math.round((await metrics()).reduce((s, m) => s + m.cpu, 0) * 10) / 10;
console.log(JSON.stringify(r, null, 2));
await app.close();
fs.rmSync(profile, { recursive: true, force: true });
