// The key for the filmed clips' green screens (#1396; docs/adr/landing-and-waitlist.md section 11, "The player (#1385)").
// One sum, held twice: in GLSL for the page (components/stage/Film.tsx) and in TypeScript for the tests and for the
// posters make-clips.mjs draws. Colours are the video's own sRGB values, 0 to 1.
//
// Three things happen to a pixel near a screen. The green in it is measured by how much greener it is than its red and
// blue, and all of that green is taken out, which leaves whatever stood in front. Then its green is held between the
// middle of its red and blue and the greater of them, so it turns neither green nor red: H.264 keeps colour at half the picture's resolution, so green bleeds a pixel or two over the phone's edge
// and would show as a green ring there. Then the screen goes in, a little sooner than the green came out, so
// the bled pixels just inside the glass are screen and not a dark teal line.
//
// This file imports nothing, so node can run it as it is.
type RGB = readonly [number, number, number];

/** The comp's chroma green, #00B140. */
export const GREEN: RGB = [0, 0.694, 0.251];
/** How much greener than its red and blue the flat green is: a pixel this green is all screen. */
const FULL = GREEN[1] - GREEN[2];
/** Under this a pixel is only a little green, from the grade or the grain, and the screen does not show through it. */
const FROM = 0.05;
/** At this the screen is whole. */
const WHOLE = 0.32;
/** How far outside the display its bled green is cleared, in shares of the screenshot's width: all of it to the first, none from the second. */
export const BLEED = [0.05, 0.09] as const;
/** The screen itself goes this far out: the comp's mask is soft at its edge. */
export const MARGIN = 0.02;

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

/** What stood in front of the green, and how much of the screen shows. */
export function unmix(c: RGB): { rest: [number, number, number]; screen: number } {
  const e = c[1] - Math.max(c[0], c[2]);
  const m = clamp(e / FULL);
  const [r, g, b] = c.map((v, i) => Math.max(0, v - m * GREEN[i]));
  const least = Math.min(c[1], (r + b) / 2);
  return { rest: [r, clamp(g, least, Math.max(r, b)), b], screen: clamp((e - FROM) / (WHOLE - FROM)) };
}

/** A pixel inside the display, with the screen `s` in the green's place. */
export function keyed(c: RGB, s: RGB): [number, number, number] {
  const { rest, screen } = unmix(c);
  const m = clamp((c[1] - Math.max(c[0], c[2])) / FULL);
  const front = (1 - screen) / Math.max(1 - m, 1 - screen, 1e-4);
  return rest.map((v, i) => v * front + s[i] * screen) as [number, number, number];
}

const f = (v: number) => v.toFixed(4);
export const FILM_KEY_GLSL = /* glsl */ `
// outside is the distance outside the display in shares of the screenshot's width, negative inside. Holds the same sum as keyed().
vec3 keyed(vec3 c, vec3 s, float outside) {
  float e = c.g - max(c.r, c.b);
  float m = clamp(e / ${f(FULL)}, 0.0, 1.0);
  vec3 rest = max(c - m * vec3(${GREEN.map(f).join(', ')}), 0.0);
  float least = min(c.g, (rest.r + rest.b) * 0.5);
  rest.g = clamp(rest.g, least, max(rest.r, rest.b));
  float a = outside > ${f(MARGIN)} ? 0.0 : clamp((e - ${f(FROM)}) / ${f(WHOLE - FROM)}, 0.0, 1.0);
  vec3 k = rest * (1.0 - a) / max(max(1.0 - m, 1.0 - a), 1e-4) + s * a;
  return mix(k, c, smoothstep(${f(BLEED[0])}, ${f(BLEED[1])}, outside));
}`;
