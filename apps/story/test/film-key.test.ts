// The filmed screens' key and the mended plate (#1396). The pixels are read off the clips themselves, across the edge of a screen.
import { describe, expect, it } from 'vitest';
import { fillReflections } from '../film-mend.mjs';
import { GREEN, keyed } from '../lib/film-key';

type RGB = [number, number, number];
const px = (...v: number[]) => v.map((n) => n / 255) as RGB;
const DARK_SCREEN = px(6, 6, 6);
const WHITE_SCREEN = px(210, 210, 210);
/** Across the left edge of a screen, outside to inside: clip 1 frame 300, clip 2 frame 300 (a finger), clip 1 phone set. */
const EDGES = [
  [[19, 24, 20], [20, 21, 28], [8, 32, 8], [0, 129, 36], [21, 161, 69], [0, 177, 66]],
  [[120, 102, 87], [89, 71, 56], [31, 81, 39], [36, 85, 44], [5, 125, 44], [15, 136, 54], [2, 165, 62], [0, 175, 59]],
  [[14, 24, 16], [0, 85, 4], [46, 152, 71], [6, 182, 64], [1, 178, 59]],
].map((e) => e.map((p) => px(...p)));

describe('the key', () => {
  it('leaves no green at an edge, whatever the screen shows', () => {
    for (const s of [DARK_SCREEN, WHITE_SCREEN]) for (const edge of EDGES) for (const c of edge) {
      const [r, g, b] = keyed(c, s);
      expect(g - Math.max(r, b), `${c.map((v) => Math.round(v * 255))}`).toBeLessThanOrEqual(1 / 255);
      // Nor teal: green and blue together over the red.
      expect(Math.min(g, b) - r, `teal ${c.map((v) => Math.round(v * 255))}`).toBeLessThanOrEqual(9 / 255);
    }
  });
  it('is all screen on the flat green, and leaves skin as it was', () => {
    keyed([...GREEN], WHITE_SCREEN).forEach((v, i) => expect(v).toBeCloseTo(WHITE_SCREEN[i], 2));
    const skin = px(170, 118, 84);
    keyed(skin, WHITE_SCREEN).forEach((v, i) => expect(v).toBeCloseTo(skin[i], 5));
  });
});

describe('the mended plate', () => {
  const W = 40;
  const H = 80;
  const ui = { width: 1179, radius: 0.14 };
  const screen = [0, 0, 2556, 0.1, 0.1, 0.9, 0.1, 0.9, 0.9, 0.1, 0.9];
  const plate = (mark: number[], beside?: number[], from = 21) => {
    const f = new Uint8Array(W * H * 3);
    for (let i = 0; i < W * H; i++) f.set([20, 18, 16], i * 3);
    for (let y = 10; y < 70; y++) for (let x = 6; x < 34; x++) f.set([0, 177, 64], (y * W + x) * 3);
    f.set(mark, (40 * W + 20) * 3);
    if (beside) for (let y = 36; y < 46; y++) for (let x = from; x < from + 8; x++) f.set(beside, (y * W + x) * 3);
    fillReflections(f, W, H, screen, ui);
    return (x: number, y: number) => [...f.subarray((y * W + x) * 3, (y * W + x) * 3 + 3)];
  };
  it('fills a dark reflection inside the display', () => {
    expect(plate([48, 34, 26])(20, 40)).toEqual([0, 177, 64]);
  });
  it('keeps the shaded side of a hand, which is as dark but joined to lit skin', () => {
    expect(plate([48, 34, 26], [170, 118, 84])(20, 40)).toEqual([48, 34, 26]);
  });
  it('fills the reflection right under a thumb: three pixels from its lit skin is glass, not the thumb', () => {
    expect(plate([48, 34, 26], [170, 118, 84], 23)(20, 40)).toEqual([0, 177, 64]);
  });
  it('keeps lit skin in front, and everything outside the display', () => {
    const at = plate([170, 118, 84]);
    expect(at(20, 40)).toEqual([170, 118, 84]);
    expect(at(1, 40)).toEqual([20, 18, 16]);
  });
});
