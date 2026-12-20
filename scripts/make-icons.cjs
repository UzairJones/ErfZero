// Generates build/icon.png, build/icon.ico and build/file-icon.ico from src/assets/logo.svg.
// Run with: npx electron scripts/make-icons.cjs   (uses Electron's renderer, no extra tools)
'use strict';
const { app, BrowserWindow } = require('electron');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const svg = fs.readFileSync(path.join(root, 'src', 'assets', 'logo.svg'), 'utf8');
const SIZES = [256, 128, 64, 48, 32, 24, 16];

function docIconSvg() {
  // project-file icon: a page with the ErfZero mark
  const inner = svg.replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="0 0 64 64">
    <path d="M10 2h32l14 14v46H10z" fill="#ffffff" stroke="#94a3b8" stroke-width="2"/>
    <path d="M42 2v14h14" fill="#e2e8f0" stroke="#94a3b8" stroke-width="2"/>
    <g transform="translate(16 24) scale(0.5)">${inner}</g>
  </svg>`;
}

async function render(win, markup, size) {
  const html = `<html><body style="margin:0;background:transparent;overflow:hidden">${markup.replace(/width="64" height="64"/, `width="${size}" height="${size}"`)}</body></html>`;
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
  for (const s of SIZES) appPngs.push({ size: s, data: await render(win, svg, s) });
  fs.writeFileSync(path.join(out, 'icon.png'), await render(win, svg, 512));
  fs.writeFileSync(path.join(out, 'icon.ico'), ico(appPngs));
  const docPngs = [];
  for (const s of SIZES) docPngs.push({ size: s, data: await render(win, docIconSvg(), s) });
  fs.writeFileSync(path.join(out, 'file-icon.ico'), ico(docPngs));
  console.log('icons written to', out);
  app.quit();
});
