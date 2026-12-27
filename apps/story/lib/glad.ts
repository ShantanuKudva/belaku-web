// The lantern on "You're on the list." (#925): the proud bounce the founder approved for #923 (lib/moments.ts), played as a
// picture, since the page's own lantern is out of frame by then. It bounces, stops, and bounces again, on the beat of
// the survey's arrow.
import { momentAt } from './moments';

/** One bounce and the stop after it, the same as the arrow's in app/globals.css. */
export const GLAD_MS = 3600;
/** The lantern has lit by now (app/globals.css, `glad-unlit`), so the first bounce starts. */
export const GLAD_AFTER_MS = 700;
/** From the crouch to rest, in the bounce's own seconds. */
const FROM = 0.2;
const TO = 2;
/** The lantern's height in the mesh's units, which `lift` is given in. */
const TALL = 2.3;

export type GladFrame = { offset: number; transform: string };

/** The bounce as frames for `element.animate`, 30 a second, then still for the rest of the beat. */
export function gladFrames(): GladFrame[] {
  const n = Math.round((TO - FROM) * 30);
  const frames = Array.from({ length: n + 1 }, (_, i) => {
    const s = (i / n) * (TO - FROM);
    const p = momentAt('proud', FROM + s);
    const wide = 1 / Math.sqrt(p.squash);
    return {
      offset: (s * 1000) / GLAD_MS,
      transform: `translateY(${((-100 * p.lift) / TALL).toFixed(2)}%) rotate(${p.lean.toFixed(4)}rad) scale(${wide.toFixed(4)}, ${p.squash.toFixed(4)})`,
    };
  });
  return [...frames, { offset: 1, transform: frames[n].transform }];
}
