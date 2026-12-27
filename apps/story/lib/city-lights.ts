// The skyline's lights become the map's street lights (#1390; docs/adr/landing-and-waitlist.md section 11, "The map
// ending"). Plain arithmetic on two pictures of the same size, RGBA, so a test can run it without a browser.
import { ease, fit } from './ease';

const io = ease.io;

export type Light = {
  /** Where it leaves the skyline and where it lands on the map, in pixels. */
  fx: number; fy: number; tx: number; ty: number;
  /** When it sets off, on the 0 to 1 scale of the whole turn. */
  delay: number;
};
export type CityLights = {
  width: number; height: number;
  city: Uint8ClampedArray; map: Uint8ClampedArray;
  flights: Light[];
  /** Pixels that are a lit window. */
  lit: Uint8Array;
  /** When each pixel of the map comes up. */
  rises: Float32Array;
};

/** The same picture on every visit. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => (s = (s * 16807) % 2147483647) / 2147483647;
}

const brightness = (d: Uint8ClampedArray, i: number) => (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255;

/** A window is lit when it is brighter than this. */
const LIT = 0.5;
/** The picture is cut into upright strips and lights are paired inside a strip, from the top down, so paths do not tangle. */
const STRIPS = 40;
/** The windows stay for this much of the turn while the city round them goes dark, then fly for FLIGHT. */
const LEAVE = 0.3;
const FLIGHT = 0.42;
const CELL = 8;

/** The strip's own list, or the nearest strip's that has any. */
function nearest(lists: readonly number[][], s: number): number[] {
  for (let d = 0; d < lists.length; d++) {
    if (lists[s - d]?.length) return lists[s - d];
    if (lists[s + d]?.length) return lists[s + d];
  }
  return [];
}

export function makeCityLights(city: Uint8ClampedArray, map: Uint8ClampedArray, lamps: Uint8Array, width: number, height: number, random = seeded(5)): CityLights {
  const n = width * height;
  const lit = new Uint8Array(n);
  const windows: number[][] = Array.from({ length: STRIPS }, () => []);
  const street: number[][] = Array.from({ length: STRIPS }, () => []);
  for (let i = 0; i < n; i++) {
    const s = Math.min(STRIPS - 1, Math.floor(((i % width) / width) * STRIPS));
    if (brightness(city, i) > LIT) {
      lit[i] = 1;
      windows[s].push(i);
    }
    if (lamps[i]) street[s].push(i);
  }
  const flights: Light[] = [];
  for (let s = 0; s < STRIPS; s++) {
    // A strip with no windows and no street lights has nothing to send or to reach.
    if (!windows[s].length && !street[s].length) continue;
    const from = nearest(windows, s);
    const to = nearest(street, s);
    const count = from.length && to.length ? Math.max(from.length, to.length) : 0;
    for (let k = 0; k < count; k++) {
      const a = from[Math.floor((k / count) * from.length)];
      const b = to[Math.floor((k / count) * to.length)];
      const fy = Math.floor(a / width);
      // The near lights, low in the picture, go first. A little scatter keeps them from moving as one block.
      flights.push({ fx: a % width, fy, tx: b % width, ty: Math.floor(b / width), delay: (1 - fy / height) * 0.16 + random() * 0.04 });
    }
  }
  return { width, height, city, map, flights, lit, rises: risesOf(flights, width, height) };
}

/** When each part of the map comes up: as the lights landing in its 8 by 8 cell do, on average, and smoothly from cell to cell. */
function risesOf(flights: readonly Light[], width: number, height: number): Float32Array {
  const cw = Math.ceil(width / CELL);
  const ch = Math.ceil(height / CELL);
  const sum = new Float32Array(cw * ch);
  const count = new Float32Array(cw * ch);
  for (const f of flights) {
    const c = Math.floor(f.ty / CELL) * cw + Math.floor(f.tx / CELL);
    sum[c] += LEAVE + f.delay + FLIGHT;
    count[c]++;
  }
  const at = sum.map((v, c) => (count[c] ? v / count[c] : -1));
  // A cell with no street light takes its neighbours' time, so the ground between the roads comes up with them.
  for (let pass = 0; pass < cw + ch && at.includes(-1); pass++) {
    const before = at.slice();
    for (let c = 0; c < at.length; c++) {
      if (before[c] >= 0) continue;
      const x = c % cw;
      const near = [x > 0 ? before[c - 1] : -1, x < cw - 1 ? before[c + 1] : -1, before[c - cw] ?? -1, before[c + cw] ?? -1].filter((v) => v >= 0);
      if (near.length) at[c] = near.reduce((a, b) => a + b, 0) / near.length + 0.02;
    }
  }
  const out = new Float32Array(width * height);
  const cell = (x: number, y: number) => at[Math.min(ch - 1, Math.max(0, y)) * cw + Math.min(cw - 1, Math.max(0, x))];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const gx = x / CELL - 0.5;
      const gy = y / CELL - 0.5;
      const ix = Math.floor(gx);
      const iy = Math.floor(gy);
      const u = gx - ix;
      const v = gy - iy;
      // Never so late that the map is not whole at the end of the turn.
      out[y * width + x] = Math.min(0.84, cell(ix, iy) * (1 - u) * (1 - v) + cell(ix + 1, iy) * u * (1 - v) + cell(ix, iy + 1) * (1 - u) * v + cell(ix + 1, iy + 1) * u * v);
    }
  return out;
}

/** A box blur of one channel, three pixels a step, run both ways. */
function blur(a: Float32Array, w: number, h: number, r: number): Float32Array {
  const t = new Float32Array(a.length);
  const o = new Float32Array(a.length);
  const hold = (v: number, max: number) => (v < 0 ? 0 : v > max ? max : v);
  for (let y = 0; y < h; y++) {
    let s = 0;
    for (let x = -r; x < w; x++) {
      if (x === -r) for (let k = -r; k <= r; k++) s += a[y * w + hold(x + k, w - 1)];
      else s += a[y * w + hold(x + r, w - 1)] - a[y * w + hold(x - r - 1, w - 1)];
      if (x >= 0) t[y * w + x] = s / (2 * r + 1);
    }
  }
  for (let x = 0; x < w; x++) {
    let s = 0;
    for (let y = -r; y < h; y++) {
      if (y === -r) for (let k = -r; k <= r; k++) s += t[hold(y + k, h - 1) * w + x];
      else s += t[hold(y + r, h - 1) * w + x] - t[hold(y - r - 1, h - 1) * w + x];
      if (y >= 0) o[y * w + x] = s / (2 * r + 1);
    }
  }
  return o;
}

/** Where a light is at `t`, and how far it has come. */
export function lightAt(f: Light, t: number): { x: number; y: number; done: number } {
  const done = io(fit(t, LEAVE + f.delay, LEAVE + FLIGHT + f.delay));
  return { x: Math.round(f.fx + (f.tx - f.fx) * done), y: Math.round(f.fy + (f.ty - f.fy) * done), done };
}

/** Paints the turn at `t`, 0 the skyline and 1 the map, into `out` (RGBA). */
export function paintLights(l: CityLights, t: number, out: Uint8ClampedArray): void {
  const { width: w, city, map } = l;
  const n = w * l.height;
  const dusk = 1 - io(fit(t, 0, LEAVE));
  for (let i = 0; i < n; i++) {
    const keep = l.lit[i] && t < LEAVE ? 1 : dusk;
    const up = io(fit(t, l.rises[i] - 0.04, l.rises[i] + 0.14));
    for (let c = i * 4; c < i * 4 + 3; c++) out[c] = Math.max(city[c] * keep, map[c] * up);
    out[i * 4 + 3] = 255;
  }
  if (t < LEAVE || t >= 1) return;
  const glow = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (const f of l.flights) {
    const p = lightAt(f, t);
    const a = (f.fy * w + f.fx) * 4;
    const b = (f.ty * w + f.tx) * 4;
    const q = p.y * w + p.x;
    for (let c = 0; c < 3; c++) {
      const v = city[a + c] + (map[b + c] - city[a + c]) * p.done;
      out[q * 4 + c] = Math.max(out[q * 4 + c], v);
      glow[c][q] += v * (1 - p.done);
    }
  }
  // A soft glow round the moving lights, gone once they land.
  glow.forEach((g, c) => {
    const soft = blur(blur(g, w, l.height, 2), w, l.height, 2);
    for (let i = 0; i < n; i++) out[i * 4 + c] += soft[i] * 0.9;
  });
}
