// The pixel table (#1381): beat 1's table as colour-cycled pixel art that takes shape as the lantern lifts.
// docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-26: the pixel table".
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '../lib/png';
import {
  CUP,
  STIR,
  cycleAmount,
  decodePixelArt,
  paletteAt,
  revealAt,
  splitLevels,
  stirPush,
  stirStep,
  type PixelScene,
} from '../lib/pixel-table';
import { lanternState } from '../lib/demo';
import { SMALL, WIDE } from '../loader-files.mjs';

const story = join(__dirname, '..');
const pixel = join(story, 'public', 'scene', 'pixel');
const bytes = (p: string) => new Uint8Array(readFileSync(p));
const sceneOf = (shape: string): PixelScene => JSON.parse(readFileSync(join(pixel, shape, 'scene.json'), 'utf8'));
const artOf = (shape: string) => decodePixelArt(bytes(join(pixel, shape, 'art.png')), sceneOf(shape));

describe('the files', () => {
  for (const shape of ['wide', 'small']) {
    it(`${shape}: art.png is indexed, the scene's size, and every index is a palette colour`, async () => {
      const png = await decodePng(bytes(join(pixel, shape, 'art.png')));
      expect(png.colorType).toBe(3);
      const art = await artOf(shape);
      expect([art.width, art.height]).toEqual([png.width, png.height]);
      expect(art.index.length).toBe(art.width * art.height);
      expect(Math.max(...art.index)).toBeLessThan(art.palette.length);
      expect(art.palette.length).toBeLessThanOrEqual(256);
    });
    it(`${shape}: the cycles are separate ranges of the palette, each with a rate or a sine`, () => {
      const s = sceneOf(shape);
      const sorted = [...s.cycles].sort((a, b) => a.low - b.low);
      sorted.forEach((c, i) => {
        expect(c.high).toBeGreaterThanOrEqual(c.low);
        expect(c.high).toBeLessThan(s.palette.length);
        if (i > 0) expect(c.low).toBeGreaterThan(sorted[i - 1].high);
        expect((c.rate !== undefined) !== (c.sine !== undefined)).toBe(true);
      });
      expect(s.cycles.filter((c) => c.name.startsWith('crema')).length).toBe(4);
    });
    it(`${shape}: has no red in its palette`, () => {
      for (const [r, g, b] of sceneOf(shape).palette) expect(r > 150 && r - g > 80 && r - b > 80).toBe(false);
    });
  }
  it('wide is 240 columns and small, for phones, 336', () => {
    expect(sceneOf('wide').width).toBe(240);
    expect(sceneOf('small').width).toBe(336);
  });
});

describe("the colour-cycling rule, shared with EffectCraft's Colorama", () => {
  const scene: PixelScene = {
    width: 1,
    height: 1,
    palette: [
      [0, 0, 0],
      [100, 0, 0],
      [200, 0, 0],
      [0, 100, 0],
      [9, 9, 9],
    ],
    cycles: [{ name: 'a', low: 0, high: 2, rate: 1 }],
  };
  it('a step at a whole amount shows the colour that many steps on, wrapping round the range', () => {
    const p = paletteAt(scene, 1);
    expect([...p.slice(0, 12)]).toEqual([100, 0, 0, 255, 200, 0, 0, 255, 0, 0, 0, 255]);
  });
  it('a fraction blends the two neighbouring colours', () => {
    expect(paletteAt(scene, 0.5)[0]).toBe(50);
  });
  it('colours outside every range stay as they are', () => {
    expect([...paletteAt(scene, 7.3).slice(16, 20)]).toEqual([9, 9, 9, 255]);
  });
  it('a sine moves a range back and forth by its amplitude', () => {
    const c = { name: 's', low: 0, high: 11, sine: { amp: 1.5, period: 5, phase: 0 } };
    expect(cycleAmount(c, 0)).toBeCloseTo(0);
    expect(cycleAmount(c, 1.25)).toBeCloseTo(1.5);
    expect(cycleAmount(c, 3.75)).toBeCloseTo(-1.5);
  });
  it('the stir turns only the crema', () => {
    const s: PixelScene = { ...scene, cycles: [{ name: 'crema-0', low: 0, high: 2, rate: 0 }, { name: 'sway-a', low: 3, high: 4, rate: 0 }] };
    const p = paletteAt(s, 0, 1);
    expect(p[0]).toBe(100);
    expect(p[12]).toBe(0);
    expect(p[13]).toBe(100);
  });
  for (const t of [0, 3.1]) {
    it(`matches a frame EffectCraft rendered at ${t} s: within two levels, and all but a thousandth within one`, async () => {
      const art = await artOf('wide');
      const frame = await decodePng(bytes(join(story, 'test', 'fixtures', 'pixel', `effectcraft-wide-${t}.png`)));
      const pal = paletteAt(art, t);
      let worst = 0;
      let two = 0;
      for (let i = 0; i < art.index.length; i++) {
        let w = 0;
        for (let j = 0; j < 3; j++) w = Math.max(w, Math.abs(pal[art.index[i] * 4 + j] - frame.data[i * frame.channels + j]));
        worst = Math.max(worst, w);
        if (w > 1) two++;
      }
      // The page rounds each blended colour to a byte; on the dust's steep steps that can land a level
      // from EffectCraft's own rounding.
      expect(worst).toBeLessThanOrEqual(2);
      expect(two / art.index.length).toBeLessThan(0.001);
    });
  }
});

describe('taking shape as the lantern lifts', () => {
  it('splits each cell until it is the photograph: three times on a wide screen, twice on a phone', () => {
    expect(splitLevels(1920, 240)).toBe(3);
    expect(splitLevels(1024, 336)).toBe(2);
  });
  it('has not started while the lantern sits in the header, and is done when it leads', () => {
    expect(revealAt(lanternState(0.05).lift, 3)).toBe(0);
    expect(revealAt(lanternState(0.28).lift, 3)).toBeCloseTo(3.75);
    expect(revealAt(lanternState(0.18).lift, 3)).toBeGreaterThan(0);
  });
});

describe('the stir', () => {
  it('a stroke round the cup speeds the crema up in its direction: clockwise one way, anticlockwise the other', () => {
    const clockwise = stirPush({ angle: 0, speed: 0 }, { dx: 1, dy: 0, vx: 0, vy: 4 });
    const anti = stirPush({ angle: 0, speed: 0 }, { dx: 1, dy: 0, vx: 0, vy: -4 });
    expect(clockwise.speed).toBeGreaterThan(0);
    expect(anti.speed).toBeLessThan(0);
  });
  it('ignores a pointer more than two coffee radii from the cup', () => {
    expect(stirPush({ angle: 0, speed: 0 }, { dx: 2.1, dy: 0, vx: 0, vy: 40 }).speed).toBe(0);
  });
  it('never turns faster than 7 steps a second', () => {
    let s = { angle: 0, speed: 0 };
    for (let i = 0; i < 100; i++) s = stirPush(s, { dx: 1, dy: 0, vx: 0, vy: 40 });
    expect(s.speed).toBe(STIR.maxSpeed);
    expect(STIR.maxSpeed).toBe(7);
  });
  it('slows by friction to rest in about two seconds and never turns back', () => {
    let s = { angle: 0, speed: STIR.maxSpeed };
    let last = s.angle;
    for (let i = 0; i < 120; i++) {
      s = stirStep(s, 1 / 60);
      expect(s.angle).toBeGreaterThanOrEqual(last);
      last = s.angle;
    }
    expect(s.speed).toBeCloseTo(STIR.maxSpeed * Math.exp(-2.4), 2);
    for (let i = 0; i < 600; i++) s = stirStep(s, 1 / 60);
    expect(s.speed).toBe(0);
  });
  it('knows where the cup is in the wide still', () => {
    expect(CUP).toEqual({ u: 0.525, v: 0.419, r: 0.072 });
  });
});

describe('the page', () => {
  it("the loader counts the pixel files with the stills of each screen's size", () => {
    for (const f of ['art.png', 'scene.json']) {
      expect(WIDE).toContain(`/scene/pixel/wide/${f}`);
      expect(SMALL).toContain(`/scene/pixel/small/${f}`);
    }
  });
  const css = readFileSync(join(story, 'app', 'globals.css'), 'utf8');
  it('in live mode the picture under the canvas is the pixel art, crisp; the stills layout keeps the photograph', () => {
    expect(css).toMatch(/html\[data-mode='live'\] \.beat\[data-beat='1'\] \.plate picture \{[^}]*url\('\/scene\/pixel\/wide\/first\.png'\)/);
    expect(css).toMatch(/url\('\/scene\/pixel\/small\/first\.png'\)/);
    expect(css).toContain('image-rendering: pixelated');
  });
  it('the large wordmark sits on a soft dark shade that leaves with its letters', () => {
    expect(css).toContain('radial-gradient(closest-side, rgb(12 9 6 / 0.72), rgb(12 9 6 / 0.45) 55%, rgb(12 9 6 / 0))');
    expect(css).toMatch(/opacity: calc\(1 - var\(--pout, 0\)\)/);
  });
});
