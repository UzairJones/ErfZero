// In-app guides: the Markdown files in /docs are bundled and rendered here.
import { useEffect, useMemo, useRef } from 'react';
import { marked } from 'marked';
import { useStore } from '../state/store';
import { erf } from '../bridge';
import { option } from './controls';

const raw = import.meta.glob('../../docs/**/*.md', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const images = import.meta.glob('../../docs/images/*.{png,jpg,svg}', { query: '?url', import: 'default', eager: true }) as Record<string, string>;

interface Page {
  id: string;
  title: string;
  group: string;
  order: number;
  md: string;
}

function slug(path: string): string {
  return path.replace(/^.*\/docs\//, '').replace(/\.md$/, '');
}

const PAGES: Page[] = Object.entries(raw).map(([path, md]) => {
  const id = slug(path);
  const title = md.match(/^#\s+(.+)$/m)?.[1] ?? id;
  const front = md.match(/^<!--\s*order:\s*(\d+)\s*-->/);
  const group = id.startsWith('guides/') ? 'Guides' : id.startsWith('reference/') ? 'Reference' : 'Start here';
  return { id, title, group, order: front ? Number(front[1]) : 99, md };
}).sort((a, b) => a.order - b.order || a.title.localeCompare(b.title));

const GROUPS = ['Start here', 'Guides', 'Reference'];

function render(md: string, fromId: string): string {
  const html = marked.parse(md.replace(/^<!--.*?-->\s*/s, ''), { async: false }) as string;
  const base = fromId.includes('/') ? fromId.slice(0, fromId.lastIndexOf('/') + 1) : '';
  return html
    .replace(/<img src="([^"]+)"/g, (_m, src: string) => {
      const name = src.split('/').pop() ?? '';
      const hit = Object.entries(images).find(([k]) => k.endsWith(`/${name}`));
      return `<img loading="lazy" src="${hit ? hit[1] : src}"`;
    })
    .replace(/<a href="([^"]+)"/g, (_m, href: string) => {
      if (/^https?:/.test(href)) return `<a data-external="${href}" href="#"`;
      const target = href.replace(/^\.\//, '').replace(/#.*$/, '');
      const resolved = target.startsWith('../') ? target.replace(/^\.\.\//, '') : base + target;
      return `<a data-page="${resolved.replace(/\.md$/, '')}" href="#"`;
    });
}

export function GuidesTab() {
  const page = useStore((s) => s.guidePage);
  const openGuide = useStore((s) => s.openGuide);
  const current = PAGES.find((p) => p.id === page) ?? PAGES.find((p) => p.id === 'index') ?? PAGES[0];
  const html = useMemo(() => (current ? render(current.md, current.id) : ''), [current]);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    ref.current?.scrollTo(0, 0);
  }, [current?.id]);
  const onClick = (e: React.MouseEvent) => {
    const a = (e.target as HTMLElement).closest('a');
    if (!a) return;
    e.preventDefault();
    const ext = a.getAttribute('data-external');
    if (ext) void erf.openExternal(ext);
    const pg = a.getAttribute('data-page');
    if (pg) openGuide(PAGES.some((p) => p.id === pg) ? pg : pg.replace(/^.*\//, 'guides/'));
  };
  return (
    <div className="split-tab guides">
      <aside className="list-pane">
        {GROUPS.map((g) => (
          <div key={g}>
            <div className="group-title">{g}</div>
            <ul className="item-list" role="listbox" aria-label={g}>
              {PAGES.filter((p) => p.group === g).map((p) => (
                <li key={p.id} className={p.id === current?.id ? 'active' : ''} {...option(() => openGuide(p.id), p.id === current?.id)}>{p.title}</li>
              ))}
            </ul>
          </div>
        ))}
      </aside>
      <main className="detail-pane doc" ref={ref} onClick={onClick}>
        <article className="markdown" dangerouslySetInnerHTML={{ __html: html }} />
      </main>
    </div>
  );
}
