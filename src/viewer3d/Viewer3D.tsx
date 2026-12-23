// 3D model view. Renders on demand (only when something changes) to keep laptop CPU/GPU idle.
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { useCommittedProject, useStore } from '../state/store';
import { applySelection, buildScene, disposeScene, type BuiltScene } from './build';
import { sortedLevels } from '../model/areas';

export interface ViewerApi {
  screenshot(): string | null;
}

export const viewerApi: { current: ViewerApi | null } = { current: null };

type LevelMode = 'all' | 'upto' | 'active';

export function Viewer3D() {
  const project = useCommittedProject();
  const selection = useStore((s) => s.selection);
  const activeLevelId = useStore((s) => s.activeLevelId);
  const prefs = useStore((s) => s.prefs);
  const setPrefs = useStore((s) => s.setPrefs);
  const hostRef = useRef<HTMLDivElement>(null);
  const ctx = useRef<{
    renderer: THREE.WebGLRenderer;
    scene: THREE.Scene;
    camera: THREE.PerspectiveCamera;
    controls: OrbitControls;
    sun: THREE.DirectionalLight;
    built: BuiltScene | null;
    frame: number;
    render: () => void;
  } | null>(null);
  const [levelMode, setLevelMode] = useState<LevelMode>('all');
  const [cut, setCut] = useState(0); // 0 = no section cut, else metres above ground floor
  const [stats, setStats] = useState('');
  const [lost, setLost] = useState(false);
  const fittedFor = useRef<number>(-1);
  const version = useStore((s) => s.version);
  // another project starts whole: no level filter or section cut left over from the last one
  const [shownVersion, setShownVersion] = useState(version);
  if (shownVersion !== version) {
    setShownVersion(version);
    setLevelMode('all');
    setCut(0);
  }

  // renderer lifecycle (recreated when the quality setting changes the antialias flag)
  useEffect(() => {
    const host = hostRef.current!;
    const q = prefs.quality;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: q !== 'battery', powerPreference: q === 'battery' ? 'low-power' : 'high-performance' });
    } catch {
      setLost(true);
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q === 'high' ? 2 : q === 'balanced' ? 1.25 : 1));
    renderer.shadowMap.enabled = q === 'high';
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.localClippingEnabled = true;
    host.appendChild(renderer.domElement);
    renderer.domElement.dataset.testid = 'viewer3d-canvas';

    const scene = new THREE.Scene();
    const themeBackground = () => new THREE.Color(document.documentElement.classList.contains('dark') ? '#121212' : '#efe9df');
    scene.background = themeBackground();
    const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 2000);
    camera.position.set(25, 20, 30);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = false;
    controls.screenSpacePanning = true;
    controls.maxPolarAngle = Math.PI * 0.495;

    scene.add(new THREE.HemisphereLight('#ffffff', '#8a8f7a', 1.6));
    const sun = new THREE.DirectionalLight('#fff6e5', 2.2);
    sun.position.set(-30, 50, -20); // north-ish (negative z) in the southern hemisphere
    sun.castShadow = q === 'high';
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.camera.left = -40;
    sun.shadow.camera.right = 40;
    sun.shadow.camera.top = 40;
    sun.shadow.camera.bottom = -40;
    scene.add(sun);
    scene.add(sun.target);

    let pending = false;
    const render = () => {
      if (pending) return;
      pending = true;
      requestAnimationFrame(() => {
        pending = false;
        const t0 = performance.now();
        renderer.render(scene, camera);
        const dt = performance.now() - t0;
        setStats(`${renderer.info.render.calls} draws · ${(renderer.info.render.triangles / 1000).toFixed(1)}k tris · ${dt.toFixed(1)} ms`);
      });
    };
    controls.addEventListener('change', render);

    const ro = new ResizeObserver(() => {
      const w = host.clientWidth;
      const h = host.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      render();
    });
    ro.observe(host);

    const onLost = (e: Event) => {
      e.preventDefault();
      setLost(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onLost);
    // follow light/dark theme changes
    const themeWatch = new MutationObserver(() => {
      scene.background = themeBackground();
      render();
    });
    themeWatch.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

    ctx.current = { renderer, scene, camera, controls, sun, built: null, frame: 0, render };
    viewerApi.current = {
      screenshot: () => {
        renderer.render(scene, camera);
        return renderer.domElement.toDataURL('image/png');
      },
    };
    fittedFor.current = -1;
    return () => {
      viewerApi.current = null;
      themeWatch.disconnect();
      ro.disconnect();
      controls.dispose();
      if (ctx.current?.built) {
        scene.remove(ctx.current.built.group);
        disposeScene(ctx.current.built);
      }
      renderer.dispose();
      renderer.domElement.remove();
      ctx.current = null;
    };
  }, [prefs.quality]);

  // rebuild the model when the project or visibility options change
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    const levels = sortedLevels(project);
    const idx = levels.findIndex((l) => l.id === activeLevelId);
    const ids = levelMode === 'all' ? null
      : levelMode === 'active' ? new Set([activeLevelId])
        : new Set(levels.slice(0, idx + 1).map((l) => l.id));
    const built = buildScene(project, {
      showRoof: prefs.showRoof3D && levelMode !== 'active',
      levelIds: ids,
      showSite: true,
      shadows: prefs.quality === 'high',
    });
    if (c.built) {
      c.scene.remove(c.built.group);
      disposeScene(c.built);
    }
    c.built = built;
    c.scene.add(built.group);
    applySelection(built.group, new Set(useStore.getState().selection));
    if (fittedFor.current !== version) {
      fittedFor.current = version;
      fit('iso');
    }
    c.render();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [project, levelMode, activeLevelId, prefs.showRoof3D, prefs.quality, version]);

  useEffect(() => {
    const c = ctx.current;
    if (!c?.built) return;
    applySelection(c.built.group, new Set(selection));
    c.render();
  }, [selection]);

  // section cut
  useEffect(() => {
    const c = ctx.current;
    if (!c) return;
    c.renderer.clippingPlanes = cut > 0 ? [new THREE.Plane(new THREE.Vector3(0, -1, 0), cut)] : [];
    c.render();
  }, [cut]);

  function fit(mode: 'iso' | 'top' | 'south' | 'north') {
    const c = ctx.current;
    if (!c?.built) return;
    const box = c.built.box.isEmpty() ? new THREE.Box3(new THREE.Vector3(-5, 0, -5), new THREE.Vector3(5, 3, 5)) : c.built.box;
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    const radius = Math.max(4, size.length() / 2);
    const dist = radius / Math.sin((c.camera.fov * Math.PI) / 360) * 1.05;
    const dir =
      mode === 'top' ? new THREE.Vector3(0, 1, 0.001)
        : mode === 'south' ? new THREE.Vector3(0, 0.25, 1)
          : mode === 'north' ? new THREE.Vector3(0, 0.25, -1)
            : new THREE.Vector3(0.75, 0.6, 1);
    c.camera.position.copy(center).add(dir.normalize().multiplyScalar(dist));
    c.camera.near = Math.max(0.05, dist / 500);
    c.camera.far = dist * 20;
    c.camera.updateProjectionMatrix();
    c.controls.target.copy(center);
    c.controls.update();
    c.sun.target.position.copy(center);
    c.sun.position.copy(center).add(new THREE.Vector3(-25, 45, -30));
    c.render();
  }

  // click to select
  const down = useRef<{ x: number; y: number } | null>(null);
  const onPointerDown = (e: React.PointerEvent) => {
    down.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: React.PointerEvent) => {
    const c = ctx.current;
    if (!c?.built || !down.current) return;
    const moved = Math.hypot(e.clientX - down.current.x, e.clientY - down.current.y);
    down.current = null;
    if (moved > 4 || e.button !== 0) return;
    const rect = c.renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
    const ray = new THREE.Raycaster();
    ray.setFromCamera(ndc, c.camera);
    const hits = ray.intersectObjects(c.built.group.children, false).filter((h) => {
      if (!(h.object as THREE.Mesh).isMesh || !h.object.userData.elementId) return false;
      return !(cut > 0 && h.point.y > cut);
    });
    const id = hits[0]?.object.userData.elementId as string | undefined;
    const st = useStore.getState();
    if (id) st.select([id], e.shiftKey ? 'toggle' : 'replace');
    else if (!e.shiftKey) st.select([]);
  };

  const maxCut = Math.max(6, ...project.levels.map((l) => (l.elevation + l.height) / 1000 + 3));

  return (
    <div className="viewer3d" data-testid="viewer3d">
      <div className="viewer3d-host" ref={hostRef} onPointerDown={onPointerDown} onPointerUp={onPointerUp} />
      {lost && <div className="viewer3d-lost">3D view unavailable: WebGL could not start or the GPU context was lost. Update the graphics driver or set 3D quality to Battery in Settings, then reopen this view.</div>}
      <div className="viewer3d-tools">
        <button className="chip" onClick={() => fit('iso')} title="Fit the model">Fit</button>
        <button className="chip" onClick={() => fit('top')}>Top</button>
        <button className="chip" onClick={() => fit('north')}>North</button>
        <button className="chip" onClick={() => fit('south')}>South</button>
        <span className="sep" />
        <label className="chip toggle"><input type="checkbox" checked={prefs.showRoof3D} onChange={(e) => setPrefs({ showRoof3D: e.target.checked })} /> Roof</label>
        <select className="chip" value={levelMode} onChange={(e) => setLevelMode(e.target.value as LevelMode)} title="Levels to show">
          <option value="all">All levels</option>
          <option value="upto">Up to active level</option>
          <option value="active">Active level only</option>
        </select>
        <label className="chip slider" title="Section cut height">
          Cut
          <input type="range" min={0} max={maxCut} step={0.1} value={cut} onChange={(e) => setCut(parseFloat(e.target.value))} />
          <span>{cut > 0 ? `${cut.toFixed(1)} m` : 'off'}</span>
        </label>
      </div>
      <div className="viewer3d-footer">
        <span className="viewer3d-stats">{stats}</span>
        <span className="viewer3d-help">Left-drag orbit · right-drag pan · wheel zoom · click to select</span>
      </div>
    </div>
  );
}
