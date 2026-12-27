// The loader's figure is the real share of the scene's files that have arrived, and only the stage's
// first frame finishes it. docs/adr/landing-and-waitlist.md section 11, "The loader and the landing intro (#1095)".
import { describe, expect, it } from 'vitest';
import {
  FILES_SHARE,
  FILL_MIN_S,
  GIVE_UP_S,
  STUCK_S,
  arrivedBytes,
  figure,
  filesFor,
  givesUp,
  laterFilesFor,
  happyPlacement,
  loadTarget,
  parseManifest,
  revealRadius,
  stepShown,
  totalBytes,
} from '../lib/loader';

const manifest = { common: { '/a.js': 600, '/scene/lantern.glb': 300 }, wide: { '/w.webp': 100 }, small: { '/s.webp': 50 }, later: { '/map.json': 5 }, laterWide: { '/crossing.webp': 7 }, laterSmall: { '/crossing-s.webp': 3 }, clipsWide: { '/c1.mp4': 500 }, clipsPhone: { '/c1-s.mp4': 90 } };

describe('the loader manifest', () => {
  it('lists a wide screen\'s files and a phone\'s, and totals them', () => {
    expect(totalBytes(filesFor(manifest, 'wide'))).toBe(1000);
    expect(totalBytes(filesFor(manifest, 'small'))).toBe(950);
  });
  it('is read only when every size is a positive number', () => {
    expect(parseManifest(manifest)).toEqual(manifest);
    expect(parseManifest(null)).toBeNull();
    expect(parseManifest({ ...manifest, later: { '/a': 0 } })).toBeNull();
    expect(parseManifest({ common: {}, wide: {} })).toBeNull();
    expect(parseManifest({ ...manifest, common: { '/a': 'x' } })).toBeNull();
  });
  it('lists the later scenes\' files at this screen\'s sizes, with the videos last', () => {
    expect(Object.keys(laterFilesFor(manifest, 'wide', 'wide'))).toEqual(['/crossing.webp', '/map.json', '/c1.mp4']);
    // A strong phone takes the large stills and still the phone's clips.
    expect(Object.keys(laterFilesFor(manifest, 'wide', 'phone'))).toEqual(['/crossing.webp', '/map.json', '/c1-s.mp4']);
    expect(Object.keys(laterFilesFor(manifest, 'small', 'phone'))).toEqual(['/crossing-s.webp', '/map.json', '/c1-s.mp4']);
  });
});

describe('the real figure', () => {
  const files = filesFor(manifest, 'wide');
  it('counts the bytes of each listed file that has arrived, once, and ignores any other', () => {
    expect(arrivedBytes(files, ['/a.js', '/a.js', '/other.png'])).toBe(600);
    expect(arrivedBytes(files, [])).toBe(0);
  });
  it('is the arrived share of the total, scaled so the files alone never reach the end', () => {
    expect(loadTarget(500, 1000, false, false)).toBeCloseTo(0.5 * FILES_SHARE);
    expect(loadTarget(1000, 1000, false, true)).toBeCloseTo(FILES_SHARE);
    expect(loadTarget(1000, 1000, false, true)).toBeLessThan(1);
  });
  it('is finished only by the stage\'s first frame and the last file together', () => {
    expect(loadTarget(1000, 1000, true, true)).toBe(1);
    expect(loadTarget(2000, 1000, false, true)).toBeLessThan(1);
    expect(loadTarget(900, 1000, true, false)).toBeLessThan(FILES_SHARE);
  });
  it('waits while files keep coming, and gives up when nothing has come for a while or it has been too long', () => {
    expect(givesUp(STUCK_S + 20, 1)).toBe(false);
    expect(givesUp(STUCK_S + 1, STUCK_S + 1)).toBe(true);
    expect(givesUp(GIVE_UP_S + 1, 0)).toBe(true);
  });
  it('waits at nothing, and never guesses, when there is no list', () => {
    expect(loadTarget(0, 0, false, false)).toBe(0);
    expect(loadTarget(123, 0, false, false)).toBe(0);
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
