// The skyline (#1383): clip 3's last shot of the city turns into colour-cycled pixel art as it holds.
// docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-26: the skyline".
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { decodePng } from '../lib/png';
import { decodePixelArt, paletteAt, splitLevels, type PixelScene } from '../lib/pixel-table';
import { SKYLINE, skylineFiles, skylineShown, skylineTurn } from '../lib/pixel-skyline';
import { SKYLINE_GLSL } from '../components/stage/pixel-skyline';
import { PIXEL_GLSL } from '../components/stage/pixel-table';

const story = join(__dirname, '..');
const bytes = (p: string) => new Uint8Array(readFileSync(p));
const pub = (p: string) => join(story, 'public', p);
const sceneOf = (shape: 'wide' | 'small'): PixelScene => JSON.parse(readFileSync(pub(skylineFiles(shape).scene), 'utf8'));
const artOf = (shape: 'wide' | 'small') => decodePixelArt(bytes(pub(skylineFiles(shape).art)), sceneOf(shape));
const named = (s: PixelScene, prefix: string) => s.cycles.filter((c) => c.name.startsWith(prefix));
const steps = (c: { low: number; high: number }) => c.high - c.low + 1;
const loop = (c: { low: number; high: number; rate?: number }) => steps(c) / (c.rate ?? Infinity);

describe('the files', () => {
  it('sit in their own folder, beside the table', () => {
    expect(skylineFiles('wide')).toEqual({ art: '/scene/pixel/skyline/wide/art.png', scene: '/scene/pixel/skyline/wide/scene.json', first: '/scene/pixel/skyline/wide/first.png' });
  });
  for (const shape of ['wide', 'small'] as const) {
    it(`${shape}: art.png is indexed, the scene's size, and every index is a palette colour`, async () => {
      const png = await decodePng(bytes(pub(skylineFiles(shape).art)));
      expect(png.colorType).toBe(3);
      const art = await artOf(shape);
      expect(art.index.length).toBe(art.width * art.height);
      expect(art.index.reduce((m, i) => Math.max(m, i), 0)).toBeLessThan(art.palette.length);
      expect(art.palette.length).toBeLessThanOrEqual(256);
    });
    it(`${shape}: the cycles are separate ranges of the palette, each turning at a steady rate`, () => {
      const s = sceneOf(shape);
      const sorted = [...s.cycles].sort((a, b) => a.low - b.low);
      sorted.forEach((c, i) => {
        expect(c.high).toBeLessThan(s.palette.length);
        if (i > 0) expect(c.low).toBeGreaterThan(sorted[i - 1].high);
        expect(c.rate).toBeGreaterThan(0);
      });
    });
    it(`${shape}: has no red in its palette, so the tower lights are warm white`, () => {
      for (const [r, g, b] of sceneOf(shape).palette) expect(r > 150 && r - g > 80 && r - b > 80).toBe(false);
    });
    it(`${shape}: five motions, at the ADR's lengths and loops`, () => {
      const s = sceneOf(shape);
      const rooms = named(s, 'windows-');
      expect(rooms.length).toBeGreaterThan(0);
      for (const c of rooms) {
        expect(steps(c)).toBe(40);
        expect(loop(c)).toBeGreaterThanOrEqual(10);
        expect(loop(c)).toBeLessThanOrEqual(13);
      }
      const [street] = named(s, 'streetlights');
      expect([steps(street), loop(street)]).toEqual([12, 2.6]);
      const [beacons] = named(s, 'beacons');
      expect([steps(beacons), loop(beacons)]).toEqual([16, 2]);
      const [stars] = named(s, 'stars');
      expect([steps(stars), loop(stars)]).toEqual([20, 5]);
      for (const c of named(s, 'haze-')) expect(steps(c)).toBe(24);
    });
    it(`${shape}: a room goes dark, the wall's own dark and not black, for 2 to 2.6 seconds a loop`, () => {
      const s = sceneOf(shape);
      for (const c of named(s, 'windows-')) {
        const lit = s.palette[c.high];
        const L = (p: number[]) => p[0] + p[1] + p[2];
        const dark = s.palette.slice(c.low, c.high + 1).filter((p) => L(p) < 0.2 * L(lit));
        expect(dark.length * (loop(c) / steps(c))).toBeGreaterThan(1.5);
        expect(dark.length * (loop(c) / steps(c))).toBeLessThanOrEqual(2.6 + 1e-9);
        for (const p of dark) if (L(lit) > 60) expect(L(p)).toBeGreaterThan(0);
      }
    });
  }
  it('wide is 480 columns and small, for phones, 640', () => {
    expect(sceneOf('wide').width).toBe(480);
    expect(sceneOf('small').width).toBe(640);
  });
  it('about one star for every 450 pixels of art', async () => {
    const art = await artOf('wide');
    const [stars] = named(art, 'stars');
    const n = art.index.filter((i) => i >= stars.low && i <= stars.high).length;
    expect(n).toBeGreaterThan((art.width * art.height) / 450 - 10);
    expect(n).toBeLessThanOrEqual((art.width * art.height) / 450 + 1);
  });
});

describe("the colour-cycling rule matches EffectCraft's frames", () => {
  for (const [t, worstAllowed] of [
    [0, 4],
    [3.1, 3],
  ] as const) {
    it(`at ${t} s: the worst pixel within ${worstAllowed} levels, and all but a thousandth within 3`, async () => {
      const art = await artOf('wide');
      const frame = await decodePng(bytes(join(story, 'test', 'fixtures', 'pixel', `effectcraft-skyline-wide-${t}.png`)));
      expect([frame.width, frame.height]).toEqual([art.width, art.height]);
      const pal = paletteAt(art, t);
      let worst = 0;
      let off = 0;
      for (let i = 0; i < art.index.length; i++) {
        let w = 0;
        for (let j = 0; j < 3; j++) w = Math.max(w, Math.abs(pal[art.index[i] * 4 + j] - frame.data[i * frame.channels + j]));
        worst = Math.max(worst, w);
        if (w > 3) off++;
      }
      // On the steep steps, a room's light dropping or a beacon blinking, the grey that places a pixel in
      // its range rounds slightly off the step in EffectCraft.
      expect(worst).toBeLessThanOrEqual(worstAllowed);
      expect(off / art.index.length).toBeLessThan(0.001);
    });
  }
});

describe('turning into art as the shot holds', () => {
  const levels = splitLevels(1280, 480);
  it("turns over clip 3's last two seconds and is all art on its last frame, the one the art is made from", () => {
    expect(SKYLINE.length).toBeCloseTo(28.333, 2);
    expect(SKYLINE.to).toBe(SKYLINE.length);
    expect(SKYLINE.to - SKYLINE.from).toBeCloseTo(2, 0);
    expect(SKYLINE.from).toBeGreaterThan(25.6);
  });
  it("is the photograph until the turn starts, and all art on the clip's last frame", () => {
    expect(skylineTurn(20, levels)).toBeCloseTo(levels + 0.75);
    expect(skylineTurn(SKYLINE.from, levels)).toBeCloseTo(levels + 0.75);
    expect(skylineTurn(SKYLINE.to, levels)).toBe(0);
    expect(skylineTurn(SKYLINE.length, levels)).toBe(0);
  });
  it('runs one way only, so scrolling back plays it backwards into the footage', () => {
    let last = Infinity;
    for (let t = SKYLINE.from; t <= SKYLINE.to; t += 0.05) {
      const s = skylineTurn(t, levels);
      expect(s).toBeLessThanOrEqual(last);
      last = s;
    }
  });
  it('is drawn only from the hold on, so the clip plays untouched before it', () => {
    expect(skylineShown(SKYLINE.from - 0.01)).toBe(false);
    expect(skylineShown(SKYLINE.from)).toBe(true);
    expect(skylineShown(SKYLINE.length)).toBe(true);
  });
  it("the shader uses the table's own reveal, run backwards, with round dots", () => {
    expect(SKYLINE_GLSL).toContain('pixelTable(');
    expect(PIXEL_GLSL).toContain('uPixelReveal');
  });
  it("decodes the clip's sRGB frames itself, as three does only inside its own materials", () => {
    expect(PIXEL_GLSL).toContain('#ifdef PIXEL_DECODE_PHOTO');
  });
});
