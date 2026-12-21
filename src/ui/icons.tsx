// Line icons (24×24, stroke = currentColor).
const P: Record<string, string> = {
  select: 'M5 3l12 9-5.5 1.2L9 19z',
  pan: 'M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3',
  measure: 'M3 17L17 3l4 4L7 21zM7 13l2 2M10 10l2 2M13 7l2 2',
  wall: 'M3 7h18v10H3zM3 12h18M8 7v5M14 7v5M11 12v5M17 12v5',
  door: 'M5 21V4h9v17M5 21h14M14 4l4 2v15M11 13h.5',
  window: 'M4 4h16v16H4zM12 4v16M4 12h16',
  room: 'M4 4h16v16H4zM4 4l4 4M20 4l-4 4M4 20l4-4M20 20l-4-4M8 8h8v8H8z',
  slab: 'M3 15l9-5 9 5-9 5zM3 15v2l9 5 9-5v-2',
  roof: 'M2 13L12 4l10 9M5 11v9h14v-9',
  column: 'M8 3h8M8 21h8M10 3v18M14 3v18',
  stair: 'M3 20h4v-4h4v-4h4V8h4V4',
  fixture: 'M12 3v4M8 7h8l-1 5H9zM10 12v3a2 2 0 004 0v-3M12 17v4',
  pipe: 'M3 7h8a3 3 0 013 3v4a3 3 0 003 3h4M3 5v4M21 15v4',
  dimension: 'M3 8v8M21 8v8M3 12h18M6 9l-3 3 3 3M18 9l3 3-3 3',
  label: 'M5 5h14M12 5v14M9 19h6',
  site: 'M4 6l7-3 9 4-2 13-12-2zM9 9l6 1-1 6-6-1z',
  undo: 'M9 7L4 12l5 5M4 12h11a5 5 0 010 10h-2',
  redo: 'M15 7l5 5-5 5M20 12H9a5 5 0 000 10h2',
  save: 'M5 3h11l4 4v14H5zM8 3v6h8V3M8 21v-7h8v7',
  open: 'M3 7h6l2 2h10v10H3zM3 7V5h6',
  new: 'M6 3h9l4 4v14H6zM14 3v5h5M12 11v6M9 14h6',
  settings: 'M12 9a3 3 0 100 6 3 3 0 000-6zM19 12l2-1-1-3-2 .2-1.4-1.4L17 5l-3-1-1 2h-2L10 4 7 5l.4 1.8L6 8.2 4 8l-1 3 2 1v0l-2 1 1 3 2-.2 1.4 1.4L7 19l3 1 1-2h2l1 2 3-1-.4-1.8 1.4-1.4 2 .2 1-3z',
  check: 'M4 12l5 5L20 6',
  warn: 'M12 3l10 18H2zM12 10v5M12 18h.01',
  x: 'M6 6l12 12M18 6L6 18',
  info: 'M12 3a9 9 0 110 18 9 9 0 010-18zM12 11v6M12 7h.01',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3',
  copy: 'M8 8h12v12H8zM4 16V4h12',
  sun: 'M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4',
  moon: 'M20 15A8 8 0 019 4a8 8 0 1011 11z',
  export: 'M12 3v12M7 8l5-5 5 5M4 15v6h16v-6',
  book: 'M4 4h7a3 3 0 013 3v14a2 2 0 00-2-2H4zM20 4h-6a3 3 0 00-3 3',
  layers: 'M12 3l9 5-9 5-9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
  rotate: 'M4 12a8 8 0 0114-5.3L20 8M20 3v5h-5M20 12a8 8 0 01-14 5.3L4 16M4 21v-5h5',
  flip: 'M12 3v18M4 7l5 5-5 5zM20 7l-5 5 5 5z',
  split: 'M4 12h6M14 12h6M10 7v10M14 7v10',
  view2d: 'M4 4h16v16H4zM4 9h16M9 9v11',
  view3d: 'M12 2l9 5v10l-9 5-9-5V7zM12 12l9-5M12 12v10M12 12L3 7',
  split2: 'M3 4h18v16H3zM12 4v16',
};

export function Icon({ name, size = 18 }: { name: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] ?? P.info} />
    </svg>
  );
}

const RIDGES: [number, number][] = [
  [98, 100], [106, 99], [114, 98], [122, 97], [130, 96], [138, 94], [146, 93], [154, 92], [162, 90], [170, 89],
  [178, 88], [186, 86], [194, 85], [210, 104], [218, 103],
];

/**
 * The ErfZero app icon (brand board, "A · Volume"): a long, low black-clad house with a timber door,
 * standing on its oak-decked erf. Light tile by default; `dark` is the night variant. Fine cladding lines
 * and mullions are left out below 64 px, as on the board.
 */
export function Logo({ size = 28, dark = false }: { size?: number; dark?: boolean }) {
  const c = dark
    ? { tile: '#1E1E1E', edge: '#1E1E1E', house: '#E9E4DA', roof: '#CFC8BA', ridge: '#C9C2B4', glass: '#4B5A66' }
    : { tile: '#F4EFE7', edge: '#E3DACC', house: '#1C1C1C', roof: '#0E0E0E', ridge: '#3A3A3A', glass: '#4F5D68' };
  const detail = size >= 64;
  return (
    <svg width={size} height={size} viewBox="0 0 256 256" role="img" aria-label="ErfZero" style={{ flexShrink: 0 }}>
      <rect x="1" y="1" width="254" height="254" rx="56" fill={c.tile} stroke={c.edge} strokeWidth="2" />
      <rect x="30" y="182" width="196" height="12" rx="2" fill="#CDBFA3" />
      <polygon points="40,118 90,110 90,184 40,184" fill={c.house} />
      <polygon points="90,100 206,86 206,184 90,184" fill={c.house} />
      <polygon points="206,106 224,103 224,184 206,184" fill={c.house} />
      {detail && (
        <g stroke={c.ridge} strokeWidth="1.2">
          {RIDGES.map(([x, y]) => <line key={x} x1={x} y1={y} x2={x} y2="182" />)}
        </g>
      )}
      <polygon points="86,98 210,84 210,90 86,104" fill={c.roof} />
      <rect x="50" y="136" width="30" height="34" fill={c.glass} />
      <rect x="104" y="124" width="50" height="46" fill={c.glass} />
      <rect x="214" y="118" width="6" height="64" fill={c.glass} />
      {detail && (
        <g stroke={c.house} strokeWidth="2">
          <line x1="65" y1="136" x2="65" y2="170" />
          <line x1="129" y1="124" x2="129" y2="170" />
        </g>
      )}
      <rect x="158" y="118" width="42" height="5" fill="#B9793F" />
      <rect x="166" y="126" width="16" height="58" fill="#B9793F" />
    </svg>
  );
}
