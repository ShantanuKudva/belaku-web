// Where the lantern is on the screen, and how tall, through beats 1 to 3. It is held to the screen and the
// camera moves the world behind it (docs/adr/landing-and-waitlist.md section 11, "Beats 1 to 3 (#918)").
import { clamp, ease, fit, lerp } from './ease';

/** A place on the screen: `x` and `y` of its centre and its height, as shares of the screen's width and height. */
export type Place = { x: number; y: number; h: number };

/** When it leaves the header, when it leads, when it sets off down the road, and when it arrives. */
export const LEAVES = 0.07;
export const LEADS = 0.28;
export const SETS_OFF = 0.62;
export const ARRIVES = 0.78;

const WIDE = { over: { x: 0.8, y: 0 }, lead: { x: 0.68, y: 0.49, h: 0.42 }, rest: { x: 0.695, y: 0.51, h: 0.43 }, road: { x: 0.78, y: 0.74, h: 0.2 }, far: { x: 0.785, y: 0.75, h: 0.19 } };
/** On a phone the words are at the bottom, so it leads above them. */
const TALL = { over: { x: 0.75, y: 0.06 }, lead: { x: 0.52, y: 0.34, h: 0.25 }, rest: { x: 0.53, y: 0.35, h: 0.255 }, road: { x: 0.74, y: 0.46, h: 0.13 }, far: { x: 0.745, y: 0.47, h: 0.125 } };

const mix = (a: Place, b: Place, t: number): Place => ({ x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), h: lerp(a.h, b.h, t) });

/** Its place at progress `p` of beats 1 to 3, given the screen and its box beside the header's wordmark. */
export function lanternAt(p: number, width: number, height: number, header: Place): Place {
  const k = width > height ? WIDE : TALL;
  if (p <= LEAVES) return { ...header };
  if (p < LEADS) {
    // A curve over the top of the table, clear of the cup, growing mostly at the end.
    const t = ease.io(fit(p, LEAVES, LEADS));
    const u = 1 - t;
    const along = (a: number, b: number, c: number) => u * u * a + 2 * u * t * b + t * t * c;
    return { x: along(header.x, k.over.x, k.lead.x), y: along(header.y, k.over.y, k.lead.y), h: lerp(header.h, k.lead.h, t * t) };
  }
  if (p < SETS_OFF) return mix(k.lead, k.rest, ease.io(fit(p, LEADS, SETS_OFF)));
  if (p < ARRIVES) return mix(k.rest, k.road, ease.io(fit(p, SETS_OFF, ARRIVES)));
  return mix(k.road, k.far, clamp(fit(p, ARRIVES, 1), 0, 1));
}

/**
 * How far in front of the camera it is, in metres. Near while it leads, so its light stays off the sets, then
 * out on the road, so its pool of light falls there.
 */
export const lanternDepth = (p: number) => lerp(lerp(0.55, 1.1, ease.io(fit(p, 0.36, 0.46))), 4, ease.io(fit(p, SETS_OFF, ARRIVES)));

// ---------- beats 4 and 6 (#1072) ----------

/** A place at progress `q` of beats 4 and 6. */
type Key2 = readonly [q: number, place: Place];

/**
 * Ported from the approved sketch's LK table, its keys moved onto beats 4 and 6. It starts where beat 3 leaves it,
 * so there is no jump; then it comes up to the crossing and
 * goes on to rest at the metro. The keys are screens from the start of beat 4, over the five of the two beats. On a phone the words are at the bottom, so every place is in the
 * upper half.
 */
const WIDE_SECOND: readonly Key2[] = [
  [0, WIDE.far],
  [0.624 / 5, { x: 0.78, y: 0.52, h: 0.3 }],
  [1.69 / 5, { x: 0.78, y: 0.5, h: 0.27 }],
  [2.47 / 5, { x: 0.7, y: 0.6, h: 0.26 }],
  [1, { x: 0.64, y: 0.62, h: 0.2 }],
];
const TALL_SECOND: readonly Key2[] = [
  [0, TALL.far],
  [0.624 / 5, { x: 0.74, y: 0.34, h: 0.2 }],
  [1.69 / 5, { x: 0.74, y: 0.33, h: 0.19 }],
  [2.47 / 5, { x: 0.6, y: 0.36, h: 0.2 }],
  [1, { x: 0.56, y: 0.37, h: 0.17 }],
];

/** Its place at progress `q` of beats 4 and 6, held to the screen as in beats 1 to 3. */
export function lanternAtSecond(q: number, width: number, height: number): Place {
  const keys = width > height ? WIDE_SECOND : TALL_SECOND;
  let i = 0;
  while (i < keys.length - 2 && q > keys[i + 1][0]) i++;
  const t = ease.io(fit(q, keys[i][0], keys[i + 1][0]));
  return mix(keys[i][1], keys[i + 1][1], t);
}
