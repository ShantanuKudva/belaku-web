// The one small helper every scene uses to drive things from the timeline: fit() maps a window of a
// value onto a range through an ease. It is the whole animation vocabulary of the page; no
// animation library is added (docs/adr/landing-and-waitlist.md section 11).

export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export type Ease = (t: number) => number;

export const ease = {
  linear: (t) => t,
  /** Cubic in-out. */
  io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  cubicOut: (t) => 1 - Math.pow(1 - t, 3),
  cubicIn: (t) => t * t * t,
  expoOut: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
} satisfies Record<string, Ease>;

/**
 * Where `v` sits in the window a..b, mapped onto c..d through `e`. Outside the window it holds the
 * end value, so a block of words or a light can be written as "between here and here".
 */
export function fit(v: number, a: number, b: number, c = 0, d = 1, e: Ease = ease.linear): number {
  const t = clamp((v - a) / (b - a), 0, 1);
  return c + (d - c) * e(t);
}
