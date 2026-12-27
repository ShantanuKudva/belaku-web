// One clock for all the scrubbed words. It owns a single eased playhead (the same ease as the
// canvas's, so the words and the scene arrive together), steps it once a frame, and hands the time
// to each block, which writes its own styles. It reads scroll and never writes it. It stops when the
// last block leaves, and marks <html data-scrub> while it runs so the CSS lets the blocks show.
import { BEATS } from '../lib/beats';
import { createPlayhead, type Playhead } from '../lib/playhead';
import { layout } from '../lib/timeline';

/** The ease of the timeline in ms, the canvas's own (Stage.tsx). */
const EASE_MS = 1000 / 7;

export type Block = {
  /** Called with the eased time in screens, only when it has changed (or on resize). */
  apply(t: number): void;
};

const blocks = new Set<Block>();
let playhead: Playhead | null = null;
let raf = 0;
let last = 0;
let shown = Number.NaN;
let screenPx = 0;
const starts = layout(BEATS).starts;

/**
 * Progress through the beat at index `i`, at time `t` in screens: 0 at its start, 1 at its end, and
 * negative before it, because a block's in window begins before its beat does.
 */
export function progressIn(t: number, i: number): number {
  return Math.min(1, (t - starts[i]) / BEATS[i].screens);
}

function measure() {
  const unit = document.getElementById('unit');
  screenPx = unit?.offsetHeight || window.innerHeight;
}

function frame(now: number) {
  raf = requestAnimationFrame(frame);
  if (!playhead) return;
  const dt = Math.min(100, now - last);
  last = now;
  const t = playhead.step(dt);
  if (t === shown) return;
  shown = t;
  blocks.forEach((b) => b.apply(t));
}

function onResize() {
  measure();
  if (!playhead) return;
  shown = playhead.snap();
  blocks.forEach((b) => b.apply(shown));
}

function start() {
  measure();
  playhead = createPlayhead({ win: window, screenPx: () => screenPx, beats: BEATS, tauMs: EASE_MS });
  // On her place at once, so a reload halfway down does not ease in from the top.
  shown = playhead.snap();
  last = performance.now();
  document.documentElement.dataset.scrub = '';
  window.addEventListener('resize', onResize);
  raf = requestAnimationFrame(frame);
}

function stop() {
  cancelAnimationFrame(raf);
  window.removeEventListener('resize', onResize);
  delete document.documentElement.dataset.scrub;
  playhead = null;
  shown = Number.NaN;
}

/** Adds a block, drawing it at the current time before the next paint. Returns how to remove it. */
export function addBlock(b: Block): () => void {
  if (blocks.size === 0) start();
  blocks.add(b);
  b.apply(shown);
  return () => {
    blocks.delete(b);
    if (blocks.size === 0) stop();
  };
}
