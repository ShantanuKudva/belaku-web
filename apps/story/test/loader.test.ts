// The loader's figure is the real share of the scene's files that have arrived, and only the stage's
// first frame finishes it. docs/adr/landing-and-waitlist.md section 11, "The loader and the landing intro (#1095)".
import { describe, expect, it } from 'vitest';
import {
  FILES_SHARE,
  FILL_MIN_S,
  arrivedBytes,
  figure,
  filesFor,
  happyPlacement,
  loadTarget,
  parseManifest,
  revealRadius,
  stepShown,
  totalBytes,
} from '../lib/loader';

const manifest = { common: { '/a.js': 600, '/scene/lantern.glb': 300 }, wide: { '/w.webp': 100 }, small: { '/s.webp': 50 } };

describe('the loader manifest', () => {
  it('lists a wide screen\'s files and a phone\'s, and totals them', () => {
    expect(totalBytes(filesFor(manifest, 'wide'))).toBe(1000);
    expect(totalBytes(filesFor(manifest, 'small'))).toBe(950);
  });
  it('is read only when every size is a positive number', () => {
    expect(parseManifest(manifest)).toEqual(manifest);
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({ common: { '/a': 0 }, wide: {}, small: {} })).toBeNull();
    expect(parseManifest({ common: {}, wide: {} })).toBeNull();
    expect(parseManifest({ common: { '/a': 'x' }, wide: {}, small: {} })).toBeNull();
  });
});

describe('the real figure', () => {
  const files = filesFor(manifest, 'wide');
  it('counts the bytes of each listed file that has arrived, once, and ignores any other', () => {
    expect(arrivedBytes(files, ['/a.js', '/a.js', '/other.png'])).toBe(600);
    expect(arrivedBytes(files, [])).toBe(0);
  });
  it('is the arrived share of the total, scaled so the files alone never reach the end', () => {
    expect(loadTarget(500, 1000, false)).toBeCloseTo(0.5 * FILES_SHARE);
    expect(loadTarget(1000, 1000, false)).toBeCloseTo(FILES_SHARE);
    expect(loadTarget(1000, 1000, false)).toBeLessThan(1);
  });
  it('is finished only by the stage\'s first frame', () => {
    expect(loadTarget(0, 1000, true)).toBe(1);
    expect(loadTarget(2000, 1000, false)).toBeLessThan(1);
  });
  it('waits at nothing, and never guesses, when there is no list', () => {
    expect(loadTarget(0, 0, false)).toBe(0);
    expect(loadTarget(123, 0, false)).toBe(0);
  });
});

describe('the figure shown', () => {
  it('never runs ahead of the real figure', () => {
    let shown = 0;
    for (let i = 0; i < 200; i++) shown = stepShown(shown, 0.3, 0.05);
    expect(shown).toBe(0.3);
    expect(stepShown(0.5, 0.2, 0.05)).toBe(0.2);
  });
  it('takes at least the minimum time to fill, however fast the files arrive', () => {
    let shown = 0;
    let t = 0;
    while (shown < 1) {
      shown = stepShown(shown, 1, 0.05);
      t += 0.05;
    }
    expect(t).toBeGreaterThanOrEqual(FILL_MIN_S - 0.05);
    expect(FILL_MIN_S).toBeGreaterThanOrEqual(1.4);
  });
  it('is two digits, from 00 to 100', () => {
    expect(figure(0)).toBe('00');
    expect(figure(0.057)).toBe('05');
    expect(figure(0.999)).toBe('99');
    expect(figure(1)).toBe('100');
    expect(figure(7)).toBe('100');
  });
});

describe('the reveal', () => {
  it('opens from nothing to past the farthest corner', () => {
    expect(revealRadius(0, 800)).toBe(0);
    expect(revealRadius(1, 800)).toBeGreaterThan(800);
    expect(revealRadius(0.5, 800)).toBeLessThan(revealRadius(0.75, 800));
  });
  it('places the smiling lantern over the lit one', () => {
    const p = happyPlacement();
    // Its box is wider than the lit photograph's, because its glow is round it, and starts left of and above it.
    expect(parseFloat(p.width)).toBeGreaterThan(100);
    expect(parseFloat(p.left)).toBeLessThan(0);
    expect(parseFloat(p.top)).toBeLessThan(0);
  });
});
