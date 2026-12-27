// The intro's timeline: the wordmark's letters, then the app's entrance (carry, lower, fingers open,
// withdraw, light). Its numbers are Entrance.swift's.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CARRY_FROM,
  ENTRANCE_AT,
  HAND_FROM_LANTERN,
  HAND_SCALE,
  HAND_SIDE,
  INTRO_END,
  INTRO_SCROLL_SLACK,
  LANTERN_W,
  LETTER_RISE,
  LETTER_STAGGER,
  MARK,
  TIMING,
  WITHDRAW_TO,
  away,
  bezier,
  glide,
  introAt,
  introWanted,
  letterAt,
  lower,
  type Box,
} from '../lib/intro';
import { HAVE_APP, LANTERN_SOURCE } from './app-repo';

const swift = HAVE_APP ? readFileSync(join(LANTERN_SOURCE, 'Entrance.swift'), 'utf8') : '';
const swiftNumber = (name: string): number => {
  const m = new RegExp(`static let ${name} = (-?[\\d.]+)`).exec(swift);
  if (!m) throw new Error(`${name} not found in Entrance.swift`);
  return Number(m[1]);
};
const swiftSize = (name: string): [number, number] => {
  const m = new RegExp(`static let ${name} = CGSize\\(width: (-?[\\d.]+), height: (-?[\\d.]+)\\)`).exec(swift);
  if (!m) throw new Error(`${name} not found in Entrance.swift`);
  return [Number(m[1]), Number(m[2])];
};

describe.skipIf(!HAVE_APP)('the constants equal Entrance.swift\'s', () => {
  it('has the same timings', () => {
    expect(TIMING.glide).toBe(swiftNumber('glide'));
    expect(TIMING.lowerDelay).toBe(swiftNumber('lowerDelay'));
    expect(TIMING.lower).toBe(swiftNumber('lower'));
    expect(TIMING.fingersOpen).toBe(swiftNumber('fingersOpen'));
    expect(TIMING.withdraw).toBe(swiftNumber('withdraw'));
    expect(TIMING.withdrawFor).toBe(swiftNumber('withdrawFor'));
    expect(TIMING.light).toBe(swiftNumber('light'));
    expect(TIMING.lightFor).toBe(swiftNumber('lightFor'));
    expect(TIMING.settled).toBe(swiftNumber('settled'));
  });
  it('has the same carry, withdrawal and hand offset', () => {
    expect([CARRY_FROM.x, CARRY_FROM.y]).toEqual(swiftSize('carryFrom'));
    expect([WITHDRAW_TO.x, WITHDRAW_TO.y]).toEqual(swiftSize('withdrawTo'));
    expect(swift).toContain('CGSize(width: 176.1 - 200.2, height: 125.8 - 353.4)');
    expect(HAND_FROM_LANTERN.x).toBeCloseTo(176.1 - 200.2);
    expect(HAND_FROM_LANTERN.y).toBeCloseTo(125.8 - 353.4);
  });
  it('places the photographs at a third of their pixel size', () => {
    expect(swift).toContain('CGSize(width: 601.0 / 3, height: 703.0 / 3)');
    expect(swift).toContain('CGSize(width: 1321.0 / 3, height: 1321.0 / 3)');
    expect(LANTERN_W).toBeCloseTo(601 / 3);
    expect(HAND_SIDE).toBeCloseTo(1321 / 3);
  });
  it('has the three curves the app uses', () => {
    const curves = [...swift.matchAll(/timingCurve\(([\d.]+), ([\d.]+), ([\d.]+), ([\d.]+), duration/g)].map((m) => m.slice(1).map(Number) as [number, number, number, number]);
    // Entrance.swift: the glide, the lowering and the withdrawal, in that order.
    expect(curves).toHaveLength(3);
    [glide, lower, away].forEach((f, i) => {
      const ref = bezier(...curves[i]);
      for (const x of [0, 0.1, 0.3, 0.5, 0.8, 1]) expect(f(x)).toBeCloseTo(ref(x), 9);
      expect(f(0)).toBeCloseTo(0, 5);
      expect(f(1)).toBeCloseTo(1, 5);
    });
  });
});

describe('the header lantern at the end of the intro', () => {
  const read = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8');
  it('fades only after the intro has played, so a reload part way down never flashes it', () => {
    const fades = read('../app/globals.css').split('\n').filter((l) => /#top \.lantern \{[^}]*transition: opacity/.test(l));
    expect(fades).toHaveLength(1);
    expect(fades[0]).toMatch(/^html\[data-handover\]/);
    const intro = read('../components/Intro.tsx');
    expect(intro.indexOf("dataset.handover = ''")).toBeGreaterThan(intro.indexOf('return finish();'));
  });
});

// A lantern 34 by 40 px, as the header's, with its centre at (50, 34).
const box: Box = { cx: 50, cy: 34, w: 34, h: 40 };
const s = box.w / LANTERN_W;

describe('the wordmark\'s letters', () => {
  it('is the header\'s wordmark, seven letters', () => {
    expect([...MARK]).toHaveLength(7);
  });
  it('rise one after another, each in its own window', () => {
    expect(letterAt(0, 0).opacity).toBe(0);
    expect(letterAt(0, 3).opacity).toBe(0);
    expect(letterAt(i3Start(), 3).opacity).toBe(0);
    expect(letterAt(LETTER_RISE, 0).opacity).toBe(1);
    expect(letterAt(6 * LETTER_STAGGER + LETTER_RISE, 6)).toEqual({ opacity: 1, rise: 0, blur: 0 });
    expect(letterAt(0.2, 0).opacity).toBeGreaterThan(letterAt(0.2, 1).opacity);
  });
  it('start the entrance as the last letters are rising', () => {
    expect(ENTRANCE_AT).toBeLessThan(6 * LETTER_STAGGER + LETTER_RISE);
    expect(ENTRANCE_AT).toBeGreaterThan(0);
  });
});
function i3Start() {
  return 3 * LETTER_STAGGER;
}

describe('the entrance', () => {
  const at = (e: number) => introAt(ENTRANCE_AT + e, box);
  it('keeps the lantern out of sight until the entrance starts', () => {
    expect(introAt(ENTRANCE_AT - 0.01, box).lanternShown).toBe(false);
    expect(at(0).lanternShown).toBe(true);
  });
  it('carries the lantern in from the right and lowers it into place', () => {
    expect(at(0).carry.x).toBeCloseTo(CARRY_FROM.x * s);
    expect(at(0).carry.y).toBeCloseTo(CARRY_FROM.y * s);
    // The glide runs 1.5 s; the lowering starts at 0.5 s and takes 1.1 s.
    expect(at(TIMING.glide).carry.x).toBeCloseTo(0);
    expect(at(TIMING.lowerDelay).carry.y).toBeCloseTo(CARRY_FROM.y * s);
    expect(at(TIMING.lowerDelay + TIMING.lower).carry.y).toBeCloseTo(0);
    expect(Math.abs(at(0.8).carry.x)).toBeLessThan(Math.abs(at(0.2).carry.x));
  });
  it('can start the carry farther out for a bigger lantern (the home page), landing in the same place at the same time', () => {
    const far = (e: number) => introAt(ENTRANCE_AT + e, box, undefined, 2.6);
    expect(far(0).carry.x).toBeCloseTo(CARRY_FROM.x * 2.6 * s);
    expect(far(0).carry.y).toBeCloseTo(CARRY_FROM.y * 2.6 * s);
    expect(far(TIMING.glide).carry.x).toBeCloseTo(0);
    expect(far(TIMING.lowerDelay + TIMING.lower).carry.y).toBeCloseTo(0);
    expect(far(TIMING.settled).hand).toEqual(at(TIMING.settled).hand);
  });
  it('opens the fingers at 1.6 s', () => {
    expect(at(TIMING.fingersOpen - 0.01).fingersOpen).toBe(false);
    // A hair past, since ENTRANCE_AT + 1.6 - ENTRANCE_AT is not exactly 1.6 in floating point.
    expect(at(TIMING.fingersOpen + 1e-9).fingersOpen).toBe(true);
  });
  it('withdraws the hand up and away from 1.7 s over 0.6 s', () => {
    const before = at(TIMING.withdraw).hand;
    const after = at(TIMING.withdraw + TIMING.withdrawFor).hand;
    expect(after.y).toBeLessThan(before.y);
    expect(after.x).toBeGreaterThan(before.x);
    expect(after.x - before.x).toBeCloseTo(WITHDRAW_TO.x * s * HAND_SCALE);
    expect(after.y - before.y).toBeCloseTo(WITHDRAW_TO.y * s * HAND_SCALE);
    // It holds still before the withdrawal begins.
    expect(at(TIMING.withdraw - 0.01).hand.x).toBeCloseTo(before.x, 1);
  });
  it('lights the lantern from 1.75 s over 0.4 s', () => {
    expect(at(TIMING.light).lit).toBeCloseTo(0, 9);
    expect(at(TIMING.light + TIMING.lightFor / 2).lit).toBeCloseTo(0.5);
    expect(at(TIMING.light + TIMING.lightFor).lit).toBeCloseTo(1, 9);
  });
  it('settles at 2.5 s, and the whole intro ends then', () => {
    expect(at(TIMING.settled - 0.01).done).toBe(false);
    expect(at(TIMING.settled + 1e-9).done).toBe(true);
    expect(INTRO_END).toBeCloseTo(ENTRANCE_AT + TIMING.settled);
  });
});

describe('the hand', () => {
  it('is drawn twice its true size', () => {
    expect(HAND_SCALE).toBe(2);
    expect(introAt(ENTRANCE_AT, box).handSide).toBeCloseTo(HAND_SIDE * s * 2);
  });
  it('pivots on the loop: doubling its size doubles its distance from the loop, so the pinch stays on it', () => {
    const loop = { x: box.cx, y: box.cy - box.h / 2 };
    for (const e of [0, 0.7, 1.4, 2.0]) {
      const one = introAt(ENTRANCE_AT + e, box, 1);
      const two = introAt(ENTRANCE_AT + e, box, 2);
      // The carry moves the loop with the lantern.
      const lx = loop.x + one.carry.x;
      const ly = loop.y + one.carry.y;
      expect(two.hand.x - lx).toBeCloseTo(2 * (one.hand.x - lx), 6);
      expect(two.hand.y - ly).toBeCloseTo(2 * (one.hand.y - ly), 6);
    }
  });
});

describe('when the intro plays', () => {
  it('plays on arrival at the top in live mode', () => {
    expect(introWanted({ mode: 'live', scrollY: 0 })).toBe(true);
    expect(introWanted({ mode: 'live', scrollY: INTRO_SCROLL_SLACK })).toBe(true);
  });
  it('does not play after a reload part way down', () => {
    expect(introWanted({ mode: 'live', scrollY: INTRO_SCROLL_SLACK + 1 })).toBe(false);
    expect(introWanted({ mode: 'live', scrollY: 1800 })).toBe(false);
  });
  it('does not play in the stills fallback, which is where reduced motion lands', () => {
    expect(introWanted({ mode: 'stills', scrollY: 0 })).toBe(false);
    expect(introWanted({ mode: undefined, scrollY: 0 })).toBe(false);
  });
});
