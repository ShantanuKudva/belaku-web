// The shy thank-you's hook (docs/adr/landing-and-waitlist.md section 11, "The proud bounce and the shy thank-you
// (#923)"). The waitlist form (#925) shows the happy lantern's picture instead, since this lantern is out of frame
// by then, so nothing on the page calls `thankYou()`. The lantern reads how long ago it was called. It is the one lantern movement that runs on the clock and not on scroll, because nothing she scrolls to
// causes it. `?moment=shy` plays it over and over for checking (lib/moments.ts).
import { MOMENT_SECONDS } from './moments';

let startedAt: number | null = null;

/** Starts the shy thank-you now. Calling it again restarts it. */
export function thankYou(nowMs: number = performance.now()): void {
  startedAt = nowMs;
}

/** Seconds into the thank-you at `nowMs`, or null when none is playing. It ends by itself. */
export function thanksSeconds(nowMs: number): number | null {
  if (startedAt === null) return null;
  const s = (nowMs - startedAt) / 1000;
  if (s < 0 || s > MOMENT_SECONDS.shy) {
    if (s > MOMENT_SECONDS.shy) startedAt = null;
    return null;
  }
  return s;
}

/** For tests. */
export function resetThanks(): void {
  startedAt = null;
}
