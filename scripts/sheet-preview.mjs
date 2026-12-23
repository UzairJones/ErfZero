// Dev helper: render each drawing sheet of the sample house to PNG for visual checking.
import { _electron as electron } from '@playwright/test';
import path from 'node:path';
import fs from 'node:fs';
const root = process.argv[2];
const out = process.argv[3];
fs.mkdirSync(out, { recursive: true });
const userData = path.join(out, 'profile-sheets');
fs.rmSync(userData, { recursive: true, force: true });
const app = await electron.launch({ args: [root], cwd: root, env: { ...process.env, ERFZERO_USER_DATA: userData, ERFZERO_TEST: '1' } });
const win = await app.firstWindow();
await win.waitForSelector('[data-testid="editor2d"]');
await win.click('[data-tab="plans"]');
await win.waitForSelector('.sheet-list li');
const n = await win.locator('.sheet-list li').count();
const svgs = [];
for (let i = 0; i < n; i++) {
  await win.locator('.sheet-list li').nth(i).click();
  await win.waitForTimeout(400);
  svgs.push(await win.locator('.sheet-frame div').innerHTML());
}
for (let i = 0; i < svgs.length; i++) {
  const f = path.join(out, `sheet-${i + 1}.html`);
  fs.writeFileSync(f, '<html><body style="margin:0;overflow:hidden">' + svgs[i].replace('width="841mm" height="594mm"', 'width="1400" height="989"') + '</body></html>');
  // render in a hidden Electron window (no extra browser download needed)
  const png = await app.evaluate(async ({ BrowserWindow }, file) => {
    const w = new BrowserWindow({ show: false, width: 1400, height: 989, useContentSize: true, webPreferences: { javascript: false } });
    await w.loadFile(file);
    await new Promise((r) => setTimeout(r, 300));
    const img = await w.webContents.capturePage();
    w.destroy();
    return img.toPNG().toString('base64');
  }, f);
  fs.writeFileSync(path.join(out, `sheet-${i + 1}.png`), Buffer.from(png, 'base64'));
}
await app.close();
console.log('sheets', svgs.length);
