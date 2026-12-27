// The pixel table (#1381): beat 1's table as pixel art, alive by colour cycling, taking shape into the
// photograph as the lantern lifts. docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-26: the
// pixel table". The art is one picture of palette indices (public/scene/pixel/<shape>/art.png); motion
// comes only from turning ranges of the palette (scene.json), Mark Ferrari's technique.
import { decodePng } from './png';
import { local } from './preload';

export type Cycle = {
  name: string;
  low: number;
  high: number;
  /** Steps a second. */
  rate?: number;
  /** A sway: the range moves back and forth by `amp` steps, once every `period` seconds. */
  sine?: { amp: number; period: number; phase: number };
};

export type PixelScene = {
  width: number;
  height: number;
  palette: [number, number, number][];
  cycles: Cycle[];
};

export type PixelArt = PixelScene & { index: Uint8Array };

/** The pixel art for each size of the set stills (Stage.tsx): 240 columns wide, 336 on a phone. */
export const pixelFiles = (shape: 'wide' | 'small') => ({ art: `/scene/pixel/${shape}/art.png`, scene: `/scene/pixel/${shape}/scene.json` });

/** The tumbler's centre in the wide still, as fractions of its width and height, and the coffee's radius as a fraction of its width. */
export const CUP = { u: 0.525, v: 0.419, r: 0.072 };

/** How far a range is turned at time t, in steps. */
export function cycleAmount(c: Cycle, t: number): number {
  if (c.sine) return c.sine.amp * Math.sin(2 * Math.PI * (t / c.sine.period + c.sine.phase));
  return (c.rate ?? 0) * t;
}

/**
 * The palette at time t, as 256 RGBA colours. A pixel at step i of a range shows the colour at step
 * i plus the range's amount, blended between the two neighbouring colours by the fraction. This is
 * Colorama in EffectCraft with a custom palette, Interpolate Palette on and each pixel's phase on a
 * stop, which is Joseph Huckaby's blend shift. `stir` turns the crema's ranges further.
 */
export function paletteAt(scene: PixelScene, t: number, stir = 0, out: Uint8Array<ArrayBufferLike> = new Uint8Array(256 * 4)): Uint8Array<ArrayBufferLike> {
  const pal = scene.palette;
  for (let i = 0; i < 256; i++) {
    const c = pal[i] ?? [0, 0, 0];
    out.set([c[0], c[1], c[2], 255], i * 4);
  }
  for (const c of scene.cycles) {
    const n = c.high - c.low + 1;
    const amount = cycleAmount(c, t) + (c.name.startsWith('crema') ? stir : 0);
    for (let i = 0; i < n; i++) {
      const a = i + amount;
      const k = Math.floor(a);
      const f = a - k;
      const c1 = pal[c.low + (((k % n) + n) % n)];
      const c2 = pal[c.low + ((((k + 1) % n) + n) % n)];
      for (let j = 0; j < 3; j++) out[(c.low + i) * 4 + j] = Math.round(c1[j] + (c2[j] - c1[j]) * f);
    }
  }
  return out;
}

/** The art with its indices kept: the PNG's own palette is not used, scene.json's is. */
export async function decodePixelArt(png: Uint8Array, scene: PixelScene): Promise<PixelArt> {
  const p = await decodePng(png);
  if (p.colorType !== 3) throw new Error('pixel table: art.png is not indexed');
  if (p.width !== scene.width || p.height !== scene.height) throw new Error('pixel table: art.png and scene.json disagree on the size');
  return { ...scene, index: p.data };
}

/** Fetches and reads one shape's art, the table's unless other files are named, or null if either file does not arrive: the table is then the photograph. */
export async function loadPixelArt(shape: 'wide' | 'small', files: { art: string; scene: string } = pixelFiles(shape)): Promise<PixelArt | null> {
  try {
    const [png, scene] = await Promise.all([
      fetch(local(files.art)).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))),
      fetch(local(files.scene)).then((r) => (r.ok ? (r.json() as Promise<PixelScene>) : Promise.reject(new Error(String(r.status))))),
    ]);
    return await decodePixelArt(new Uint8Array(png), scene);
  } catch {
    return null;
  }
}

/** How many times a cell splits in four before it is the photograph's own pixel. */
export const splitLevels = (photoWidth: number, artWidth: number) => Math.ceil(Math.log2(photoWidth / artWidth));

/**
 * How far the table has taken shape, from 0 (all pixel art) to levels + 0.75 (all photograph), on the
 * lantern's own lift (lanternState in lib/demo.ts). The 0.75 is the spread of the cells' own moments.
 */
export const revealAt = (lift: number, levels: number) => lift * (levels + 0.75);

/**
 * The stir. A stroke round the cup adds speed to the crema's turning in its direction, and friction
 * slows it back to the crema's own drift. A spring back to the start was tried and rejected: it spun the
 * spiral backwards past rest (founder, 2026-12-26). A turning spiral looks alike at every angle, so
 * nothing has to return.
 */
export const STIR = {
  /** Each second of friction keeps e^-1.2 of the speed: settled in about two seconds. */
  friction: 1.2,
  /** Steps a second. An 8-step range then turns under once a second, so it never strobes. */
  maxSpeed: 7,
  /** Speed added per unit of the stroke's turning. */
  gain: 0.12,
  /** How far from the cup a stroke still stirs, in coffee radii. */
  reach: 2,
  /** Under this speed, in steps a second, the stir has stopped. */
  rest: 0.01,
};

export type Stir = { angle: number; speed: number };

/**
 * One pointer move: where it is from the cup's centre (dx, dy) and how fast it moves (vx, vy), in coffee
 * radii and radii a second, with y down the screen. A stroke turning clockwise on the screen is positive.
 */
export function stirPush(s: Stir, m: { dx: number; dy: number; vx: number; vy: number }): Stir {
  const r2 = m.dx * m.dx + m.dy * m.dy;
  if (r2 > STIR.reach * STIR.reach) return s;
  const turning = (m.dx * m.vy - m.dy * m.vx) / Math.max(r2, 0.3);
  const push = Math.max(-30, Math.min(30, turning)) * STIR.gain;
  return { angle: s.angle, speed: Math.max(-STIR.maxSpeed, Math.min(STIR.maxSpeed, s.speed + push)) };
}

/** Time passes: the crema turns by its speed and friction slows it. */
export function stirStep(s: Stir, dt: number): Stir {
  let speed = s.speed * Math.exp(-STIR.friction * dt);
  if (Math.abs(speed) < STIR.rest) speed = 0;
  return { angle: s.angle + s.speed * dt, speed };
}
