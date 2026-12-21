// Generates build/icon.png, build/icon.ico and build/file-icon.ico from the brand icons in src/assets
// (icon.svg and its small variant without fine detail, file-icon.svg and its small variant).
// Run with: npx electron scripts/make-icons.cjs   (uses Electron's renderer, no extra tools)
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const asset = (name) => fs.readFileSync(path.join(root, 'src', 'assets', name), 'utf8');
const SIZES = [256, 128, 64, 48, 32, 24, 16];

/** The brand board drops fine detail below 64 px; the file icon drops its label below 48 px. */
const appIcon = (size) => asset(size >= 64 ? 'icon.svg' : 'icon-small.svg');
const fileIcon = (size) => asset(size >= 48 ? 'file-icon.svg' : 'file-icon-small.svg');

async function render(win, svg, size) {
  const sized = svg.replace(/<svg([^>]*?)\swidth="[^"]*"\s+height="[^"]*"/, `<svg$1 width="${size}" height="${size}"`);
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${sized}</body></html>`;
  await win.setContentSize(size, size);
  await win.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
  await new Promise((r) => setTimeout(r, 150));
  const img = await win.webContents.capturePage({ x: 0, y: 0, width: size, height: size });
  return img.resize({ width: size, height: size, quality: 'best' }).toPNG();
}

function ico(pngs) {
  // ICO container with PNG-compressed images (supported since Windows Vista)
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(pngs.length, 4);
  const entries = [];
  let offset = 6 + 16 * pngs.length;
  for (const { size, data } of pngs) {
    const e = Buffer.alloc(16);
    e.writeUInt8(size >= 256 ? 0 : size, 0);
    e.writeUInt8(size >= 256 ? 0 : size, 1);
    e.writeUInt8(0, 2);
    e.writeUInt8(0, 3);
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(data.length, 8);
    e.writeUInt32LE(offset, 12);
    offset += data.length;
    entries.push(e);
  }
  return Buffer.concat([header, ...entries, ...pngs.map((p) => p.data)]);
}

app.whenReady().then(async () => {
  const win = new BrowserWindow({ show: false, frame: false, transparent: true, width: 256, height: 256, useContentSize: true, webPreferences: { offscreen: true } });
  const out = path.join(root, 'build');
  fs.mkdirSync(out, { recursive: true });
  const appPngs = [];
  for (const s of SIZES) appPngs.push({ size: s, data: await render(win, appIcon(s), s) });
  fs.writeFileSync(path.join(out, 'icon.png'), await render(win, appIcon(512), 512));
  fs.writeFileSync(path.join(out, 'icon.ico'), ico(appPngs));
  const docPngs = [];
  for (const s of SIZES) docPngs.push({ size: s, data: await render(win, fileIcon(s), s) });
  fs.writeFileSync(path.join(out, 'file-icon.ico'), ico(docPngs));
  fs.writeFileSync(path.join(out, 'file-icon.png'), await render(win, fileIcon(256), 256));
  console.log('icons written to', out);
  app.quit();
});
