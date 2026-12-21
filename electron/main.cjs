// ErfZero - Electron main process.
// The renderer is sandboxed (contextIsolation, no Node). It reaches the file system only through the
// narrow IPC API below, and may only write to files the user picked in a dialog (or opened) this session.
'use strict';

const { app, BrowserWindow, Menu, dialog, ipcMain, shell, net, session, nativeTheme, protocol } = require('electron');
const path = require('node:path');
const fs = require('node:fs');
const os = require('node:os');
const { pathToFileURL, fileURLToPath } = require('node:url');

// The development server URL is honoured only when running from a checkout: an installed app must
// never load (and hand the file bridge to) a page named in an environment variable.
const isDev = !!process.env.ERFZERO_DEV_URL && !app.isPackaged;
// The app's page is served from app://erfzero/ (out of dist/, inside app.asar), not from file://, so
// file:// pages need no extra privileges (the GrantFileProtocolExtraPrivileges fuse is off).
const DIST = path.join(__dirname, '..', 'dist');
const APP_ORIGIN = 'app://erfzero';
/** The page the main window shows; IPC is accepted only from it. */
const APP_PAGE = `${APP_ORIGIN}/index.html`;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.woff': 'font/woff', '.txt': 'text/plain; charset=utf-8', '.md': 'text/markdown; charset=utf-8',
  '.wasm': 'application/wasm',
};
protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } }]);

function serveApp() {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url);
    if (url.host !== 'erfzero') return new Response('Not found', { status: 404 });
    const rel = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.resolve(DIST, rel);
    // only files inside dist/
    if (file !== DIST && !file.startsWith(DIST + path.sep)) return new Response('Not found', { status: 404 });
    try {
      const data = await fs.promises.readFile(file);
      return new Response(data, { headers: { 'content-type': MIME[path.extname(file).toLowerCase()] || 'application/octet-stream' } });
    } catch {
      return new Response('Not found', { status: 404 });
    }
  });
}

// Optional separate profile folder (used by automated tests and portable installs).
if (process.env.ERFZERO_USER_DATA) app.setPath('userData', path.resolve(process.env.ERFZERO_USER_DATA));
// Projects save as .erf (brand: "every home saves as an .erf"); .erfz files from earlier versions still open.
const PROJECT_EXT = 'erf';
const PROJECT_EXTS = ['erf', 'erfz'];
const MAX_PROJECT_BYTES = 200 * 1024 * 1024;

/** @type {BrowserWindow | null} */
let mainWindow = null;
let dirty = false;
let forceClose = false;
/** Paths the renderer may write to: chosen in a save dialog or opened this session. */
const approvedPaths = new Set();
let pendingOpenPath = null;

// ---------------------------------------------------------------------------
// Small JSON store in userData
// ---------------------------------------------------------------------------
const STORE_KEYS = new Set(['prefs', 'library', 'recent', 'window']);

function storePath(key) {
  return path.join(app.getPath('userData'), `${key}.json`);
}

function storeGet(key, fallback) {
  try {
    return JSON.parse(fs.readFileSync(storePath(key), 'utf8'));
  } catch {
    return fallback;
  }
}

function storeSet(key, value) {
  const file = storePath(key);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(value, null, 1), 'utf8');
  fs.renameSync(tmp, file);
}

function addRecent(file) {
  const list = storeGet('recent', []).filter((p) => p !== file);
  list.unshift(file);
  storeSet('recent', list.slice(0, 10));
  buildMenu();
}

function writeFileAtomic(file, data) {
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

/** The crash-recovery copy written while there are unsaved changes. */
function autosavePath() {
  return path.join(app.getPath('userData'), `autosave.${PROJECT_EXT}`);
}

function readProject(file) {
  const stat = fs.statSync(file);
  if (stat.size > MAX_PROJECT_BYTES) throw new Error('The file is too large to be an ErfZero project.');
  return fs.readFileSync(file, 'utf8');
}

// ---------------------------------------------------------------------------
// Window
// ---------------------------------------------------------------------------
function createWindow() {
  const saved = storeGet('window', { width: 1440, height: 900, maximized: false });
  mainWindow = new BrowserWindow({
    width: Math.max(1100, saved.width || 1440),
    height: Math.max(700, saved.height || 900),
    x: saved.x,
    y: saved.y,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    title: 'ErfZero',
    backgroundColor: nativeTheme.shouldUseDarkColors ? '#0a0a0a' : '#faf8f4', // brand night black / plaster
    icon: path.join(__dirname, '..', 'build', 'icon.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: true,
    },
  });
  if (saved.maximized) mainWindow.maximize();

  mainWindow.once('ready-to-show', () => mainWindow && mainWindow.show());

  if (isDev) mainWindow.loadURL(process.env.ERFZERO_DEV_URL);
  else mainWindow.loadURL(process.env.ERFZERO_TEST === '1' ? `${APP_PAGE}?test=1` : APP_PAGE);

  mainWindow.webContents.on('did-finish-load', () => {
    if (pendingOpenPath) {
      openPathInRenderer(pendingOpenPath);
      pendingOpenPath = null;
    }
  });

  const saveBounds = () => {
    if (!mainWindow || mainWindow.isMinimized()) return;
    const maximized = mainWindow.isMaximized();
    const b = maximized ? storeGet('window', {}) : mainWindow.getBounds();
    storeSet('window', { ...b, maximized });
  };
  mainWindow.on('resized', saveBounds);
  mainWindow.on('moved', saveBounds);
  mainWindow.on('maximize', saveBounds);
  mainWindow.on('unmaximize', saveBounds);

  mainWindow.on('close', (e) => {
    if (forceClose || !dirty) return;
    e.preventDefault();
    const choice = dialog.showMessageBoxSync(mainWindow, {
      type: 'question',
      buttons: ['Save', "Don't save", 'Cancel'],
      defaultId: 0,
      cancelId: 2,
      title: 'Unsaved changes',
      message: 'Save changes to this project before closing?',
    });
    if (choice === 0) mainWindow.webContents.send('menu', 'save-and-close');
    else if (choice === 1) {
      // the user threw these changes away: don't offer them back as "unsaved work" next time
      fs.rm(autosavePath(), { force: true }, () => {
        forceClose = true;
        if (mainWindow) mainWindow.close();
      });
    }
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function send(command) {
  if (mainWindow) mainWindow.webContents.send('menu', command);
}

function openPathInRenderer(file) {
  try {
    const content = readProject(file);
    approvedPaths.add(file);
    addRecent(file);
    mainWindow.webContents.send('open-file', { path: file, content });
  } catch (err) {
    dialog.showErrorBox('Could not open file', String(err.message || err));
  }
}

// ---------------------------------------------------------------------------
// Menu (accelerators are labels only; the renderer handles the keys so text fields keep working)
// ---------------------------------------------------------------------------
function item(label, command, accelerator) {
  return { label, accelerator, registerAccelerator: false, click: () => send(command) };
}

function buildMenu() {
  const recent = storeGet('recent', []);
  const template = [
    {
      label: '&File',
      submenu: [
        item('New project…', 'new', 'Ctrl+N'),
        item('Open…', 'open', 'Ctrl+O'),
        {
          label: 'Open recent',
          submenu: recent.length
            ? [
                ...recent.map((file) => ({
                  label: file,
                  click: () => {
                    if (fs.existsSync(file)) openPathInRenderer(file);
                    else dialog.showErrorBox('File not found', file);
                  },
                })),
                { type: 'separator' },
                { label: 'Clear list', click: () => { storeSet('recent', []); buildMenu(); } },
              ]
            : [{ label: '(none)', enabled: false }],
        },
        { type: 'separator' },
        item('Save', 'save', 'Ctrl+S'),
        item('Save as…', 'save-as', 'Ctrl+Shift+S'),
        { type: 'separator' },
        item('Export plans (PDF)…', 'export-pdf', 'Ctrl+P'),
        item('Export plan drawing (DXF)…', 'export-dxf'),
        item('Export bill of quantities (CSV)…', 'export-csv'),
        item('Export 3D model (GLB)…', 'export-glb'),
        { type: 'separator' },
        item('Project details…', 'project-details'),
        item('Settings…', 'settings', 'Ctrl+,'),
        { type: 'separator' },
        { label: 'Exit', role: 'quit' },
      ],
    },
    {
      label: '&Edit',
      submenu: [
        item('Undo', 'undo', 'Ctrl+Z'),
        item('Redo', 'redo', 'Ctrl+Y'),
        { type: 'separator' },
        item('Copy', 'copy', 'Ctrl+C'),
        item('Paste', 'paste', 'Ctrl+V'),
        item('Duplicate', 'duplicate', 'Ctrl+D'),
        item('Delete', 'delete', 'Delete'),
        item('Select all', 'select-all', 'Ctrl+A'),
      ],
    },
    {
      label: '&View',
      submenu: [
        item('2D plan', 'view-2d', '1'),
        item('3D model', 'view-3d', '2'),
        item('Split view', 'view-split', '3'),
        { type: 'separator' },
        item('Zoom to fit', 'zoom-fit', 'F'),
        item('Toggle grid', 'toggle-grid', 'G'),
        { type: 'separator' },
        item('Toggle dark mode', 'toggle-theme'),
        { label: 'Full screen', role: 'togglefullscreen' },
        { type: 'separator' },
        { label: 'Developer tools', role: 'toggleDevTools', accelerator: 'Ctrl+Shift+I' },
      ],
    },
    {
      label: '&Help',
      submenu: [
        item('Guides', 'help-guides', 'F1'),
        item('Keyboard shortcuts', 'help-shortcuts'),
        item('System check', 'help-system'),
        { type: 'separator' },
        item('About ErfZero', 'help-about'),
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ---------------------------------------------------------------------------
// IPC
// ---------------------------------------------------------------------------
function samePage(a, b) {
  const norm = (u) => {
    const x = decodeURIComponent(u.split(/[?#]/)[0]);
    return process.platform === 'win32' ? x.toLowerCase() : x;
  };
  return norm(a) === norm(b);
}

function assertSender(event) {
  if (!mainWindow || event.sender !== mainWindow.webContents) throw new Error('Unexpected sender');
  // the right window must also be showing ErfZero's own page (not something it was made to load)
  const url = (event.senderFrame && event.senderFrame.url) || '';
  const own = isDev ? url.startsWith(new URL(process.env.ERFZERO_DEV_URL).origin) : samePage(url, APP_PAGE);
  if (!own) throw new Error('Unexpected sender');
}

const projectFilters = [{ name: 'ErfZero project', extensions: PROJECT_EXTS }];

function handle(channel, fn) {
  ipcMain.handle(channel, async (event, ...args) => {
    assertSender(event);
    return fn(...args);
  });
}

function registerIpc() {
  handle('project:open', async () => {
    const r = await dialog.showOpenDialog(mainWindow, { title: 'Open project', filters: projectFilters, properties: ['openFile'] });
    if (r.canceled || !r.filePaths[0]) return null;
    const file = r.filePaths[0];
    const content = readProject(file);
    approvedPaths.add(file);
    addRecent(file);
    return { path: file, content };
  });

  handle('project:save', async (file, content) => {
    if (typeof content !== 'string') throw new Error('Invalid content');
    if (!file || !approvedPaths.has(file)) throw new Error('Choose where to save the project first.');
    writeFileAtomic(file, content);
    addRecent(file);
    return file;
  });

  handle('project:saveAs', async (content, defaultName) => {
    if (typeof content !== 'string') throw new Error('Invalid content');
    const r = await dialog.showSaveDialog(mainWindow, {
      title: 'Save project',
      defaultPath: path.join(app.getPath('documents'), `${sanitize(defaultName || 'Project')}.${PROJECT_EXT}`),
      filters: projectFilters,
    });
    if (r.canceled || !r.filePath) return null;
    writeFileAtomic(r.filePath, content);
    approvedPaths.add(r.filePath);
    addRecent(r.filePath);
    return r.filePath;
  });

  handle('file:export', async (opts) => {
    const { defaultName, filters, data, encoding } = opts || {};
    if (typeof data !== 'string') throw new Error('Invalid data');
    const r = await dialog.showSaveDialog(mainWindow, {
      title: 'Export',
      defaultPath: path.join(app.getPath('documents'), sanitize(defaultName || 'export')),
      filters: Array.isArray(filters) ? filters : undefined,
    });
    if (r.canceled || !r.filePath) return null;
    writeFileAtomic(r.filePath, encoding === 'base64' ? Buffer.from(data, 'base64') : data);
    return r.filePath;
  });

  handle('pdf:export', async (opts) => {
    const { html, defaultName } = opts || {};
    if (typeof html !== 'string') throw new Error('Invalid document');
    const r = await dialog.showSaveDialog(mainWindow, {
      title: 'Export PDF',
      defaultPath: path.join(app.getPath('documents'), `${sanitize(defaultName || 'Plans')}.pdf`),
      filters: [{ name: 'PDF', extensions: ['pdf'] }],
    });
    if (r.canceled || !r.filePath) return null;
    const pdf = await renderPdf(html);
    writeFileAtomic(r.filePath, pdf);
    return r.filePath;
  });

  handle('recent:list', async () => storeGet('recent', []));
  handle('recent:open', async (file) => {
    const list = storeGet('recent', []);
    if (!list.includes(file)) throw new Error('Not a recent file');
    const content = readProject(file);
    approvedPaths.add(file);
    addRecent(file);
    return { path: file, content };
  });

  handle('store:get', async (key) => {
    if (!STORE_KEYS.has(key) || key === 'recent' || key === 'window') throw new Error('Unknown key');
    return storeGet(key, null);
  });
  handle('store:set', async (key, value) => {
    if (!STORE_KEYS.has(key) || key === 'recent' || key === 'window') throw new Error('Unknown key');
    storeSet(key, value);
    return true;
  });

  handle('autosave:write', async (content) => {
    if (typeof content !== 'string') return false;
    writeFileAtomic(autosavePath(), content);
    return true;
  });
  handle('autosave:read', async () => {
    try {
      const stat = fs.statSync(autosavePath());
      return { content: fs.readFileSync(autosavePath(), 'utf8'), savedAt: stat.mtime.toISOString() };
    } catch {
      return null;
    }
  });
  handle('autosave:clear', async () => {
    try {
      fs.unlinkSync(autosavePath());
    } catch {
      /* nothing to clear */
    }
    return true;
  });

  handle('rates:ecb', async () => {
    const res = await net.fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml');
    if (!res.ok) throw new Error(`ECB returned ${res.status}`);
    const text = await res.text();
    return text.slice(0, 200000);
  });

  handle('app:info', async () => ({
    version: app.getVersion(),
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    platform: process.platform,
    arch: process.arch,
    osRelease: os.release(),
    cpuModel: (os.cpus()[0] || {}).model || 'unknown',
    cpuCount: os.cpus().length,
    totalMemGb: Math.round((os.totalmem() / 1024 ** 3) * 10) / 10,
    freeMemGb: Math.round((os.freemem() / 1024 ** 3) * 10) / 10,
    processMemMb: Math.round(process.memoryUsage().rss / 1024 ** 2),
    userData: app.getPath('userData'),
  }));

  handle('app:metrics', async () =>
    app.getAppMetrics().map((m) => ({ type: m.type, cpu: m.cpu.percentCPUUsage, memMb: Math.round(m.memory.workingSetSize / 1024) })),
  );

  handle('app:openExternal', async (url) => {
    if (typeof url !== 'string' || !/^https:\/\//i.test(url)) throw new Error('Only https links can be opened');
    await shell.openExternal(url);
    return true;
  });

  handle('window:setTitle', async (title) => {
    if (mainWindow && typeof title === 'string') mainWindow.setTitle(title.slice(0, 200));
    return true;
  });
  handle('window:setDirty', async (value) => {
    dirty = !!value;
    if (mainWindow) mainWindow.setDocumentEdited(dirty);
    return true;
  });
  handle('window:closeNow', async () => {
    forceClose = true;
    if (mainWindow) mainWindow.close();
    return true;
  });
}

function sanitize(name) {
  return String(name).replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').slice(0, 120);
}

// Printed documents are self-contained (inline SVG and styles, data: images, system fonts). The print
// window gets a policy that allows nothing else, and a session of its own that refuses every request
// except the document itself: no images or styles from the internet, no local files pulled in.
const PRINT_CSP = "default-src 'none'; img-src data:; style-src 'unsafe-inline'; font-src data:";
let printSession = null;
const printAllowed = new Set();

function getPrintSession() {
  if (printSession) return printSession;
  printSession = session.fromPartition('erfzero-print');
  printSession.webRequest.onBeforeRequest((details, cb) => {
    const ok = details.url.startsWith('data:') || (details.url.startsWith('file:') && printAllowed.has(fileKey(details.url)));
    cb({ cancel: !ok });
  });
  printSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  return printSession;
}

/** A file URL as a comparable key: Chromium and Node spell the same file differently. */
function fileKey(url) {
  try {
    const p = path.resolve(fileURLToPath(url.split(/[?#]/)[0]));
    return process.platform === 'win32' ? p.toLowerCase() : p;
  } catch {
    return '';
  }
}

function withPrintPolicy(html) {
  const meta = `<meta http-equiv="Content-Security-Policy" content="${PRINT_CSP}">`;
  return /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (h) => `${h}${meta}`) : `<!DOCTYPE html><html><head>${meta}</head><body>${html}</body></html>`;
}

async function renderPdf(html) {
  const tmp = path.join(app.getPath('temp'), `erfzero-print-${process.pid}-${Date.now()}.html`);
  fs.writeFileSync(tmp, withPrintPolicy(html), 'utf8');
  const url = pathToFileURL(tmp).href;
  printAllowed.add(fileKey(url));
  const win = new BrowserWindow({
    show: false,
    webPreferences: { sandbox: true, contextIsolation: true, javascript: false, nodeIntegration: false, session: getPrintSession() },
  });
  try {
    await win.loadFile(tmp);
    return await win.webContents.printToPDF({
      printBackground: true,
      preferCSSPageSize: true,
      margins: { top: 0, bottom: 0, left: 0, right: 0 },
    });
  } finally {
    win.destroy();
    printAllowed.delete(fileKey(url));
    fs.unlink(tmp, () => {});
  }
}

// ---------------------------------------------------------------------------
// App lifecycle
// ---------------------------------------------------------------------------
function projectArg(argv) {
  return argv.find((a) => typeof a === 'string' && PROJECT_EXTS.some((x) => a.toLowerCase().endsWith(`.${x}`)) && fs.existsSync(a)) || null;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv) => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
    const file = projectArg(argv);
    if (file) openPathInRenderer(file);
  });

  app.on('web-contents-created', (_e, contents) => {
    contents.setWindowOpenHandler(({ url }) => {
      if (/^https:\/\//i.test(url)) shell.openExternal(url);
      return { action: 'deny' };
    });
    contents.on('will-navigate', (ev, url) => {
      const current = contents.getURL();
      if (url !== current) ev.preventDefault();
    });
  });

  app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    serveApp();
    pendingOpenPath = projectArg(process.argv);
    registerIpc();
    buildMenu();
    createWindow();
  });

  app.on('window-all-closed', () => app.quit());
}
