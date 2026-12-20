// Keeps docs/reference/compliance-rules.md in step with the rule engine.
// Regenerate with:  UPDATE_DOCS=1 npx vitest run tests/docs.test.ts
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { CATEGORIES, DISCIPLINE, RULES } from '../src/compliance/rules';
import { PARAMS } from '../src/compliance/params';

function rulesMarkdown(): string {
  const lines: string[] = [
    '<!-- order: 32 -->',
    '# Plan check rules',
    '',
    'Every check ErfZero runs, grouped by category, with its reference. The table of parameters below lists the default values; change them per project on **Plan checks › Edit parameters**. This page is generated from the rule engine, so it always matches the app.',
    '',
  ];
  for (const cat of CATEGORIES) {
    const rules = RULES.filter((r) => r.category === cat);
    if (!rules.length) continue;
    lines.push(`## ${cat}`, '', `Discipline: ${DISCIPLINE[cat]}`, '', '| ID | Check | Reference |', '| --- | --- | --- |');
    for (const r of rules) lines.push(`| ${r.id} | ${r.title} | ${r.ref} |`);
    lines.push('');
  }
  lines.push('## Parameters and default values', '');
  for (const g of [...new Set(PARAMS.map((p) => p.group))]) {
    lines.push(`### ${g}`, '', '| Parameter | Default | Unit | Reference | Note |', '| --- | --- | --- | --- | --- |');
    for (const p of PARAMS.filter((x) => x.group === g)) lines.push(`| ${p.label} | ${p.default} | ${p.unit} | ${p.ref} | ${p.note ?? ''} |`);
    lines.push('');
  }
  lines.push(
    '## Sources and limits',
    '',
    'Default values come from the SANS 10400 deemed-to-satisfy rules as summarised in published guidance, SANS 10142-1, SANS 10252-1 and SANS 10254. Some values (for example the strip footing for double-storey work, socket distances from baths and the travel distance) vary with the edition, the site class or the installation and are marked for confirmation. The roof R-values are the SANS 10400-XA (2011) deemed-to-satisfy table; the 2021 edition changed the fenestration method, so that check is a warning. Always confirm against the current SABS editions and your municipality\'s by-laws.',
    '',
  );
  return lines.join('\n');
}

describe('documentation', () => {
  it('compliance rule reference matches the engine', () => {
    const file = path.resolve(__dirname, '../docs/reference/compliance-rules.md');
    const expected = rulesMarkdown();
    if (process.env.UPDATE_DOCS === '1') fs.writeFileSync(file, expected);
    expect(fs.readFileSync(file, 'utf8')).toBe(expected);
  });

  it('every guide linked from the index exists', () => {
    const docs = path.resolve(__dirname, '../docs');
    const index = fs.readFileSync(path.join(docs, 'index.md'), 'utf8');
    const links = [...index.matchAll(/\]\(([^)#]+\.md)\)/g)].map((m) => m[1]);
    expect(links.length).toBeGreaterThan(15);
    for (const l of links) expect(fs.existsSync(path.join(docs, l)), l).toBe(true);
  });
});
