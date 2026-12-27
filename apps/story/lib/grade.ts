// The grade's black point and contrast (components/stage/GradeEffect.ts holds the same sum in GLSL). Over the home
// journey the Veo footage already has its own film look and haze, so the page must not add more on top: a small
// black point lets the shadows go to black, and a gentle S-curve about mid grey gives the picture its snap back.
// It is done in the display's own brightness (the colour taken to its gamma 2.2 form), because a black point of 0.03
// in linear light would be a visible crush, and in display terms it is the small lift the footage's haze has.
import { clamp, lerp } from './ease';

/** The grade over the home stretch (docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-06 (founder's phone review)"). */
export const HOME_BLACK = 0.03;
export const HOME_CONTRAST = 1.12;
/** Nothing is added where the grade is neutral. */
export const NEUTRAL_GRADE: Grade = { black: 0, contrast: 1 };
export type Grade = { black: number; contrast: number };

/** The grade at `k`, 0 (neutral) to 1 (the home grade). */
export const gradeAt = (k: number): Grade => ({ black: lerp(0, HOME_BLACK, clamp(k, 0, 1)), contrast: lerp(1, HOME_CONTRAST, clamp(k, 0, 1)) });

/** One channel through the grade, `c` in linear light. Values above 1 pass through the curve unchanged, so highlights are not flattened before tone mapping. */
export function gradeChannel(c: number, black: number, contrast: number): number {
  if (black === 0 && contrast === 1) return c;
  let p = Math.pow(Math.max(c, 0), 1 / 2.2);
  p = Math.max(p - black, 0) / (1 - black);
  const u = clamp(p, 0, 1);
  // A smoothstep has slope 1.5 at mid grey, so mixing it in by twice the excess contrast gives the slope `contrast` there.
  p += (u * u * (3 - 2 * u) - u) * (contrast - 1) * 2;
  return Math.pow(Math.max(p, 0), 2.2);
}
