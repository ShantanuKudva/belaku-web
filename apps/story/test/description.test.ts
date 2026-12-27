// What a tab, a search result and a shared link say (docs/page.md, "The page's description").
import { readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import sharp from 'sharp';

const story = new URL('..', import.meta.url).pathname;
const words = readFileSync(`${story}../../docs/page.md`, 'utf8');
const layout = readFileSync(`${story}app/layout.tsx`, 'utf8');
const said = (key: string) => words.match(new RegExp(`^- ${key}: (.+)$`, 'm'))![1];

describe('the page description', () => {
  it('is the one in docs/page.md, and short enough for a search result to show whole', () => {
    for (const k of ['Title', 'Description']) expect(layout).toContain(said(k));
    expect(said('Description').length).toBeLessThanOrEqual(160);
  });
  it('has a preview picture at the size and weight chat apps take', async () => {
    const card = `${story}app/opengraph-image.jpg`;
    const { width, height } = await sharp(card).metadata();
    expect([width, height]).toEqual([1200, 630]);
    expect(statSync(card).size).toBeLessThan(300_000);
  });
});
