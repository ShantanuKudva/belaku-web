// Beat 2's lights: the women who walked here before. Warm points gather round the lantern in the dark
// with the footnote, then move to places along the road of beat 3, where a few stay lying
// (docs/adr/landing-and-waitlist.md section 11, "Beats 1 to 3 (#918)").
import { clamp, ease, fit } from './ease';
import { STILL } from './street';

/** How many lights. One draw of 900 points is far below what the budget phone draws in the sets. */
export const LIGHTS = 900;
/** Where the lantern floats in the dark, so the lights stand round it. */
const CENTRE = { y: 1.4, z: -2 };
/** Nearer than this and a light hides the lantern; the far end is lost in the dark. */
const NEAR = 2.5;
const FAR = 40;
/** One in four stays on the road. */
const KEEP = 0.25;

export type Lights = { home: Float32Array; road: Float32Array; keep: Float32Array; phase: Float32Array };

/** The lights' places, from a seeded generator so every visit and every test sees the same ones. */
export function buildLights(): Lights {
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const home = new Float32Array(LIGHTS * 3);
  const road = new Float32Array(LIGHTS * 3);
  const keep = new Float32Array(LIGHTS);
  const phase = new Float32Array(LIGHTS);
  for (let i = 0; i < LIGHTS; i++) {
    const a = rnd() * Math.PI * 2;
    // The power gathers more of them near the lantern than far from it.
    const r = NEAR + Math.pow(rnd(), 1.6) * FAR;
    home.set([Math.cos(a) * r, CENTRE.y + (rnd() - 0.5) * (1.5 + r * 0.25), CENTRE.z + Math.sin(a) * r], i * 3);
    // Along the road and the pavement, ahead of beat 3's camera.
    road.set([-1.6 + rnd() * 4.4, 0.03, STILL.stand - 2.5 - rnd() * 55], i * 3);
    keep[i] = rnd() < KEEP ? 1 : 0;
    phase[i] = rnd();
  }
  return { home, road, keep, phase };
}

/** How far the lights are in, and how far they have moved to the road, at progress `p` of beats 1 to 3. */
export function lightsAt(p: number) {
  return { opacity: ease.io(fit(p, 0.36, 0.48)), move: ease.io(fit(p, 0.6, 0.78)) };
}

/**
 * How much of the lantern's light the dark stretch takes, 0 to 1. Its rough walls and road are already in
 * the scene during beat 2, and lit from there they read as boxes, so they stay unseen until the lantern
 * sets off towards them.
 */
export const streetReach = (p: number) => ease.io(fit(p, 0.64, 0.76));

/** The words' patch of the screen, in clip coordinates from -1 to 1: left of `right` and below `top`. */
export function quietAt(width: number, height: number) {
  // The widest headline ends about 700 px from the left, and the lowest half of a wide screen holds the words.
  const right = clamp((710 / width) * 2 - 1, -1, 1);
  // On a phone the words fill the lowest 28% of the screen, under the road, so only that strip is kept quiet.
  return { right, top: width < height ? -0.42 : 0 };
}
