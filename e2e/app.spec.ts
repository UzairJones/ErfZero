// End-to-end: draw a small building, check quantities and plan checks, export every format.
import { test, expect, _electron as electron, type ElectronApplication, type Page } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createBlankProject, serializeProject } from '../src/model/project';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let app: ElectronApplication;
let win: Page;
let tmp: string;
const errors: string[] = [];

/** Make native save/open dialogs return files in the temp folder. */
async function stubDialogs(name: string, openPath?: string) {
  await app.evaluate(({ dialog }, args) => {
    dialog.showSaveDialog = (async (...a: unknown[]) => {
      const opts = (a.length > 1 ? a[1] : a[0]) as { defaultPath?: string };
      const base = (opts.defaultPath ?? 'out').split(/[\\/]/).pop()!;
      return { canceled: false, filePath: `${args.dir}\\${args.name || base}` };
    }) as typeof dialog.showSaveDialog;
    if (args.openPath) {
      dialog.showOpenDialog = (async () => ({ canceled: false, filePaths: [args.openPath] })) as typeof dialog.showOpenDialog;
    }
  }, { dir: tmp, name, openPath });
}

test.beforeAll(async () => {
  tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'erfzero-e2e-'));
  app = await electron.launch({ args: [root], cwd: root, env: { ...process.env, ERFZERO_USER_DATA: path.join(tmp, 'profile') } });
  win = await app.firstWindow();
  win.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  win.on('pageerror', (e) => errors.push(e.message));
  await win.waitForSelector('[data-testid="editor2d"]');
});

test.afterAll(async () => {
  // answer "Don't save" if the last test left unsaved changes, so closing never waits on the dialog
  await app?.evaluate(({ dialog }) => { dialog.showMessageBoxSync = (() => 1) as typeof dialog.showMessageBoxSync; }).catch(() => {});
  await app?.close();
});

test('first run opens the sample house without errors', async () => {
  await expect(win.locator('.props-panel')).toContainText('Sample 3-bedroom house');
  await expect(win.locator('.status-bar')).toContainText('GFA 131.3');
  expect(errors).toEqual([]);
});

test('draw a 6 × 4 m building with typed lengths, add room, openings, slab and roof', async () => {
  await win.click('[data-tab="design"]');
  await win.click('[title^="New"]');
  await win.click('[data-template="blank"]');
  await win.click('[data-testid="create-project"]');
  // an unsaved sample asks for confirmation first
  const confirm = win.locator('.modal .btn.primary', { hasText: 'Continue' });
  if (await confirm.isVisible().catch(() => false)) await confirm.click();
  await expect(win.locator('.overview h2')).toContainText('Untitled project');
  await win.waitForTimeout(500); // let the plan view re-fit to the new project before clicking

  const box = (await win.locator('[data-testid="editor2d"] svg').boundingBox())!;
  const cx = box.x + box.width / 2;
  const cy = box.y + box.height / 2;
  await win.keyboard.press('F8'); // ortho on: typed lengths follow 90° directions
  await win.keyboard.press('w');
  await win.mouse.click(cx - 100, cy - 60);
  // each length follows the direction from the last point towards the mouse (ortho on)
  for (const [dx, dy, len] of [[0, 0, '6000'], [120, 100, '4000'], [-50, 90, '6000'], [-105, -40, '4000']] as const) {
    if (dx || dy) await win.mouse.move(cx + dx, cy + dy);
    await win.keyboard.type(len);
    await win.keyboard.press('Enter');
  }
  await win.keyboard.press('Escape');
  await win.keyboard.press('F8');
  await win.keyboard.press('f');
  await win.waitForTimeout(300);
  await expect(win.locator('.status-bar')).toContainText('GFA 26.4');

  // room in the middle (auto-detected from the walls)
  const b2 = (await win.locator('[data-testid="editor2d"] svg').boundingBox())!;
  const mx = b2.x + b2.width / 2;
  const my = b2.y + b2.height / 2;
  await win.keyboard.press('r');
  await win.mouse.click(mx, my);
  await expect(win.locator('.props-panel')).toContainText('21.75 m²');

  // floor slab and roof fitted to the building
  await win.keyboard.press('s');
  await win.mouse.click(mx + 20, my + 20);
  await expect(win.locator('.props-header h2')).toHaveText('Floor slab');
  await win.keyboard.press('o');
  await win.mouse.click(mx - 20, my - 20);
  await expect(win.locator('.props-header h2')).toHaveText('Roof');

  // a window on the top wall and a door on the bottom wall: walls are 4 m apart on screen
  const wallPx = (await win.locator('polygon.wall-stroke').first().boundingBox())!;
  void wallPx;
  const walls = win.locator('polygon.wall-fill');
  expect(await walls.count()).toBe(4);
  const top = (await walls.nth(0).boundingBox())!;
  await win.keyboard.press('n');
  await win.mouse.click(top.x + top.width / 2, top.y + top.height / 2);
  await expect(win.locator('.props-header h2')).toHaveText('Window');
  const bottom = (await walls.nth(2).boundingBox())!;
  await win.keyboard.press('d');
  await win.mouse.click(bottom.x + bottom.width * 0.3, bottom.y + bottom.height / 2);
  await expect(win.locator('.props-header h2')).toHaveText('Door');

  // undo / redo the door
  await win.keyboard.press('Escape');
  await win.keyboard.press('v');
  await win.keyboard.press('Control+z');
  await expect(win.locator('.door-leaf')).toHaveCount(0);
  await win.keyboard.press('Control+y');
  await expect(win.locator('.door-leaf')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('3D view renders the model', async () => {
  await win.keyboard.press('2');
  const canvas = win.locator('[data-testid="viewer3d-canvas"]');
  await expect(canvas).toBeVisible();
  await expect(win.locator('.viewer3d-stats')).toContainText('draws');
  await win.keyboard.press('1');
});

test('quantities, costs and plan checks are produced', async () => {
  await win.click('[data-tab="boq"]');
  const total = await win.locator('[data-testid="boq-total"]').innerText();
  expect(Number(total.replace(/[^\d]/g, ''))).toBeGreaterThan(50000);
  await expect(win.locator('[data-testid="boq-table"]')).toContainText('Clay stock brick');
  await expect(win.locator('[data-testid="boq-table"]')).toContainText('Cement');
  await win.click('[data-tab="compliance"]');
  await expect(win.locator('.rule').first()).toBeVisible();
  // a 6 × 4 m room with one 1.2 m window: lighting should pass (1.22 m² vs 2.2 m² needed fails) -> a real finding
  await win.click('button:has-text("All checks")');
  await expect(win.locator('[data-rule="O-01"]')).toBeVisible();
  // switch to imperial and back
  await win.click('.topbar .seg button:has-text("ft")');
  await win.click('[data-tab="design"]');
  await expect(win.locator('.status-bar')).toContainText('ft²');
  await win.click('.topbar .seg button:has-text("m")');
});

test('a second storey offers bigger footings in one click, and a third asks for an engineer', async () => {
  await win.click('[data-tab="project"]');
  const advice = win.locator('[data-testid="footing-advice"]');
  await expect(advice).toHaveCount(0);

  // the offer appears with the new level and changes all four walls; one undo puts them back
  await win.click('button:has-text("Add level")');
  await expect(advice).toContainText('4 load-bearing walls on the ground floor need at least 700 × 250 mm footings');
  await advice.locator('button', { hasText: 'Upgrade footings to 700 × 250 mm' }).click();
  await expect(win.locator('.toast', { hasText: '4 load-bearing walls now on 700 × 250 mm footings' })).toBeVisible();
  await expect(advice).toHaveCount(0);
  await win.keyboard.press('Control+z');
  await expect(advice).toBeVisible();

  // the same button on the plan check, once the storey is drawn
  await win.click('button:has-text("Copy walls from below")');
  await win.click('[data-tab="compliance"]');
  const rule = win.locator('[data-rule="H-02"]');
  await expect(rule).toContainText('4 load-bearing wall(s) sit on 600 × 200 mm footings');
  await rule.locator('[data-testid="footing-upgrade"]').click();
  await win.click('button:has-text("All checks")');
  await expect(rule).toContainText('Pass');
  await expect(rule.locator('[data-testid="footing-upgrade"]')).toHaveCount(0);

  // three storeys: no upgrade, an engineer's design
  await win.click('[data-tab="project"]');
  await win.click('button:has-text("Add level")');
  await expect(advice).toContainText('An engineer must design the foundations');
  await expect(advice.locator('button')).toHaveCount(0);
  await win.locator('button:has-text("Copy walls from below")').first().click();
  await win.click('[data-tab="compliance"]');
  await expect(rule).toContainText('The building has 3 storeys');
  await expect(rule.locator('[data-testid="footing-upgrade"]')).toHaveCount(0);

  // back to the single-storey building for the tests that follow
  for (let i = 0; i < 5; i++) await win.keyboard.press('Control+z');
  await win.click('[data-tab="project"]');
  await expect(advice).toHaveCount(0);
  await expect(win.locator('button:has-text("Copy walls from below")')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a sheet on screen has the lines of the sheet that is printed', async () => {
  await win.click('[data-tab="plans"]');
  for (const sheet of ['Ground floor plan', 'Roof plan']) {
    await win.locator('.sheet-list .link-row', { hasText: sheet }).click({ timeout: 5000 });
    await expect(win.locator('.sheet-frame .view-title')).toHaveText(sheet.toUpperCase());
    // the editor's rules for the same class names (.dim, .roof…) would leave these lines a hundredth as thick
    const lines = await win.locator('.sheet-frame [stroke-width]').evaluateAll((els) => els.map((el) => {
      const style = getComputedStyle(el), numbers = (t: string | null) => (t ?? '').split(/[ ,]+/).map(parseFloat).filter((n) => !isNaN(n));
      return { cls: el.getAttribute('class'), set: [el.getAttribute('stroke-width'), el.getAttribute('stroke-dasharray')].flatMap(numbers), seen: [style.strokeWidth, style.strokeDasharray].flatMap(numbers) };
    }));
    expect(lines.length).toBeGreaterThan(15);
    expect(lines.filter((l) => l.seen.length !== l.set.length || l.set.some((n, i) => Math.abs(n - l.seen[i]) > 0.06))).toEqual([]);
  }
});

test('save, reopen and export all formats', async () => {
  await stubDialogs('e2e-project.erf');
  await win.keyboard.press('Control+s');
  const projectFile = path.join(tmp, 'e2e-project.erf');
  await expect.poll(() => fs.existsSync(projectFile)).toBe(true);
  const saved = JSON.parse(fs.readFileSync(projectFile, 'utf8'));
  expect(saved.format).toBe('erfzero');
  expect(Object.values(saved.elements).filter((e: any) => e.type === 'wall')).toHaveLength(4);

  await win.click('[data-tab="plans"]');
  await stubDialogs('plans.pdf');
  await win.click('[data-testid="export-pdf"]');
  await expect.poll(() => fs.existsSync(path.join(tmp, 'plans.pdf')) && fs.statSync(path.join(tmp, 'plans.pdf')).size, { timeout: 60000 }).toBeGreaterThan(20000);
  const pdf = fs.readFileSync(path.join(tmp, 'plans.pdf'));
  expect(pdf.subarray(0, 4).toString()).toBe('%PDF');

  await stubDialogs('plan.dxf');
  await win.click('button:has-text("DXF (active level)")');
  await expect.poll(() => fs.existsSync(path.join(tmp, 'plan.dxf'))).toBe(true);
  const dxf = fs.readFileSync(path.join(tmp, 'plan.dxf'), 'utf8');
  expect(dxf).toContain('A-WALL');
  expect(dxf.trim().endsWith('EOF')).toBe(true);

  await stubDialogs('model.glb');
  await win.click('button:has-text("3D model (GLB)")');
  await expect.poll(() => fs.existsSync(path.join(tmp, 'model.glb'))).toBe(true);
  expect(fs.readFileSync(path.join(tmp, 'model.glb')).subarray(0, 4).toString()).toBe('glTF');

  await stubDialogs('boq.csv');
  await win.click('button:has-text("BOQ (CSV)")');
  await expect.poll(() => fs.existsSync(path.join(tmp, 'boq.csv'))).toBe(true);
  expect(fs.readFileSync(path.join(tmp, 'boq.csv'), 'utf8')).toContain('Total');

  await stubDialogs('report.pdf');
  await win.click('button:has-text("Compliance report")');
  await expect.poll(() => fs.existsSync(path.join(tmp, 'report.pdf')) && fs.statSync(path.join(tmp, 'report.pdf')).size, { timeout: 60000 }).toBeGreaterThan(5000);

  // reopen the saved project: 3D shows all of it, without the section cut and level filter set before
  await win.click('[data-tab="design"]');
  await win.keyboard.press('2');
  const cut = win.locator('.viewer3d-tools .slider');
  const levels = win.locator('.viewer3d-tools select');
  await cut.locator('input').fill('1.5');
  await levels.selectOption('active');
  await expect(cut).toContainText('1.5 m');
  await stubDialogs('', projectFile);
  await win.click('[title^="Open"]');
  await expect(win.locator('.toast', { hasText: 'Opened' })).toBeVisible();
  await expect(cut).toContainText('off');
  await expect(levels).toHaveValue('all');
  await expect(win.locator('.status-bar')).toContainText('GFA 26.4');
  expect(errors).toEqual([]);
});

test('a project double-clicked before the first start opens instead of the sample house', async () => {
  const good = path.join(tmp, 'From a friend.erf');
  const damaged = path.join(tmp, 'Damaged.erf');
  fs.writeFileSync(good, serializeProject(createBlankProject('From a friend')));
  fs.writeFileSync(damaged, '{ "format": "erfzero", ');
  /** Start with this profile, and the file Windows passes on a double-click; gives the project and the messages shown. */
  const start = async (profile: string, file?: string) => {
    const a = await electron.launch({ args: [root, ...(file ? [file] : [])], cwd: root, env: { ...process.env, ERFZERO_USER_DATA: path.join(tmp, profile) } });
    try {
      const w = await a.firstWindow();
      await expect(w.locator('.toast').first()).toBeVisible();
      await w.waitForTimeout(700); // time for the sample house to take over, if it is going to
      return { project: await w.locator('.overview h2').innerText(), messages: (await w.locator('.toast').allInnerTexts()).join(' | ') };
    } finally {
      await a.close();
    }
  };
  expect(await start('first-a', good)).toEqual({ project: 'From a friend', messages: 'Opened From a friend' });
  // the welcome is not lost: it comes with the first start without a file
  expect((await start('first-a')).project).toBe('Sample 3-bedroom house');
  // a file that cannot be opened says so and leaves the sample house to look at
  const bad = await start('first-b', damaged);
  expect(bad.project).toBe('Sample 3-bedroom house');
  expect(bad.messages).toContain('Could not open the file');
});
