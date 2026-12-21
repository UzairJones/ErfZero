// Builds a Three.js scene graph from the project (metres; plan x -> X, plan y -> Z, height -> Y).
import * as THREE from 'three';
import type { Fixture, Id, Opening, Project, Roof, Slab, Stair, Column, Pipe, Wall, Vec2 } from '../model/types';
import { computeWallOutlines, wallPieces } from '../geometry/walls';
import { roofPlanes } from '../geometry/roof';
import { add, bounds, boundsValid, offsetPolygon, polygonEdges, rotate, scale } from '../geometry/geom';
import { sortedLevels } from '../model/areas';

export interface BuildOptions {
  showRoof: boolean;
  levelIds: Set<Id> | null; // null = all
  showSite: boolean;
  shadows: boolean;
}

const M = 1 / 1000;

class Materials {
  private cache = new Map<string, THREE.Material>();
  get(color: string, opts: { opacity?: number; side?: THREE.Side; rough?: number; metal?: number } = {}): THREE.Material {
    const key = `${color}|${opts.opacity ?? 1}|${opts.side ?? 0}|${opts.rough ?? 0.85}|${opts.metal ?? 0}`;
    let m = this.cache.get(key);
    if (!m) {
      m = new THREE.MeshStandardMaterial({
        color: new THREE.Color(color),
        roughness: opts.rough ?? 0.85,
        metalness: opts.metal ?? 0,
        transparent: (opts.opacity ?? 1) < 1,
        opacity: opts.opacity ?? 1,
        side: opts.side ?? THREE.FrontSide,
        depthWrite: (opts.opacity ?? 1) >= 1,
      });
      this.cache.set(key, m);
    }
    return m;
  }
  line(color: string, dashed = false): THREE.Material {
    const key = `line|${color}|${dashed}`;
    let m = this.cache.get(key);
    if (!m) {
      m = dashed ? new THREE.LineDashedMaterial({ color, dashSize: 0.6, gapSize: 0.4 }) : new THREE.LineBasicMaterial({ color });
      this.cache.set(key, m);
    }
    return m;
  }
  dispose() {
    for (const m of this.cache.values()) m.dispose();
    this.cache.clear();
  }
}

function prism(poly: Vec2[], z0: number, z1: number): THREE.BufferGeometry | null {
  if (z1 - z0 < 1 || poly.length < 3) return null;
  const shape = new THREE.Shape(poly.map((p) => new THREE.Vector2(p.x * M, -p.y * M)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: (z1 - z0) * M, bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, z0 * M, 0);
  return g;
}

function box(center: Vec2, w: number, d: number, h: number, z0: number, rotDeg: number): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w * M, h * M, d * M);
  g.rotateY(-(rotDeg * Math.PI) / 180);
  g.translate(center.x * M, (z0 + h / 2) * M, center.y * M);
  return g;
}

function planeFromPoints(pts: { x: number; y: number; z: number }[]): THREE.BufferGeometry {
  const pos: number[] = [];
  for (let i = 1; i < pts.length - 1; i++) {
    for (const p of [pts[0], pts[i], pts[i + 1]]) pos.push(p.x * M, p.z * M, p.y * M);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

const FIXTURE_COLORS: Record<string, string> = {
  plumbing: '#f8fafc', electrical: '#facc15', fire: '#dc2626', drain: '#64748b',
};

export interface BuiltScene {
  group: THREE.Group;
  materials: Materials;
  box: THREE.Box3;
}

export function buildScene(p: Project, o: BuildOptions): BuiltScene {
  const group = new THREE.Group();
  group.name = 'ErfZero model';
  const mats = new Materials();
  const levels = sortedLevels(p);
  const visible = (levelId: Id) => !o.levelIds || o.levelIds.has(levelId);
  const elev = (levelId: Id) => levels.find((l) => l.id === levelId)?.elevation ?? 0;
  const els = Object.values(p.elements);

  const addMesh = (g: THREE.BufferGeometry | null, mat: THREE.Material, id: Id, kind: string) => {
    if (!g) return;
    const mesh = new THREE.Mesh(g, mat);
    mesh.userData = { elementId: id, kind, baseMaterial: mat };
    mesh.castShadow = o.shadows;
    mesh.receiveShadow = o.shadows;
    group.add(mesh);
  };

  // walls and openings
  for (const level of levels) {
    if (!visible(level.id)) continue;
    const walls = els.filter((e): e is Wall => e.type === 'wall' && e.levelId === level.id);
    const openings = els.filter((e): e is Opening => (e.type === 'door' || e.type === 'window') && e.levelId === level.id);
    const outlines = computeWallOutlines(walls);
    for (const ol of outlines.values()) {
      const w = ol.wall;
      const color = p.assemblies[w.assemblyId]?.color ?? '#e5e0d6';
      const mat = mats.get(color);
      const base = level.elevation + w.baseOffset;
      for (const pc of wallPieces(ol, openings)) addMesh(prism(pc.poly, base + pc.z0, base + pc.z1), mat, w.id, 'wall');
    }
    for (const op of openings) {
      const ol = outlines.get(op.wallId);
      if (!ol) continue;
      const w = ol.wall;
      const center = add(w.a, scale(ol.dir, op.offset));
      const rot = (Math.atan2(ol.dir.y, ol.dir.x) * 180) / Math.PI;
      const base = level.elevation + w.baseOffset;
      if (op.type === 'window') {
        const sill = base + op.sill;
        addMesh(box(center, op.width, 12, op.height, sill, rot), mats.get('#9cc9e8', { opacity: 0.35, rough: 0.1 }), op.id, 'glass');
        const fr = mats.get('#3f4652', { rough: 0.5, metal: 0.4 });
        addMesh(box(center, op.width, 60, 40, sill, rot), fr, op.id, 'frame');
        addMesh(box(center, op.width, 60, 40, sill + op.height - 40, rot), fr, op.id, 'frame');
        addMesh(box(add(center, scale(ol.dir, -op.width / 2 + 20)), 40, 60, op.height, sill, rot), fr, op.id, 'frame');
        addMesh(box(add(center, scale(ol.dir, op.width / 2 - 20)), 40, 60, op.height, sill, rot), fr, op.id, 'frame');
        // sill projecting outside
        addMesh(box(center, op.width + 100, w.thickness + 60, 30, sill - 30, rot), mats.get('#cfc8bb'), op.id, 'sill');
      } else if (op.doorKind !== 'opening') {
        const color = op.doorKind === 'garage' ? '#d4d4d8' : op.glazedFraction > 0.3 ? '#9cc9e8' : '#8b5e3c';
        const opacity = op.glazedFraction > 0.3 ? 0.5 : 1;
        addMesh(box(center, op.width - 40, 45, op.height - 20, base, rot), mats.get(color, { opacity }), op.id, 'door');
      }
    }
  }

  // slabs
  for (const s of els.filter((e): e is Slab => e.type === 'slab')) {
    if (!visible(s.levelId)) continue;
    const asm = p.assemblies[s.assemblyId];
    const t = Math.max(75, asm?.thickness ?? 100);
    const top = elev(s.levelId) + s.topOffset;
    addMesh(prism(s.points, top - t, top), mats.get(asm?.color ?? '#cfc8bb'), s.id, 'slab');
  }

  // columns and stairs
  for (const c of els.filter((e): e is Column => e.type === 'column')) {
    if (!visible(c.levelId)) continue;
    addMesh(box(c.at, c.width, c.depth, c.height, elev(c.levelId), c.rotation), mats.get(c.material === 'steel' ? '#6b7280' : c.material === 'timber' ? '#9a6b3f' : '#d1cdc4'), c.id, 'column');
  }
  for (const s of els.filter((e): e is Stair => e.type === 'stair')) {
    if (!visible(s.levelId)) continue;
    const n = Math.max(1, s.risers);
    const going = s.run / Math.max(1, n - 1);
    const riser = s.rise / n;
    const mat = mats.get('#cbc5b8');
    for (let i = 0; i < n - 1; i++) {
      const c = add(s.at, rotate({ x: going * i + going / 2, y: 0 }, s.rotation));
      addMesh(box(c, going, s.width, riser * (i + 1), elev(s.levelId), s.rotation), mat, s.id, 'stair');
    }
  }

  // fixtures
  for (const f of els.filter((e): e is Fixture => e.type === 'fixture')) {
    if (!visible(f.levelId)) continue;
    const z = elev(f.levelId);
    const pl = mats.get(FIXTURE_COLORS.plumbing, { rough: 0.3 });
    const el = mats.get(FIXTURE_COLORS.electrical, { rough: 0.5 });
    const at = f.at;
    const r = f.rotation;
    const off = (x: number, y: number) => add(rotate({ x, y }, r), at);
    switch (f.kind) {
      case 'wc': addMesh(box(off(0, -250), 450, 180, 800, z, r), pl, f.id, 'fx'); addMesh(box(off(0, 50), 380, 480, 400, z, r), pl, f.id, 'fx'); break;
      case 'basin': addMesh(box(at, 500, 400, 180, z + 700, r), pl, f.id, 'fx'); addMesh(box(off(0, -60), 160, 160, 700, z, r), pl, f.id, 'fx'); break;
      case 'bath': addMesh(box(at, 1700, 700, 550, z, r), pl, f.id, 'fx'); break;
      case 'shower': addMesh(box(at, 900, 900, 60, z, r), pl, f.id, 'fx'); addMesh(box(off(0, 450), 900, 10, 1900, z + 60, r), mats.get('#bfdbfe', { opacity: 0.3 }), f.id, 'fx'); break;
      case 'sink': addMesh(box(at, 1000, 600, 900, z, r), mats.get('#9ca3af', { metal: 0.6, rough: 0.3 }), f.id, 'fx'); break;
      case 'washing-machine': case 'dishwasher': addMesh(box(at, 600, 600, 850, z, r), pl, f.id, 'fx'); break;
      case 'geyser': {
        const g = new THREE.CylinderGeometry(0.28, 0.28, 1.2, 20);
        g.rotateZ(Math.PI / 2);
        g.rotateY(-(r * Math.PI) / 180);
        g.translate(at.x * M, (z + Math.max(600, f.mountHeight)) * M, at.y * M);
        addMesh(g, mats.get('#e2e8f0', { rough: 0.4 }), f.id, 'fx');
        break;
      }
      case 'light': {
        const g = new THREE.SphereGeometry(0.09, 12, 8);
        g.translate(at.x * M, (z + f.mountHeight) * M, at.y * M);
        addMesh(g, mats.get('#fef3c7'), f.id, 'fx');
        break;
      }
      case 'db': addMesh(box(at, 450, 150, 550, z + f.mountHeight - 275, r), mats.get('#e5e7eb'), f.id, 'fx'); break;
      case 'socket': case 'socket-double': case 'switch': case 'isolator': case 'data': case 'stove': case 'extractor': case 'smoke-detector':
        addMesh(box(at, f.kind === 'socket-double' ? 160 : 90, 40, 90, z + f.mountHeight, r), el, f.id, 'fx');
        break;
      case 'extinguisher': case 'hose-reel': addMesh(box(at, 200, 200, 550, z + 400, r), mats.get(FIXTURE_COLORS.fire), f.id, 'fx'); break;
      default: addMesh(box(at, 250, 250, 80, z - 60, r), mats.get(FIXTURE_COLORS.drain), f.id, 'fx'); break;
    }
  }

  // roofs
  if (o.showRoof) {
    for (const r of els.filter((e): e is Roof => e.type === 'roof')) {
      if (!visible(r.levelId)) continue;
      const z = elev(r.levelId);
      const asm = p.assemblies[r.assemblyId];
      const roofMat = mats.get(asm?.color ?? '#5b3a32', { side: THREE.DoubleSide, rough: 0.7 });
      const gableMat = mats.get('#e9e2d4', { side: THREE.DoubleSide });
      for (const pl of roofPlanes(r)) {
        const pts = pl.pts.map((q) => ({ ...q, z: q.z + z }));
        addMesh(planeFromPoints(pts), pl.kind === 'gable' ? gableMat : pl.kind === 'fascia' ? mats.get('#3f3f46', { side: THREE.DoubleSide }) : roofMat, r.id, 'roof');
      }
    }
  }

  // drains as lines just above ground
  const ground = -p.site.floorAboveGround;
  for (const pp of els.filter((e): e is Pipe => e.type === 'pipe')) {
    if (!visible(pp.levelId) || pp.points.length < 2) continue;
    const y = (pp.kind === 'cold' || pp.kind === 'hot' ? ground + 30 : ground + 15) * M;
    const g = new THREE.BufferGeometry().setFromPoints(pp.points.map((q) => new THREE.Vector3(q.x * M, y, q.y * M)));
    const color = pp.kind === 'soil' ? '#7c3aed' : pp.kind === 'waste' ? '#0891b2' : pp.kind === 'storm' ? '#2563eb' : pp.kind === 'vent' ? '#16a34a' : pp.kind === 'hot' ? '#dc2626' : '#0ea5e9';
    const line = new THREE.Line(g, mats.line(color));
    line.userData = { elementId: pp.id, kind: 'pipe' };
    group.add(line);
  }

  // site; the camera frames the building itself (walls, floors, roofs), not drains or the erf
  const modelBox = new THREE.Box3();
  group.traverse((obj) => {
    if (['wall', 'slab', 'roof', 'column'].includes(obj.userData.kind)) modelBox.expandByObject(obj);
  });
  if (modelBox.isEmpty()) modelBox.setFromObject(group);
  if (o.showSite) {
    const b = p.site.boundary;
    const pts = [...b];
    if (!modelBox.isEmpty()) {
      pts.push({ x: modelBox.min.x / M, y: modelBox.min.z / M }, { x: modelBox.max.x / M, y: modelBox.max.z / M });
    }
    const bb = bounds(pts.length ? pts : [{ x: -10000, y: -10000 }, { x: 10000, y: 10000 }]);
    if (boundsValid(bb)) {
      const pad = 15000;
      const w = (bb.maxX - bb.minX + 2 * pad) * M;
      const h = (bb.maxY - bb.minY + 2 * pad) * M;
      const g = new THREE.PlaneGeometry(w, h);
      g.rotateX(-Math.PI / 2);
      g.translate(((bb.minX + bb.maxX) / 2) * M, ground * M - 0.002, ((bb.minY + bb.maxY) / 2) * M);
      const groundMesh = new THREE.Mesh(g, mats.get('#d9ccb3', { rough: 1 }));
      groundMesh.receiveShadow = o.shadows;
      groundMesh.userData = { kind: 'ground' };
      group.add(groundMesh);
    }
    if (b.length >= 3) {
      const loop = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(b.map((q) => new THREE.Vector3(q.x * M, ground * M + 0.02, q.y * M))), mats.line('#b3261e'));
      loop.userData = { kind: 'site' };
      group.add(loop);
      const z = p.site.zoning;
      const d = polygonEdges(b).map((_, i) => {
        const k = p.site.edgeKinds[i] ?? 'side';
        return -(k === 'street' ? z.streetSetback : k === 'rear' ? z.rearSetback : z.sideSetback);
      });
      const inner = offsetPolygon(b, d);
      const bl = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(inner.map((q) => new THREE.Vector3(q.x * M, ground * M + 0.02, q.y * M))), mats.line('#9c5b00', true));
      bl.computeLineDistances();
      bl.userData = { kind: 'site' };
      group.add(bl);
    }
  }

  return { group, materials: mats, box: modelBox };
}

// Selection glows in the brand's globe amber. Double-sided: roof planes, gables and fascias are single
// planes drawn from both sides, and a one-sided highlight would make a selected roof disappear.
const HIGHLIGHT = new THREE.MeshStandardMaterial({ color: '#f2a93b', emissive: '#9c5b00', emissiveIntensity: 0.45, roughness: 0.6, side: THREE.DoubleSide });
const HIGHLIGHT_GLASS = new THREE.MeshStandardMaterial({ color: '#f6c26f', emissive: '#9c5b00', emissiveIntensity: 0.4, transparent: true, opacity: 0.6, side: THREE.DoubleSide });

export function applySelection(group: THREE.Group, selection: Set<Id>) {
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh || !mesh.userData.baseMaterial) return;
    const sel = selection.has(mesh.userData.elementId);
    mesh.material = sel ? (mesh.userData.kind === 'glass' ? HIGHLIGHT_GLASS : HIGHLIGHT) : mesh.userData.baseMaterial;
  });
}

export function disposeScene(b: BuiltScene) {
  b.group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) mesh.geometry.dispose();
  });
  b.materials.dispose();
}
