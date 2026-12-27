// What the first six beats need to know about the page after them (docs/adr/landing-and-waitlist.md section 11): when the
// metro is let go, when the table is, and that the lantern stays out of frame from the filmed clips on. The page's end
// is the map ending (lib/map-ending.ts). Pure, like lib/second.ts: every value is a function of the scroll alone.
import { ease, fit } from './ease';
import type { Moment } from './moments';
import { globalTime } from './scene';

const io = ease.io;

/** The last frame of the metro is held to the end of beat 6, then goes dark under the four filmed clips. */
export const heldLight = (t: number): number => 1 - io(fit(t, globalTime('c1', 0), globalTime('c1', 0) + 0.8));

/** The table of beat 1 is never drawn once the clips begin. */
export const tableHidden = (t: number): boolean => t >= globalTime('c1', 0);

/**
 * Multisampling is off from the dark before the metro splat (lib/second.ts) to the end of the page: the rest of the page has
 * no flat stretch where rebuilding the buffers could go unseen.
 */
export const multisamplingAt = (antialias: boolean, q: number, offFrom: number): number => (antialias && q < offFrom ? 4 : 0);

// ---------- the alarm rule ----------

/** The lantern starts to leave over the last 0.6 of beat 6, and is out of frame before clip 1 begins: no clip shows it. */
const LEAVES_FROM = globalTime('c1', 0) - 0.6;

/**
 * How much of the lantern is in frame, 0 to 1. It is 0 through the four filmed clips (docs/adr/mascot-animation.md, "Where
 * the mascot appears") and stays out for the map ending, which has its own marker.
 */
export function lanternVisibility(t: number): number {
  if (t < LEAVES_FROM) return 1;
  return 1 - io(fit(t, LEAVES_FROM, globalTime('c1', 0)));
}

// ---------- the thank-you ----------

/** The shy thank-you, when the waitlist has called it (lib/thanks.ts). The proud bounce had its place on the doormat of beat 12, which is gone. */
export function momentNow(thanks: number | null): { moment: Moment; seconds: number } | null {
  return thanks === null ? null : { moment: 'shy', seconds: thanks };
}
