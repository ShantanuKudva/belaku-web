// When she last moved the page: a scroll, a wheel, a touch, a key or a click. The lantern's nudge and
// the scroll hint read it (lib/idle.ts). It only listens; it never moves anything.
let lastActive = typeof performance === 'undefined' ? 0 : performance.now();
let listening = false;

function touch() {
  lastActive = performance.now();
}

/** Starts listening, once. */
export function watchIdle(): void {
  if (listening) return;
  listening = true;
  for (const ev of ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown'] as const) window.addEventListener(ev, touch, { passive: true });
}

/** Counts the stillness from `now`, as if she had just moved: the loader and the intro end this way. */
export function resetIdle(): void {
  lastActive = performance.now();
}

/**
 * How long the page has sat still, in ms. While the loader or the intro is on screen she has nothing
 * to move yet, so it counts as no time at all, and the nudge starts only after they have gone.
 */
export function idleMs(now: number): number {
  if (typeof document !== 'undefined') {
    const flags = document.documentElement.dataset;
    if ('loading' in flags || 'intro' in flags) {
      lastActive = now;
      return 0;
    }
  }
  return now - lastActive;
}
