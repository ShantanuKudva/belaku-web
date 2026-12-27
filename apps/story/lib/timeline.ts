// Scroll position to time. The page is pinned beat by beat: scroll does not move the words, it moves
// a playhead along the beats' keyframed tracks. Time is measured in screens from the top.
import type { Beat } from './beats';

export type Layout = { starts: number[]; total: number };

export function layout(beats: readonly Beat[]): Layout {
  const starts: number[] = [];
  let at = 0;
  for (const b of beats) {
    starts.push(at);
    at += b.screens;
  }
  return { starts, total: at };
}

export type TimePoint = {
  /** Screens from the top, clamped to 0..total. */
  t: number;
  /** Index of the beat that is pinned at this time. */
  index: number;
  /** How far through that beat, 0 to 1. */
  u: number;
};

/**
 * @param scrollY pixels scrolled
 * @param screenPx the height of one screen in pixels
 */
export function timeAt(scrollY: number, screenPx: number, beats: readonly Beat[]): TimePoint {
  const { starts, total } = layout(beats);
  const t = Math.min(total, Math.max(0, scrollY / screenPx));
  let index = 0;
  for (let i = 0; i < starts.length; i++) if (starts[i] <= t) index = i;
  const u = Math.min(1, Math.max(0, (t - starts[index]) / beats[index].screens));
  return { t, index, u };
}

/**
 * Eases `current` toward `target`. The gap closes by the same share per millisecond whatever the
 * frame rate, so a 30 Hz phone and a 120 Hz screen arrive together.
 */
export function smooth(current: number, target: number, dtMs: number, tauMs: number): number {
  return current + (target - current) * (1 - Math.exp(-dtMs / tauMs));
}
