// File commands shared by the menu, toolbar and keyboard shortcuts.
import type { Project } from '../model/types';
import { useStore } from '../state/store';
import { erf } from '../bridge';
import { normalizeProject, serializeProject } from '../model/project';
import { confirmDialog } from './prompt';
import { defaultSection, defaultSheets, renderSheet, sheetsToHtml } from '../export/sheets';
import { planToDxf } from '../export/dxf';
import { boqToCsv } from '../export/csv';
import { getBoq } from '../state/derived';
import { arrayBufferToBase64, projectToGlb } from '../export/model3d';

/** An error as the user should read it: without Electron's "Error invoking remote method 'x': Error:" prefix. */
export function errorText(err: unknown): string {
  return String((err as Error)?.message ?? err).replace(/^Error invoking remote method '[^']+': (?:\w*Error: )?/, '');
}

export async function confirmDiscard(): Promise<boolean> {
  if (!useStore.getState().dirty) return true;
  return confirmDialog('Unsaved changes', 'The current project has unsaved changes. Continue and lose them?', 'Continue');
}

/** New projects start with the user's saved default library, if any. */
export async function applyUserLibrary(p: Project): Promise<Project> {
  try {
    const lib = await erf.storeGet<{ materials: Project['materials']; mixes: Project['mixes']; assemblies: Project['assemblies'] }>('library');
    if (!lib) return p;
    return { ...p, materials: { ...p.materials, ...lib.materials }, mixes: { ...p.mixes, ...lib.mixes }, assemblies: { ...p.assemblies, ...lib.assemblies } };
  } catch {
    return p;
  }
}

export function loadFromText(content: string, path: string | null) {
  const st = useStore.getState();
  try {
    const p = normalizeProject(JSON.parse(content));
    st.loadProject(p, path);
    st.setTab('design');
    st.toast(`Opened ${p.meta.name}`, 'success');
  } catch (err) {
    st.toast(`Could not open the file: ${errorText(err)}`, 'error');
  }
}

export async function openProject() {
  if (!(await confirmDiscard())) return;
  try {
    const f = await erf.openProject();
    if (f) loadFromText(f.content, f.path);
  } catch (err) {
    useStore.getState().toast(`Could not open: ${errorText(err)}`, 'error');
  }
}

export async function saveProject(saveAs = false): Promise<boolean> {
  const st = useStore.getState();
  const content = serializeProject(st.project);
  try {
    let path: string | null = st.filePath;
    if (!path || saveAs || !erf.isDesktop) path = await erf.saveProjectAs(content, st.project.meta.name || 'Project');
    else path = await erf.saveProject(path, content);
    if (!path) return false;
    st.markSaved(path);
    void erf.autosaveClear();
    st.toast(`Saved ${path.split(/[\\/]/).pop()}`, 'success');
    return true;
  } catch (err) {
    st.toast(`Save failed: ${errorText(err)}`, 'error');
    return false;
  }
}

export async function exportPdfSet() {
  const st = useStore.getState();
  const p = st.project;
  const sheets = defaultSheets(p);
  const opts = { paper: 'A2' as const, scale: 0, section: defaultSection(p) };
  const svgs = sheets.map((s, i) => renderSheet(p, s, i, sheets.length, opts));
  try {
    const path = await erf.exportPdf({ html: sheetsToHtml(svgs, 'A2', p.meta.name), defaultName: `${p.meta.name} - plans A2` });
    if (path) st.toast(`Saved ${path}`, 'success');
  } catch (err) {
    st.toast(`PDF export failed: ${errorText(err)}`, 'error');
  }
}

export async function exportDxf() {
  const st = useStore.getState();
  const level = st.project.levels.find((l) => l.id === st.activeLevelId) ?? st.project.levels[0];
  try {
    const path = await erf.exportFile({ defaultName: `${st.project.meta.name} - ${level.name}.dxf`, filters: [{ name: 'DXF drawing', extensions: ['dxf'] }], data: planToDxf(st.project, level.id) });
    if (path) st.toast(`Saved ${path}`, 'success');
  } catch (err) {
    st.toast(`DXF export failed: ${errorText(err)}`, 'error');
  }
}

export async function exportCsv() {
  const st = useStore.getState();
  try {
    const path = await erf.exportFile({ defaultName: `${st.project.meta.name} - bill of quantities.csv`, filters: [{ name: 'CSV', extensions: ['csv'] }], data: boqToCsv(st.project, getBoq(st.project)) });
    if (path) st.toast(`Saved ${path}`, 'success');
  } catch (err) {
    st.toast(`CSV export failed: ${errorText(err)}`, 'error');
  }
}

export async function exportGlb() {
  const st = useStore.getState();
  try {
    const buf = await projectToGlb(st.project);
    const path = await erf.exportFile({ defaultName: `${st.project.meta.name}.glb`, filters: [{ name: '3D model (glTF binary)', extensions: ['glb'] }], data: arrayBufferToBase64(buf), encoding: 'base64' });
    if (path) st.toast(`Saved ${path}`, 'success');
  } catch (err) {
    st.toast(`3D export failed: ${errorText(err)}`, 'error');
  }
}
