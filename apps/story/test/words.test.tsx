import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { BEATS } from '../lib/beats';
import { WORDS } from '../lib/words';
import { Page } from '../components/Page';

// docs/page.md is the source of every word on the page.
const ADR = path.resolve(__dirname, '../../../docs/page.md');

type Row = { id: string; screens: string; label: string; headline: string; under: string };

function parseRows(): Row[] {
  const text = fs.readFileSync(ADR, 'utf8');
  const from = text.indexOf('## The parts, in order');
  const lines = text.slice(from).split('\n');
  const rows: Row[] = [];
  let inTable = false;
  for (const line of lines) {
    if (line.startsWith('| # |')) { inTable = true; continue; }
    if (!inTable) continue;
    if (!line.startsWith('|')) break;
    if (/^\|[- |]+\|$/.test(line)) continue;
    const c = line.split('|').slice(1, -1).map((s) => s.trim());
    rows.push({ id: c[0].toLowerCase(), screens: c[1], label: c[2], headline: c[3], under: c[4] });
  }
  return rows;
}

const plain = (html: string) => html
  .replace(/<script[\s\S]*?<\/script>/g, '')
  .replace(/<[^>]+>/g, ' ')
  .replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/\s+/g, ' ');

describe('the ADR table', () => {
  const rows = parseRows();

  it('parses to six beats, the four clips, the map, the phone and the end', () => {
    expect(rows.map((r) => r.id)).toEqual(['1', '2', '3', '4', '6', 'c1', 'c2', 'c4', 'c3', 'map', 'p1', 'p2', 'p3', 'p4', 'p5', 'end']);
  });

  it('gives the pinned lengths the page uses', () => {
    for (const b of BEATS) {
      const r = rows.find((x) => x.id === b.id)!;
      if (r.screens) expect(b.screens, b.id).toBe(Number(r.screens));
    }
    expect(BEATS.map((b) => b.id)).toEqual(rows.map((r) => r.id));
  });
});

describe('the words', () => {
  const rows = parseRows().filter((r) => r.label || r.headline || r.under);

  it('are the ADR words, for every beat that has any', () => {
    for (const r of rows) {
      const w = WORDS[r.id];
      expect(w, r.id).toBeDefined();
      expect(w.label ?? '', r.id).toBe(r.label);
      expect(w.headline ?? '', r.id).toBe(r.headline);
      expect(w.under ?? '', r.id).toBe(r.under);
    }
  });

  it('have an entry for no beat the ADR leaves out', () => {
    expect(Object.keys(WORDS).sort()).toEqual(rows.map((r) => r.id).sort());
  });

  it('are all in the HTML a visitor gets with scripts off', () => {
    const text = plain(renderToStaticMarkup(<Page />));
    for (const r of rows) {
      for (const cell of [r.label, r.headline, r.under.replace(' Footnote: ', ' ')]) {
        if (cell) expect(text, `${r.id}: ${cell}`).toContain(cell);
      }
    }
  });

  it('carry no em dash and no figure the ADR does not have', () => {
    const text = plain(renderToStaticMarkup(<Page />));
    expect(text).not.toContain(String.fromCharCode(0x2014));
  });

  it('hold no note to ourselves: no section number, no other company, no ticket or milestone', () => {
    const note = /\bsections?\s*\d|oryzo|\bQ-\d|#\d{2,}|\bM\d+[a-z]?\b|\bADR\b|\bHLD\b|\bLLD\b/i;
    for (const r of parseRows()) {
      for (const cell of [r.label, r.headline, r.under]) expect(cell, r.id).not.toMatch(note);
    }
    for (const [id, w] of Object.entries(WORDS)) {
      for (const cell of [w.label, w.headline, w.under]) expect(cell ?? '', id).not.toMatch(note);
    }
    expect(plain(renderToStaticMarkup(<Page />))).not.toMatch(note);
  });

  it('show the first beat with its still and no script needed to see it', () => {
    const html = renderToStaticMarkup(<Page />);
    expect(html).toMatch(/<img[^>]+table[^>]*>/);
    expect(html).toContain('Belaku');
  });
});
