// What a visitor sees of the stills layout, of the header's wordmark and of the scroll hint, read from a real browser's computed style and boxes
// (test/browser.tsx), not from the stylesheet's text. A defect found in review of #922: the SCROLL hint stood over the last line of a beat's
// words on a phone. The cream beat 14 and its dark wordmark went with beats 12 to 15 (#1387).
import { describe, expect, it } from 'vitest';
import { haveChrome, withPage } from './browser';

const TIMEOUT = 60_000;
const ink = /rgb\((\d+), (\d+), (\d+)\)/;
const channel = (v: number) => { const c = v / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const luminance = (rgb: string) => { const m = ink.exec(rgb); if (!m) throw new Error(`not an rgb colour: ${rgb}`); return 0.2126 * channel(+m[1]) + 0.7152 * channel(+m[2]) + 0.0722 * channel(+m[3]); };
const contrast = (a: string, b: string) => { const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };

describe.skipIf(!haveChrome)('the stills layout (Reduce Motion, a weak phone, scripts off)', () => {
  it('keeps the wordmark cream, and readable, on the dark beats', async () => {
    await withPage({ width: 390, height: 844, html: { 'data-mode': 'stills', 'data-beat': 'map' } }, async (page) => {
      const mark = await page.locator('#top .mark').evaluate((el) => getComputedStyle(el).color);
      expect(contrast(mark, 'rgb(11, 15, 26)')).toBeGreaterThanOrEqual(4.5);
    });
  }, TIMEOUT);
  it('turns the wordmark dark on the cream page', async () => {
    await withPage({ width: 390, height: 844, html: { 'data-mode': 'stills', 'data-beat': 'end' } }, async (page) => {
      const mark = await page.locator('#top .mark').evaluate((el) => getComputedStyle(el).color);
      const note = await page.locator('.beat[data-beat="end"] .credits').evaluate((el) => getComputedStyle(el).color);
      for (const c of [mark, note]) expect(contrast(c, 'rgb(245, 239, 226)')).toBeGreaterThanOrEqual(4.5);
    });
  }, TIMEOUT);
  it('lets the header scroll away with scripts off, since nothing then says which beat is under it', async () => {
    await withPage({ width: 390, height: 844 }, async (page) => {
      expect(await page.locator('#top').evaluate((el) => getComputedStyle(el).position)).toBe('absolute');
    });
    await withPage({ width: 390, height: 844, html: { 'data-mode': 'stills', 'data-beat': '1' } }, async (page) => {
      expect(await page.locator('#top').evaluate((el) => getComputedStyle(el).position)).toBe('fixed');
    });
  }, TIMEOUT);
});

describe.skipIf(!haveChrome)('the scroll hint on a phone', () => {
  const live = { 'data-mode': 'live', 'data-stage': 'ready', 'data-scrub': '', 'data-idle': '' };
  it.each([[390, 844], [360, 640], [320, 568]])('stands clear of the words of every beat, the last clip, the map and the phone included, at %i by %i', async (w, h) => {
    await withPage({ width: w, height: h, html: live }, async (page) => {
      const hint = await page.locator('.scroll-hint').evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; });
      const lines = await page.evaluate(() => {
        const out: { beat: string; top: number; bottom: number; left: number; right: number }[] = [];
        for (const beat of document.querySelectorAll<HTMLElement>('#story .beat')) {
          const range = document.createRange();
          range.selectNodeContents(beat.querySelector('.words') as HTMLElement);
          for (const r of range.getClientRects()) if (r.width > 0 && r.height > 0) out.push({ beat: beat.dataset.beat ?? '', top: r.top, bottom: r.bottom, left: r.left, right: r.right });
        }
        return out;
      });
      expect(lines.map((l) => l.beat)).toEqual(expect.arrayContaining(['c3', 'map', 'p1', 'p5', 'end']));
      // The hint never shows on the last page (IdleHint), whose buttons use that room.
      const over = lines.filter((l) => l.beat !== 'end' && l.left < hint.right && l.right > hint.left && l.top < hint.bottom && l.bottom > hint.top).map((l) => l.beat);
      expect([...new Set(over)]).toEqual([]);
      // And it is on the screen, whole.
      expect(hint.bottom).toBeLessThanOrEqual(h);
      expect(hint.top).toBeGreaterThanOrEqual(0);
    });
  }, TIMEOUT);
});
