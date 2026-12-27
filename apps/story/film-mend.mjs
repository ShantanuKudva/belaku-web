// Mends a green plate (#1396): a finger reflected in the dark glass was keyed as if it stood in front of the screen, and
// showed as dark marks across the app. A reflection is dark and skin is not, so whatever is dark inside the display
// becomes green again, unless it is the shaded side of a hand: dark that is joined to lit skin, within SHADE. Only for shots named in make-clips.mjs: elsewhere a dark thing in front, a pocket's edge, is real.

/** A reflection in clip 4 stays under the first of these and lit skin over the second, of 255 in the brightest channel. */
const DARK = [62, 88];
/**
 * How far, in pixels, a hand's own shade reaches from its lit skin: one pixel, since at 7 the reflection under the thumb
 * was kept as a dark rim round it (founder, 2026-12-27: "the thumb shade is still there"). The exception is at the foot of the screen on the left,
 * where the holding palm curves away from the light.
 */
const SHADE = 1;
const PALM_SHADE = 30;
/** The foot of the screen starts here, in shares of its rows. Higher up, the thumb's reflection reaches the palm and showed as a notch beside it. */
const PALM_FROM = 0.86;
/** Lit skin is a patch at least this many pixels big: a bright speck in a reflection is not a hand. */
const HAND = 60;
const GREEN = [0, 177, 64];

/** @param {number} v @param {number} a @param {number} b */
const ramp = (v, a, b) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };

/**
 * Signed distance to the rounded display in screenshot pixels, negative inside.
 * @param {number} x @param {number} y @param {readonly [number, number]} rows @param {{ width: number, radius: number }} ui
 */
export function outside(x, y, rows, ui) {
  const r = ui.width * ui.radius;
  const dx = Math.max(r - x, x - (ui.width - r));
  const dy = Math.max(rows[0] + r - y, y - (rows[1] - r));
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

/**
 * Takes a point of the frame to the screen's unit square, for corners TL TR BR BL.
 * @param {readonly number[]} c @returns {(x: number, y: number) => [number, number]}
 */
export function toScreen([x0, y0, x1, y1, x2, y2, x3, y3]) {
  const [dx1, dx2, dx3] = [x1 - x2, x3 - x2, x0 - x1 + x2 - x3];
  const [dy1, dy2, dy3] = [y1 - y2, y3 - y2, y0 - y1 + y2 - y3];
  const det = dx1 * dy2 - dx2 * dy1;
  const g = (dx3 * dy2 - dx2 * dy3) / det;
  const h = (dx1 * dy3 - dx3 * dy1) / det;
  const [a, b, d, e] = [x1 - x0 + g * x1, x3 - x0 + h * x3, y1 - y0 + g * y1, y3 - y0 + h * y3];
  // Solves x (g u + h v + 1) = a u + b v + x0 and the same in y.
  return (x, y) => {
    const [p, q, r, s] = [a - g * x, b - h * x, d - g * y, e - h * y];
    const k = p * s - q * r;
    return [((x - x0) * s - (y - y0) * q) / k, ((y - y0) * p - (x - x0) * r) / k];
  };
}

/**
 * Calls `each` for every pixel in or near a screen, with its place in screenshot pixels.
 * @param {number} width @param {number} height @param {readonly number[]} screen [image, first row, last row, ...corners], as in c<n>.json
 * @param {{ width: number, radius: number }} ui @param {(i: number, x: number, y: number, out: number) => void} each
 */
export function overScreen(width, height, [, row0, row1, ...corners], ui, each) {
  const at = toScreen(corners);
  const xs = corners.filter((_, i) => i % 2 === 0).map((v) => v * width);
  const ys = corners.filter((_, i) => i % 2 === 1).map((v) => v * height);
  for (let y = Math.max(0, Math.floor(Math.min(...ys)) - 3); y < Math.min(height, Math.max(...ys) + 3); y++)
    for (let x = Math.max(0, Math.floor(Math.min(...xs)) - 3); x < Math.min(width, Math.max(...xs) + 3); x++) {
      const [u, v] = at((x + 0.5) / width, (y + 0.5) / height);
      const px = u * ui.width;
      const py = row0 + v * (row1 - row0);
      each(y * width + x, px, py, outside(px, py, [row0, row1], ui));
    }
}

/**
 * Fills the reflections in one RGB frame, in place.
 * @param {Uint8Array} rgb @param {number} width @param {number} height @param {readonly number[]} screen @param {{ width: number, radius: number }} ui
 */
export function fillReflections(rgb, width, height, screen, ui) {
  const glass = Math.hypot((screen[5] - screen[3]) * width, (screen[6] - screen[4]) * height);
  /** @type {{ p: number, k: number, front: number[] }[]} */
  const dark = [];
  // Every pixel that is not green, and how far it is from lit skin going only through pixels that are not green.
  /** @type {Map<number, number>} */
  const reach = new Map();
  /** @type {Set<number>} */
  const palm = new Set();
  /** @type {number[]} */
  let edge = [];
  overScreen(width, height, screen, ui, (i, x, y, out) => {
    if (x < ui.width * 0.55 && y > screen[1] + (screen[2] - screen[1]) * PALM_FROM) palm.add(i);
    // One pixel of soft edge, as the comp's own mask has.
    const inside = Math.min(1, Math.max(0, 0.5 - (out / ui.width) * glass));
    if (!inside) return;
    const p = i * 3;
    const m = Math.min(1, Math.max(0, (rgb[p + 1] - Math.max(rgb[p], rgb[p + 2])) / (GREEN[1] - GREEN[2])));
    if (m > 0.98) return;
    const front = [0, 1, 2].map((c) => Math.max(0, (rgb[p + c] - m * GREEN[c]) / (1 - m)));
    const bright = Math.max(...front);
    if (m < 0.5) reach.set(i, Infinity);
    if (m < 0.5 && inside === 1 && bright > DARK[1]) edge.push(i);
    dark.push({ p, k: inside * (1 - ramp(bright, DARK[0], DARK[1])) * (1 - m), front });
  });
  const lit = new Set(edge);
  edge = [];
  for (const first of lit) {
    lit.delete(first);
    const patch = [first];
    for (const i of patch) for (const j of [i - 1, i + 1, i - width, i + width]) if (lit.delete(j)) patch.push(j);
    if (patch.length >= HAND) edge.push(...patch);
  }
  for (const i of edge) reach.set(i, 0);
  for (let d = 1; d <= PALM_SHADE && edge.length; d++) {
    /** @type {number[]} */
    const next = [];
    for (const i of edge) for (const j of [i - 1, i + 1, i - width, i + width]) if ((reach.get(j) ?? 0) > d && (d <= SHADE || palm.has(j))) { reach.set(j, d); next.push(j); }
    edge = next;
  }
  // The rim of a hand is part green, so it goes with the pixels beside it.
  /** @param {number} i */
  const hand = (i) => [i, i - 1, i + 1, i - width, i + width].some((j) => (reach.get(j) ?? Infinity) < Infinity);
  for (const { p, k, front } of dark) if (!hand(p / 3)) for (let c = 0; c < 3; c++) rgb[p + c] = Math.round(rgb[p + c] + k * (GREEN[c] - front[c]));
}
