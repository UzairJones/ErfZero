// 3D model export (binary glTF). Builds the scene without a renderer, so it works from any view.
import type { Project } from '../model/types';

export async function projectToGlb(p: Project): Promise<ArrayBuffer> {
  const [{ buildScene, disposeScene }, { GLTFExporter }] = await Promise.all([
    import('../viewer3d/build'),
    import('three/examples/jsm/exporters/GLTFExporter.js'),
  ]);
  const built = buildScene(p, { showRoof: true, levelIds: null, showSite: true, shadows: false });
  try {
    const exporter = new GLTFExporter();
    const result = await exporter.parseAsync(built.group, { binary: true });
    return result as ArrayBuffer;
  } finally {
    disposeScene(built);
  }
}

export function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let s = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) s += String.fromCharCode(...bytes.subarray(i, i + chunk));
  return btoa(s);
}
