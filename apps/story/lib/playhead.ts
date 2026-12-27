// The eased timeline. It reads the browser's own scroll position and eases only its own value toward
// it. It is given nothing to write with: `win` is only asked for `scrollY`, so the page's place can
// never be moved by code (rule 2 of "The player"). That is why Lenis, which sets scroll, is not used.
import type { Beat } from './beats';
import { smooth, timeAt } from './timeline';

export type PlayheadOptions = {
  /** Only `scrollY` is read. */
  win: Readonly<{ scrollY: number }>;
  /** The height of one screen in pixels, measured from the 100svh element. */
  screenPx: () => number;
  beats: readonly Beat[];
  /** The time constant of the ease, in ms. */
  tauMs: number;
};

export type Playhead = {
  /** Where scroll is, in screens. */
  target(): number;
  /** The eased time in screens, as last stepped. */
  value(): number;
  /** Moves the eased time toward the target by one frame of `dtMs`; returns it. */
  step(dtMs: number): number;
  /** Puts the eased time on the target at once (the first frame, a resize). */
  snap(): number;
};

/** The eased time is settled when it is this close to the target, in screens. */
const SETTLED = 0.0005;

export function createPlayhead(o: PlayheadOptions): Playhead {
  let shown = 0;
  const target = () => timeAt(o.win.scrollY, o.screenPx(), o.beats).t;
  return {
    target,
    value: () => shown,
    step(dtMs) {
      const to = target();
      shown = Math.abs(to - shown) < SETTLED ? to : smooth(shown, to, dtMs, o.tauMs);
      return shown;
    },
    snap() {
      shown = target();
      return shown;
    },
  };
}
