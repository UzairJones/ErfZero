// Captures the screenshots used in docs/ from the built app (npm run build first).
// Usage: node scripts/docs-screenshots.mjs
import { _electron as electron } from '@playwright/test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'docs', 'images');
fs.mkdirSync(out, { recursive: true });
const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'erfzero-shots-'));
const app = await electron.launch({ args: [root], cwd: root, env: { ...process.env, ERFZERO_USER_DATA: profile, ERFZERO_TEST: '1' } });
const win = await app.firstWindow();
await app.evaluate(({ BrowserWindow }) => {
  const w = BrowserWindow.getAllWindows()[0];
  w.unmaximize();
  w.setContentSize(1600, 900);
  w.center();
});
await win.waitForSelector('[data-testid="editor2d"]');
await win.evaluate(() => window.__erfzero.getState().setPrefs({ theme: 'light' }));
await win.waitForTimeout(800);
const shot = async (name) => {
  await win.waitForTimeout(700);
  await win.screenshot({ path: path.join(out, `${name}.png`) });
  console.log('saved', name);
};
const dismissToasts = () => win.evaluate(() => window.__erfzero.setState({ toasts: [] }));

await dismissToasts();
await win.keyboard.press('f');
// select the living room
const living = await win.evaluate(() => Object.values(window.__erfzero.getState().project.elements).find((e) => e.type === 'room' && e.name === 'Living')?.id);
await win.evaluate((id) => window.__erfzero.getState().select([id]), living);
await shot('design-2d');

await win.evaluate(() => window.__erfzero.getState().select([]));
await win.keyboard.press('3');
await win.waitForSelector('.viewer3d-stats:has-text("draws")');
await shot('design-split');
await win.keyboard.press('1');

await win.click('[data-tab="materials"]');
await win.click('.item-list li:has-text("Clay stock brick")');
await shot('materials');

await win.click('[data-tab="assemblies"]');
await win.locator('.detail-pane').evaluate((el) => el.scrollTo(0, el.scrollHeight));
await shot('assemblies');

await win.click('[data-tab="boq"]');
await shot('boq');

await win.click('[data-tab="compliance"]');
await shot('plan-checks');

await win.click('[data-tab="plans"]');
await win.click('.sheet-list li:has-text("Ground floor plan")');
await win.waitForTimeout(1500);
await shot('plans');

await win.click('[data-tab="design"]');
await win.click('[title^="New"]');
await shot('new-project');
await win.keyboard.press('Escape');

// the night theme
await win.evaluate(() => window.__erfzero.getState().setPrefs({ theme: 'dark' }));
await win.keyboard.press('3');
await win.waitForSelector('.viewer3d-stats:has-text("draws")');
await shot('design-dark');
await win.evaluate(() => window.__erfzero.getState().setPrefs({ theme: 'light' }));

await app.close();
fs.rmSync(profile, { recursive: true, force: true });
