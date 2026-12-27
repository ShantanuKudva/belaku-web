// The nudge when the page sits still: after a few seconds without a scroll, the lantern bobs down twice,
// as if beckoning, and a small "Scroll" label shows. Both go the moment she scrolls.
// docs/adr/landing-and-waitlist.md section 11, "Beats 1 to 3 (#918)".

/** How long the page must sit still before the nudge. */
export const IDLE_MS = 4000;
/** Two bobs take this long, then the lantern rests until the next cycle. */
const BOBS_MS = 1200;
const CYCLE_MS = 5000;

export const hintShown = (idleMs: number): boolean => idleMs >= IDLE_MS;

/** How far down the lantern is bobbed, 0 to 1, after `idleMs` of stillness. */
export function nudgeAt(idleMs: number): number {
  if (idleMs < IDLE_MS) return 0;
  const phase = (idleMs - IDLE_MS) % CYCLE_MS;
  if (phase >= BOBS_MS) return 0;
  // Two humps across the bobs: down, up, down, up.
  return Math.sin((Math.PI * phase) / (BOBS_MS / 2)) ** 2;
}
