// DXF (AutoCAD R12 ASCII) export of a floor plan, in millimetres, layered by element type.
import type { Id, Project } from '../model/types';
import { buildPlan, type Prim } from '../editor2d/prims';

const LAYERS: { name: string; color: number; match: (cls: string) => boolean }[] = [
  { name: 'A-WALL', color: 7, match: (c) => c.startsWith('wall') },
  { name: 'A-DOOR', color: 3, match: (c) => c.startsWith('door') || c === 'opening-head' },
  { name: 'A-GLAZ', color: 4, match: (c) => c.startsWith('window') },
  { name: 'A-AREA', color: 8, match: (c) => c.startsWith('room') },
  { name: 'A-FLOR', color: 8, match: (c) => c.startsWith('slab') },
  { name: 'A-ROOF', color: 5, match: (c) => c.startsWith('roof') },
  { name: 'A-COLS', color: 7, match: (c) => c.startsWith('column') },
  { name: 'A-STRS', color: 6, match: (c) => c.startsWith('stair') },
  { name: 'C-PROP', color: 1, match: (c) => c === 'site' || c === 'site-text' },
  { name: 'C-PROP-BLDG', color: 30, match: (c) => c === 'buildline' },
  { name: 'P-SANR', color: 34, match: (c) => c.includes('pipe-soil') || c.includes('pipe-waste') || c.includes('pipe-vent') || c.includes('pipe-text') },
  { name: 'P-DOMW', color: 140, match: (c) => c.includes('pipe-cold') || c.includes('pipe-hot') },
  { name: 'C-STRM', color: 150, match: (c) => c.includes('pipe-storm') },
  { name: 'P-FIXT', color: 2, match: (c) => c === 'fx' || c === 'fx-text' },
  { name: 'E-POWR', color: 40, match: (c) => c.startsWith('fx-elec') || c === 'fx-solid' },
  { name: 'F-PROT', color: 10, match: (c) => c.startsWith('fx-fire') },
  { name: 'A-ANNO-DIMS', color: 7, match: (c) => c.startsWith('dim') },
  { name: 'A-ANNO-TEXT', color: 7, match: () => true },
];

function layerFor(cls: string): string {
  return (LAYERS.find((l) => l.match(cls)) ?? LAYERS[LAYERS.length - 1]).name;
}

function num(n: number): string {
  return Number.isFinite(n) ? (Math.round(n * 1000) / 1000).toString() : '0';
}

/** Parse the simple arc paths produced by the plan ("M x y A r r 0 0 s x y [Z]"). */
function arcFromPath(d: string): { cx: number; cy: number; r: number; a0: number; a1: number; closed: boolean } | null {
  const m = d.match(/M\s*(-?[\d.]+)[ ,](-?[\d.]+)\s*A\s*(-?[\d.]+)[ ,](-?[\d.]+)\s+0\s+[01]\s+([01])\s+(-?[\d.]+)[ ,](-?[\d.]+)\s*(Z?)/i);
  if (!m) return null;
  const [x1, y1, r, , sweep, x2, y2] = [m[1], m[2], m[3], m[4], m[5], m[6], m[7]].map(Number);
  const dx = (x2 - x1) / 2;
  const dy = (y2 - y1) / 2;
  const half = Math.hypot(dx, dy);
  if (half < 1e-9 || r < half - 1e-6) return null;
  const h = Math.sqrt(Math.max(0, r * r - half * half));
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  // for a small arc (large-arc 0) the centre lies to the side given by the sweep flag
  const ux = -dy / half;
  const uy = dx / half;
  const sgn = sweep === 1 ? 1 : -1;
  const cx = mx + sgn * ux * h;
  const cy = my + sgn * uy * h;
  // DXF is y-up: flip y before computing angles
  const ang = (x: number, y: number) => (Math.atan2(-(y - cy), x - cx) * 180) / Math.PI;
  let a0 = ang(x1, y1);
  let a1 = ang(x2, y2);
  // DXF arcs run counter-clockwise from start to end angle; SVG sweep=1 is clockwise on screen (y-down),
  // which is counter-clockwise once y is flipped.
  if (sweep === 0) [a0, a1] = [a1, a0];
  return { cx, cy, r, a0, a1, closed: m[8] === 'Z' };
}

export function planToDxf(p: Project, levelId: Id): string {
  const plan = buildPlan(p, {
    levelId, units: 'metric', showSite: true, showUnderlay: false, showRooms: true, showRoof: true, showFixtures: true,
    showPipes: true, showDims: true, showLabels: true,
  });
  const out: string[] = [];
  const g = (code: number, value: string | number) => out.push(String(code), typeof value === 'number' ? num(value) : value);
  // header
  g(0, 'SECTION'); g(2, 'HEADER');
  g(9, '$ACADVER'); g(1, 'AC1009');
  g(9, '$INSUNITS'); g(70, 4);
  g(0, 'ENDSEC');
  // tables: line types and layers
  g(0, 'SECTION'); g(2, 'TABLES');
  g(0, 'TABLE'); g(2, 'LTYPE'); g(70, 1);
  g(0, 'LTYPE'); g(2, 'CONTINUOUS'); g(70, 0); g(3, 'Solid line'); g(72, 65); g(73, 0); g(40, 0);
  g(0, 'ENDTAB');
  g(0, 'TABLE'); g(2, 'LAYER'); g(70, LAYERS.length);
  for (const l of LAYERS) {
    g(0, 'LAYER'); g(2, l.name); g(70, 0); g(62, l.color); g(6, 'CONTINUOUS');
  }
  g(0, 'ENDTAB');
  g(0, 'ENDSEC');
  // entities
  g(0, 'SECTION'); g(2, 'ENTITIES');
  const Y = (y: number) => -y;
  const poly = (pts: { x: number; y: number }[], closed: boolean, layer: string) => {
    if (pts.length < 2) return;
    if (pts.length === 2 && !closed) {
      g(0, 'LINE'); g(8, layer); g(10, pts[0].x); g(20, Y(pts[0].y)); g(30, 0); g(11, pts[1].x); g(21, Y(pts[1].y)); g(31, 0);
      return;
    }
    g(0, 'POLYLINE'); g(8, layer); g(66, 1); g(70, closed ? 1 : 0); g(10, 0); g(20, 0); g(30, 0);
    for (const q of pts) {
      g(0, 'VERTEX'); g(8, layer); g(10, q.x); g(20, Y(q.y)); g(30, 0);
    }
    g(0, 'SEQEND'); g(8, layer);
  };
  for (const pr of plan.prims as Prim[]) {
    const layer = layerFor(pr.cls);
    if (pr.t === 'poly') {
      if (pr.cls.startsWith('wall-fill') || pr.cls === 'window-bg') continue; // outlines carry the geometry
      poly(pr.pts, pr.closed, layer);
    } else if (pr.t === 'circle') {
      g(0, 'CIRCLE'); g(8, layer); g(10, pr.c.x); g(20, Y(pr.c.y)); g(30, 0); g(40, pr.r);
    } else if (pr.t === 'path') {
      const arc = arcFromPath(pr.d);
      if (arc) {
        g(0, 'ARC'); g(8, layer); g(10, arc.cx); g(20, Y(arc.cy)); g(30, 0); g(40, arc.r); g(50, arc.a0); g(51, arc.a1);
      }
    } else if (pr.t === 'text') {
      const h = pr.size * 100;
      const lines = pr.sub ? [pr.text, pr.sub] : [pr.text];
      lines.forEach((t, i) => {
        g(0, 'TEXT'); g(8, layer); g(10, pr.at.x); g(20, Y(pr.at.y) - i * h * 1.4); g(30, 0); g(40, h);
        g(1, t.replace(/[\r\n]+/g, ' ').replace(/[^\x20-\x7e]/g, (c) => (c === '²' ? '2' : c === '°' ? '%%d' : c === 'Ø' ? '%%c' : '?')));
        if (pr.angle) g(50, -pr.angle);
        g(72, 1); g(11, pr.at.x); g(21, Y(pr.at.y) - i * h * 1.4); g(31, 0); g(73, 2);
      });
    }
  }
  g(0, 'ENDSEC');
  g(0, 'EOF');
  return out.join('\r\n') + '\r\n';
}
