// The landing intro: the small wordmark writes in letter by letter, then the app's own entrance places
// the lantern beside it. Pure timelines; the Intro component only applies them to the page.
// The entrance's timings, curves and offsets are services/ios/Lantern/Sources/Lantern/Entrance.swift's
// (EntranceTiming and EntrancePhoto), in the artboard's units and seconds; a test reads that file and
// holds these equal.
// docs/adr/landing-and-waitlist.md section 11, "The loader and the landing intro (#1095)".
import { clamp, fit } from './ease';

/** The header's wordmark, as Header.tsx writes it. */
export const MARK = 'Belaku™';

/** EntranceTiming, in seconds from the moment the hand starts to carry. */
export const TIMING = {
  glide: 1.5,
  lowerDelay: 0.5,
  lower: 1.1,
  fingersOpen: 1.6,
  withdraw: 1.7,
  withdrawFor: 0.6,
  light: 1.75,
  lightFor: 0.4,
  settled: 2.5,
} as const;

/** Where the carry starts and where the hand withdraws to, in artboard units (EntranceTiming). */
export const CARRY_FROM = { x: 580, y: -240 } as const;
export const WITHDRAW_TO = { x: 620, y: -800 } as const;
/** The photographs are placed at a third of their pixel size (EntrancePhoto). */
export const LANTERN_W = 601 / 3;
export const HAND_SIDE = 1321 / 3;
/** The hand photograph's centre from the lantern's, before the mirror (landing.rml: hand 176.1, 125.8; lantern 200.2, 353.4). */
export const HAND_FROM_LANTERN = { x: 176.1 - 200.2, y: 125.8 - 353.4 } as const;

/** Each letter starts this long after the one before, so seven letters take about half a second to start. */
export const LETTER_STAGGER = 0.08;
/** A letter takes this long to rise and sharpen. */
export const LETTER_RISE = 0.5;
/** The entrance starts as the last letters rise, so the page is never idle between the two. */
export const ENTRANCE_AT = 0.7;
/** The intro starts this long after the page has painted and the fonts are in, so its first letter is seen rising. */
export const START_WAIT = 0.2;
/** The hand is drawn this much larger than its true size beside the lantern, so the wrist and bangles show in the header, whose lantern is only 14 px from the top. */
export const HAND_SCALE = 2;
/** A page already scrolled further than this on load is a reload part way down, and the intro does not play. A few px of slack covers a browser's rounding. */
export const INTRO_SCROLL_SLACK = 4;
/** The intro ends this long after the letters begin. */
export const INTRO_END = ENTRANCE_AT + TIMING.settled;

/** A CSS cubic-bezier, solved for y at x by bisection, as SwiftUI's timingCurve is. */
export function bezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3;
  return (x) => {
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 30; i++) {
      t = (lo + hi) / 2;
      if (at(x1, x2, t) < x) lo = t;
      else hi = t;
    }
    return at(y1, y2, t);
  };
}

// The three curves of Entrance.swift: the glide in, the lowering, and the withdrawal.
export const glide = bezier(0.3, 0.3, 0.4, 1);
export const lower = bezier(0.42, 0, 0.3, 1);
export const away = bezier(0.45, 0, 0.85, 0.5);

export type Letter = {
  opacity: number;
  /** How far below its place it still is, in em. */
  rise: number;
  /** Blur in px; letters sharpen as they rise. */
  blur: number;
};

/** Letter `i` of the wordmark at time `t`, in seconds from the start of the intro. */
export function letterAt(t: number, i: number): Letter {
  const k = 1 - (1 - fit(t, i * LETTER_STAGGER, i * LETTER_STAGGER + LETTER_RISE)) ** 3;
  return { opacity: k, rise: (1 - k) * 0.5, blur: (1 - k) * 6 };
}

/** The header lantern's box on the page, in px, measured before the intro moves it. */
export type Box = { cx: number; cy: number; w: number; h: number };

export type Frame = {
  /** The lantern shows only once the entrance starts: before that it is not there to be seen. */
  lanternShown: boolean;
  /** Where the lantern is carried to, from its place, in px. */
  carry: { x: number; y: number };
  /** The lit photograph's opacity. */
  lit: number;
  fingersOpen: boolean;
  /** The hand photograph's centre, in px on the page. */
  hand: { x: number; y: number };
  /** The hand photograph's side, in px. */
  handSide: number;
  /** True once the entrance has settled. */
  done: boolean;
};

/**
 * Everything the entrance draws at time `t` seconds from the start of the intro, for a lantern in `box`. `travel`
 * stretches how far the hand carries it in from (1 in the header, where the lantern is small beside the screen's edge;
 * the home page's table scene is drawn at a lantern three times the size, and needs it to start off screen).
 */
export function introAt(t: number, box: Box, handScale = HAND_SCALE, travel = 1): Frame {
  const s = box.w / LANTERN_W;
  const e = t - ENTRANCE_AT;
  const carryX = CARRY_FROM.x * travel * (1 - glide(fit(e, 0, TIMING.glide)));
  const carryY = CARRY_FROM.y * travel * (1 - lower(fit(e, TIMING.lowerDelay, TIMING.lowerDelay + TIMING.lower)));
  const w = away(fit(e, TIMING.withdraw, TIMING.withdraw + TIMING.withdrawFor));
  const fingersOpen = e >= TIMING.fingersOpen;
  // The photographs have the arm on the left and the app mirrors them, so the x offset is negated.
  // The hand grows about the loop at the top of the lantern, where its fingers pinch, so the pinch
  // stays on the loop at any scale.
  const loopY = box.cy - box.h / 2;
  const x = box.cx + carryX * s + (-HAND_FROM_LANTERN.x + WITHDRAW_TO.x * w) * s * handScale;
  const y = loopY + carryY * s + (HAND_FROM_LANTERN.y * s + box.h / 2 + WITHDRAW_TO.y * w * s) * handScale;
  return {
    lanternShown: t >= ENTRANCE_AT,
    carry: { x: carryX * s, y: carryY * s },
    lit: clamp((e - TIMING.light) / TIMING.lightFor, 0, 1),
    fingersOpen,
    hand: { x, y },
    handSide: HAND_SIDE * s * handScale,
    done: e >= TIMING.settled,
  };
}

/** Whether the intro plays at all: only in live mode, and only on arrival at the top. */
export function introWanted(c: { mode: string | undefined; scrollY: number }): boolean {
  return c.mode === 'live' && c.scrollY <= INTRO_SCROLL_SLACK;
}
