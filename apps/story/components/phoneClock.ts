// The one clock for the phone after the map (#1391). The scroll asks for a screen (lib/phone-show.ts) and this plays the
// change once, in time, for everything that shows it: the 3D phone and the words beside it. It runs only while a change
// is playing; otherwise it follows the page's own clock.
import { CHANGE_S, wanted, type Change } from '../lib/phone-show';
import { addBlock } from './wordsClock';

type Listener = (t: number, change: Change) => void;

const listeners = new Set<Listener>();
let from = 0;
let to = 0;
let at = -Infinity;
let t = Number.NaN;
let raf = 0;
let stop: (() => void) | null = null;

const tell = (now: number) => {
  const change = { from, to, s: (now - at) / 1000 };
  listeners.forEach((l) => l(t, change));
};

function frame(now: number) {
  raf = 0;
  tell(now);
  if ((now - at) / 1000 < CHANGE_S) raf = requestAnimationFrame(frame);
}

function scrolled(next: number) {
  const now = performance.now();
  const want = wanted(next);
  // The first reading, and a jump past several screens, need no change played: she did not see where it came from.
  if (Number.isNaN(t) || Math.abs(want - to) > 1) {
    from = to = want;
    at = -Infinity;
  } else if (want !== to) {
    from = to;
    to = want;
    at = now;
    if (!raf) raf = requestAnimationFrame(frame);
  }
  t = next;
  if (!raf) tell(now);
}

/** Calls `l` whenever the scroll or a change has moved. Returns how to stop. */
export function watchPhone(l: Listener): () => void {
  listeners.add(l);
  if (!stop) stop = addBlock({ apply: scrolled });
  else tell(performance.now());
  return () => {
    listeners.delete(l);
    if (listeners.size > 0) return;
    stop?.();
    stop = null;
    cancelAnimationFrame(raf);
    raf = 0;
    t = Number.NaN;
  };
}
