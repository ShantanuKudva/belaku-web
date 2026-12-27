// The app screen stills (#919): every screen the page names has a still or an outline, every still
// comes from a screen that docs/page.md marks approved, and the stills stay inside their weight limit.
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { HEIGHT, MAX_STILL_BYTES, MAX_TOTAL_BYTES, SCREENS, WIDTH } from '../screens.mjs';

const root = path.join(__dirname, '..', '..', '..');
const pub = path.join(__dirname, '..', 'public', 'screens');

/** The "App screen" cell of each beat in docs/page.md, by beat number. The clip rows (C1 to C4) name screens by W-id, so the clip ticket covers them. */
async function adrScreens() {
  const adr = await fs.readFile(path.join(root, 'docs/page.md'), 'utf8');
  const out = new Map<string, string>();
  for (const line of adr.split('\n')) {
    const c = line.split('|').map((x) => x.trim());
    if (c.length === 8 && /^\d+[a-e]?$/.test(c[1]!) && c[6] !== undefined) out.set(c[1]!, c[6]);
  }
  return out;
}

/** Status of each docs/page.md row whose first cell is exactly a screen id. */
async function lockStatus() {
  const lock = await fs.readFile(path.join(root, 'docs/page.md'), 'utf8');
  const out = new Map<string, string>();
  for (const line of lock.split('\n')) {
    const c = line.split('|').map((x) => x.trim());
    if (/^W-\d+$/.test(c[1] ?? '')) out.set(c[1]!, c[3]!);
  }
  return out;
}

const norm = (s: string) => s.toLowerCase().replace(/’/g, "'");

describe('the app screen stills', () => {
  it('covers every screen section 8 names, beat by beat', async () => {
    const cells = await adrScreens();
    // Beats 1 to 4 and 6; the clips name theirs by W-id, and beats 12 to 15 were removed on 2026-12-26.
    expect(cells.size).toBeGreaterThanOrEqual(5);
    for (const [beat, cell] of cells) {
      if (cell === '' || /^none$/i.test(cell)) continue;
      const named = SCREENS.filter((s) => s.beats.includes(beat));
      expect(named.length, `beat ${beat}: ${cell}`).toBeGreaterThan(0);
      for (const s of named) expect(norm(cell), `beat ${beat} names ${s.name}`).toContain(norm(s.name).replace(/^the /, ''));
    }
    for (const s of SCREENS) for (const b of s.beats) expect(cells.has(b), `${s.key} is on beat ${b}`).toBe(true);
  });

  it('has a webp at the phone size for every screen', async () => {
    for (const s of SCREENS) {
      const meta = await sharp(path.join(pub, `${s.key}.webp`)).metadata();
      expect([s.key, meta.format, meta.width, meta.height]).toEqual([s.key, 'webp', WIDTH, HEIGHT]);
    }
  });

  it('makes a still only from a screen docs/page.md marks approved, and an outline from one it does not', async () => {
    const lock = await lockStatus();
    for (const s of SCREENS) {
      const status = lock.get(s.locked);
      expect(status, `${s.locked} is in docs/page.md`).toBeDefined();
      if (s.capture) {
        expect(status, `${s.key} is a still from ${s.capture}`).toBe('approved');
        expect(s.capture.startsWith(s.locked.toLowerCase().replace('-', '')), `${s.capture} is a ${s.locked} frame`).toBe(true);
      } else {
        expect(status, `${s.key} is an outline`).not.toBe('approved');
      }
    }
  });

  it('keeps each still and all of them under the weight limit', async () => {
    let total = 0;
    for (const s of SCREENS) {
      const size = (await fs.stat(path.join(pub, `${s.key}.webp`))).size;
      expect(size, s.key).toBeLessThanOrEqual(MAX_STILL_BYTES);
      total += size;
    }
    expect(total).toBeLessThanOrEqual(MAX_TOTAL_BYTES);
  });
});
