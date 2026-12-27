// The maths of words scrubbed by scroll, letter by letter (docs/adr/landing-and-waitlist.md
// section 11, "Scrubbed words (#1007)"). Everything here is a pure function of the timeline, so
// scrolling back gives the same values as scrolling forward and a test needs no DOM. The numbers are
// the shape of the effect, written by us from a screen recording of Oryzo: the wave is 0.3 of the
// window wide, a headline letter slides a quarter of an x-height.
import type { Beat } from './beats';
import { ease, fit } from './ease';
import { LIVE, MAP_BEAT, SHARP, TRIP } from './map-ending';

/** Splits on grapheme clusters, so a Kannada conjunct or an emoji with a modifier is never cut. */
const segmenter: Intl.Segmenter | null = typeof Intl !== 'undefined' && 'Segmenter' in Intl ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** The viramas of the Indic scripts. A letter that ends in one is joined to the next. */
const VIRAMA = /[्্੍્୍்్್്]$/u;

/**
 * Grapheme clusters, then joined into syllables where a virama ends one. Unicode 17's segmenter keeps
 * a Kannada consonant and its virama together but cuts before the next consonant, which would put
 * the conjunct "ಕ್ಷ" in two boxes and break its shaping. Joining after a virama keeps each conjunct
 * in one box. No cluster is ever cut, only joined.
 */
function clusters(word: string): string[] {
  const raw = segmenter ? Array.from(segmenter.segment(word), (s) => s.segment) : Array.from(word);
  const out: string[] = [];
  let carry = '';
  raw.forEach((g, i) => {
    const cur = carry + g;
    if (VIRAMA.test(g) && i < raw.length - 1) carry = cur;
    else {
      out.push(cur);
      carry = '';
    }
  });
  return out;
}

/** The text as words, each a list of letters: clusters, or syllables in the Indic scripts. A word is never broken across lines. */
export function splitWords(text: string): string[][] {
  return text
    .split(/\s+/)
    .filter((w) => w.length > 0)
    .map(clusters);
}

/** A window on a beat's own progress `u` (0 to 1). */
export type Window = readonly [from: number, to: number];
export type Windows = { in: Window; out: Window };

/** How long a block takes to come in or go out, in screens of the beat's pin. */
const WINDOW_SCREENS = 0.8;

/** The share of the in window that overlaps the previous beat's out window, from the measured fades. */
const HANDOVER = 1 / 5;
/** Everything in a block has left by this much of its out window, which is where the next block's words begin. */
export const GONE = 1 - HANDOVER;

/**
 * Beat 1 has no in window, because the page opens on it. The end beat has no out window, because
 * the page ends on it. A short beat gives each window at most half of itself. The map ending's words come in with its
 * trip, once the lights have landed. On a phone, either way up (`tall`), they come as the last lights land and go before the first
 * report's card needs the room.
 */
export function windowsFor(index: number, beats: readonly Beat[], tall = false): Windows {
  if (beats[index].id === MAP_BEAT) {
    const at = (screens: number) => screens / beats[index].screens;
    if (tall) return { in: [at(SHARP[0] - 0.15), at(SHARP[0] + 0.3)], out: [at(TRIP[0] - 0.1), at(TRIP[0] + 0.15)] };
    return { in: [at(LIVE - 0.2), at(TRIP[0])], out: [1 - at(0.2), 1] }; // gone before the phone grows out of Home
  }
  const share = Math.min(0.5, WINDOW_SCREENS / beats[index].screens);
  // Two blocks share one place on the screen, so the in window starts before the beat does, a fifth
  // of its length before the previous out window ends. The old words are all gone by then (GONE), so two
  // beats' words never show together, and the new ones follow at once.
  const lead = share * HANDOVER;
  return {
    in: index === 0 ? [-1, -0.5] : [-lead, share - lead],
    out: index === beats.length - 1 ? [2, 3] : [1 - share, 1],
  };
}

/** Where the in and the out windows are, each 0 to 1, at progress `u` through the beat. */
export function blockProgress(u: number, w: Windows): { pin: number; pout: number } {
  return { pin: fit(u, w.in[0], w.in[1]), pout: fit(u, w.out[0], w.out[1]) };
}

export type LetterState = {
  opacity: number;
  /** Sideways offset in ex. */
  x: number;
};

/** A headline letter. `r` is the letter's place in the block, 0 for the first and 1 for the last. */
export function letterState(r: number, pin: number, pout: number): LetterState {
  return {
    opacity: fit(pin, r * 0.3, r * 0.3 + 0.4, 0, 1, ease.expoOut) * fit(pout, r * 0.2, r * 0.2 + GONE - 0.2, 1, 0),
    // No blur: a blur per letter repaints every frame on a phone, so only opacity and movement change.
    x: fit(pin, r * 0.3, r * 0.3 + 0.6, 0.25, 0, ease.expoOut),
  };
}

/** A small label: its letters fade as a wave and the whole label slides sideways, in em. */
export function labelState(r: number, pin: number, pout: number): { opacity: number; x: number } {
  return {
    opacity: fit(pin, r * 0.3, r * 0.3 + 0.4, 0, 1, ease.expoOut) * fit(pout, r * 0.2, r * 0.2 + GONE - 0.2, 1, 0),
    x: fit(pin, 0, 1, -1, 0, ease.cubicOut) + fit(pout, 0, 1, 0, 1, ease.cubicIn),
  };
}

/** The k-th line under a headline: its offset in em as it rises from behind its mask. */
export function riseState(k: number, pin: number, pout: number): number {
  return fit(pin, 0.2 + k * 0.1, 0.7 + k * 0.1, 1.1, 0, ease.expoOut) + fit(pout, 0, 0.8, 0, -1.1, ease.cubicIn);
}

/** The same line's opacity. The rise is one line tall, so without this the later lines of a longer paragraph would come all at once and never leave. */
export function riseOpacity(k: number, pin: number, pout: number): number {
  return fit(pin, 0.2 + k * 0.1, 0.5 + k * 0.1, 0, 1) * fit(pout, 0.1, GONE - 0.1, 1, 0);
}

/**
 * Whether the words are scrubbed at all. Save-Data, Reduce Motion and the weak-phone stills mode
 * (the early script's `data-mode`) give the whole words, still. No script gives no mode, and so no
 * split either.
 */
export function wantsScrub(c: { mode: string | undefined; reducedMotion: boolean }): boolean {
  return c.mode === 'live' && !c.reducedMotion;
}
