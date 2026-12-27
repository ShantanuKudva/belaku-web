// Trims the app's face files (guide-eyes.json, guide-mouth.json) to the sections the story page plays.
// Frame numbers do not move: a keyframe stays if the frames of a kept section lie between it and its
// neighbour, so every kept frame is interpolated from the same two keyframes as in the original, and
// the markers keep their names and times. The test in test/face-trim.test.ts holds this.

/**
 * Calm, the happy section with the body held still (the globe moves in 3D), curious, and their loops; and the
 * patient and searching faces of the proud bounce and the shy thank-you (lib/moments.ts), still versions.
 */
export const KEPT_SECTIONS = ['calm', 'calm.loop', 'happy.still', 'happy.still.loop', 'curious', 'curious.loop', 'patient.still', 'patient.still.loop', 'searching.still'];

/** The frame ranges [first, last] of the kept sections in a Lottie file. */
export function keptRanges(/** @type {{ markers: { cm: string, tm: number, dr: number }[] }} */ data) {
  return data.markers.filter((/** @type {{ cm: string }} */ m) => KEPT_SECTIONS.includes(m.cm)).map((m) => /** @type {[number, number]} */ ([m.tm, m.tm + m.dr]));
}

const isKeyframes = (/** @type {unknown} */ v) => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object' && v[0] !== null && !Array.isArray(v[0]) && typeof v[0].t === 'number' && 's' in v[0];

/**
 * The keyframes a kept frame is interpolated from. Frame `f` sits in the interval from the last
 * keyframe at or before it to the next, so a keyframe stays if it bounds an interval that holds a
 * kept frame. Before the first keyframe and after the last, the value is held.
 */
export function trimKeyframes(/** @type {{ t: number }[]} */ keys, /** @type {[number, number][]} */ ranges) {
  const keep = new Set();
  keys.forEach((k, i) => {
    const from = i === 0 ? -Infinity : k.t;
    const to = i === keys.length - 1 ? Infinity : keys[i + 1].t;
    if (ranges.some(([lo, hi]) => lo < to && hi >= from)) {
      keep.add(i);
      if (i + 1 < keys.length) keep.add(i + 1);
    }
  });
  return keys.filter((_, i) => keep.has(i));
}

/** @returns {any} */
function walk(/** @type {any} */ node, /** @type {[number, number][]} */ ranges) {
  if (isKeyframes(node)) return trimKeyframes(node, ranges);
  if (Array.isArray(node)) return node.map((/** @type {any} */ x) => walk(x, ranges));
  if (node && typeof node === 'object') return Object.fromEntries(Object.entries(node).map(([k, v]) => [k, walk(v, ranges)]));
  return node;
}

/** The trimmed file, as an object. */
export function trimFace(/** @type {any} */ data) {
  const ranges = keptRanges(data);
  return { ...data, layers: walk(data.layers, ranges), markers: data.markers.filter((/** @type {{ cm: string }} */ m) => KEPT_SECTIONS.includes(m.cm)) };
}

/** The light's radius and place in an eye, as shares of the eye's half-axes. */
const LIGHT = { size: 0.36, left: 0.3, up: 0.38 };

/** The eye path at one keyframe, made into its light: a round copy, or a point where the eye is a crescent. */
function lightShape(/** @type {{ v: number[][], i: number[][], o: number[][] }} */ s) {
  const xs = s.v.map((p) => p[0]);
  const ys = s.v.map((p) => p[1]);
  const cx = (Math.min(...xs) + Math.max(...xs)) / 2;
  const cy = (Math.min(...ys) + Math.max(...ys)) / 2;
  const rx = (Math.max(...xs) - Math.min(...xs)) / 2;
  const ry = (Math.max(...ys) - Math.min(...ys)) / 2;
  // An open eye is at least as tall as it is wide. A crescent is flat, and has no light.
  const r = ry >= rx * 0.95 ? rx * LIGHT.size : 0;
  const k = [rx ? r / rx : 0, ry ? r / ry : 0];
  const at = [cx - rx * LIGHT.left, cy - ry * LIGHT.up];
  const near = (/** @type {number} */ n) => Math.round(n * 1e4) / 1e4 + 0;
  const move = (/** @type {number[]} */ p) => [near(at[0] + (p[0] - cx) * k[0]), near(at[1] + (p[1] - cy) * k[1])];
  const scale = (/** @type {number[]} */ p) => [near(p[0] * k[0]), near(p[1] * k[1])];
  return { ...s, v: s.v.map(move), i: s.i.map(scale), o: s.o.map(scale) };
}

/**
 * A copy of the eyes whose two shapes are the small lights in them. Every layer, parent and keyframe time is
 * the eyes' own, so a light takes each move, blink and change of expression with its eye.
 * @returns {any}
 */
export function eyeLights(/** @type {any} */ eyes) {
  const item = (/** @type {any} */ it) => {
    if (it.ty === 'sh') return { ...it, ks: { ...it.ks, k: it.ks.k.map((/** @type {any} */ k) => ({ ...k, ...(k.s ? { s: k.s.map(lightShape) } : {}), ...(k.e ? { e: k.e.map(lightShape) } : {}) })) } };
    if (it.ty === 'fl') return { ...it, o: { a: 0, k: 100 } };
    return it;
  };
  const layer = (/** @type {any} */ l) => (l.nm.startsWith('Eye') ? { ...l, shapes: l.shapes.map((/** @type {any} */ g) => ({ ...g, it: g.it.map(item) })) } : l);
  return { ...eyes, layers: eyes.layers.map(layer) };
}
