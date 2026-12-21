// Typed access to the desktop bridge (window.erf), with browser fallbacks so the UI also runs in a
// plain browser (development and automated UI tests).

export interface OpenedFile {
  path: string;
  content: string;
}

export interface AppInfo {
  version: string;
  electron: string;
  chrome: string;
  node: string;
  platform: string;
  arch: string;
  osRelease: string;
  cpuModel: string;
  cpuCount: number;
  totalMemGb: number;
  freeMemGb: number;
  processMemMb: number;
  userData: string;
}

export interface ErfBridge {
  isDesktop: boolean;
  openProject(): Promise<OpenedFile | null>;
  saveProject(path: string, content: string): Promise<string>;
  saveProjectAs(content: string, defaultName: string): Promise<string | null>;
  exportFile(opts: { defaultName: string; filters?: { name: string; extensions: string[] }[]; data: string; encoding?: 'utf8' | 'base64' }): Promise<string | null>;
  exportPdf(opts: { html: string; defaultName: string }): Promise<string | null>;
  recentList(): Promise<string[]>;
  recentOpen(path: string): Promise<OpenedFile>;
  storeGet<T = unknown>(key: 'prefs' | 'library'): Promise<T | null>;
  storeSet(key: 'prefs' | 'library', value: unknown): Promise<boolean>;
  autosaveWrite(content: string): Promise<boolean>;
  autosaveRead(): Promise<{ content: string; savedAt: string } | null>;
  autosaveClear(): Promise<boolean>;
  fetchEcbRates(): Promise<string>;
  appInfo(): Promise<AppInfo>;
  appMetrics(): Promise<{ type: string; cpu: number; memMb: number }[]>;
  openExternal(url: string): Promise<boolean>;
  setTitle(title: string): Promise<boolean>;
  setDirty(dirty: boolean): Promise<boolean>;
  closeNow(): Promise<boolean>;
  onMenu(cb: (command: string) => void): () => void;
  onOpenFile(cb: (file: OpenedFile) => void): () => void;
}

declare global {
  interface Window {
    erf?: ErfBridge;
  }
}

function download(name: string, data: string, encoding: 'utf8' | 'base64' = 'utf8', type = 'application/octet-stream') {
  const bytes = encoding === 'base64' ? Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) : new TextEncoder().encode(data);
  const url = URL.createObjectURL(new Blob([bytes], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function pickFile(): Promise<OpenedFile | null> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.erf,.erfz,application/json';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return resolve(null);
      resolve({ path: f.name, content: await f.text() });
    };
    input.click();
  });
}

const browserBridge: ErfBridge = {
  isDesktop: false,
  openProject: pickFile,
  async saveProject(path, content) {
    download(path.split(/[\\/]/).pop() || 'project.erf', content);
    return path;
  },
  async saveProjectAs(content, defaultName) {
    const name = `${defaultName || 'project'}.erf`;
    download(name, content);
    return name;
  },
  async exportFile({ defaultName, data, encoding }) {
    download(defaultName, data, encoding);
    return defaultName;
  },
  async exportPdf({ html, defaultName }) {
    const w = window.open('', '_blank');
    if (w) {
      w.document.write(html);
      w.document.close();
      w.focus();
      w.print();
    }
    return `${defaultName}.pdf`;
  },
  async recentList() {
    return [];
  },
  async recentOpen() {
    throw new Error('Recent files are only available in the desktop app.');
  },
  async storeGet(key) {
    const v = localStorage.getItem(`erfzero-${key}`);
    return v ? JSON.parse(v) : null;
  },
  async storeSet(key, value) {
    localStorage.setItem(`erfzero-${key}`, JSON.stringify(value));
    return true;
  },
  async autosaveWrite(content) {
    try {
      localStorage.setItem('erfzero-autosave', content);
      localStorage.setItem('erfzero-autosave-at', new Date().toISOString());
    } catch {
      return false;
    }
    return true;
  },
  async autosaveRead() {
    const content = localStorage.getItem('erfzero-autosave');
    return content ? { content, savedAt: localStorage.getItem('erfzero-autosave-at') ?? '' } : null;
  },
  async autosaveClear() {
    localStorage.removeItem('erfzero-autosave');
    return true;
  },
  async fetchEcbRates() {
    throw new Error('Online rates are only available in the desktop app.');
  },
  async appInfo() {
    const nav = navigator as Navigator & { deviceMemory?: number };
    return {
      version: 'browser', electron: '-', chrome: navigator.userAgent, node: '-', platform: navigator.platform, arch: '-',
      osRelease: '-', cpuModel: '-', cpuCount: navigator.hardwareConcurrency || 0, totalMemGb: nav.deviceMemory ?? 0,
      freeMemGb: 0, processMemMb: 0, userData: 'localStorage',
    };
  },
  async appMetrics() {
    return [];
  },
  async openExternal(url) {
    window.open(url, '_blank', 'noopener');
    return true;
  },
  async setTitle(title) {
    document.title = title;
    return true;
  },
  async setDirty() {
    return true;
  },
  async closeNow() {
    return true;
  },
  onMenu() {
    return () => {};
  },
  onOpenFile() {
    return () => {};
  },
};

export const erf: ErfBridge = window.erf ?? browserBridge;
