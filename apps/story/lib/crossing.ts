// Beat 4's lights: one warm light for each trip that passes the spot, and headlights smeared past as if by a
// slow shutter (docs/adr/landing-and-waitlist.md section 11, "Beats 4 and 6 (#1072)"). Ported from the approved
// sketch. Everything here is a plain function of the clock and the scroll, so every visit and every test sees
// the same lights, and no count is ever drawn: the page shows a count only when the server has computed it, and
// these lights are scenery that stand for no real trip.

/** The spot the trips pass, in the crossing set's own space: on the road, ahead of the camera. */
export const SPOT = { x: 0.55, y: 0.02, z: -7.2 } as const;
/** The spot's soft pool is 1.6 m across from its centre. */
export const SPOT_RADIUS = 1.6;

/** How many trip lights. Enough that the spot is seldom dark, few enough to count at a glance. */
export const TRIPS = 22;
/** How many headlight streaks. */
export const STREAKS = 14;

/** The nearest and farthest a trip light is from the camera along the road, in metres. */
export const NEAR_Z = -2.6;
export const FAR_Z = -13;

/** How far scrolling shifts the lights, so they move when she scrolls as well as with the clock. A turn is 1. */
const TRIP_SCROLL = 3.44;
/** The same for the streaks, in metres of their 40 m run. */
const STREAK_SCROLL = 33.75;
/** A streak's run is 40 m, from -20 to +20 along the road. */
const STREAK_RUN = 40;

export type Trip = {
  /** Where in its journey it starts, 0 to 1, spread by the golden ratio so none bunch. */
  offset: number;
  /** Journeys per second. */
  speed: number;
  /** Its side-to-side lane, in metres from the spot. */
  lane: number;
  /** 1 or -1: which way along the road it goes. */
  dir: 1 | -1;
};

/** The trips are fixed by their index alone: the same ones on every visit. */
export const trips: readonly Trip[] = Array.from({ length: TRIPS }, (_, i) => ({
  offset: (i * 0.618) % 1,
  speed: 0.055 + ((i * 7) % 5) * 0.008,
  lane: (((i * 11) % 9) - 4) * 0.32,
  dir: i % 2 ? 1 : -1,
}));

export type TripState = { x: number; y: number; z: number; /** 0 at the ends of its journey, 1 in the middle. */ glow: number };

const wrap = (v: number) => ((v % 1) + 1) % 1;

/** Where trip `i` is, `seconds` into the visit and `q` of the way through beats 4 and 6. */
export function tripAt(i: number, seconds: number, q: number): TripState {
  const t = trips[i];
  const u = wrap(seconds * t.speed + t.offset + q * TRIP_SCROLL);
  return {
    // Lanes squeeze together toward the middle of the road and spread as a light nears the ends.
    x: SPOT.x + t.lane * (0.35 + Math.abs(u - 0.5) * 2),
    // A slight bob, so each reads as carried.
    y: 0.95 + Math.sin(seconds * 2 + t.offset * 9) * 0.03,
    z: t.dir > 0 ? NEAR_Z + (FAR_Z - NEAR_Z) * u : FAR_Z + (NEAR_Z - FAR_Z) * u,
    // It fades in and out along its journey, so none pops.
    glow: Math.sin(Math.PI * u),
  };
}

/** How near the trips are to the spot, summed: each counts for how close it is, over a width of 0.9 m. */
export function nearSpot(states: readonly TripState[]): number {
  let near = 0;
  for (const s of states) near += Math.exp(-(((s.z - SPOT.z) / 0.9) ** 2));
  return near;
}

/** The spot's glow, 0 to 0.5: a floor so it is never dead, brighter as lights pass it, held by `show`. */
export const spotGlow = (near: number, show: number): number => show * Math.min(0.5, 0.14 + near * 0.1);

export type Streak = { length: number; y: number; z: number; speed: number; offset: number };

/** Headlights and lamps, smeared by the same slow shutter: fixed by index alone. */
export const streaks: readonly Streak[] = Array.from({ length: STREAKS }, (_, i) => ({
  length: 5 + (i % 4) * 2,
  y: 0.5 + ((i * 7) % 9) * 0.16,
  z: -(7 + ((i * 5) % 6) * 0.8),
  speed: (i % 2 ? 1 : -1) * (5 + (i % 5)),
  offset: i * 3.1,
}));

/** A streak's place along the road, -20 to 20 m, moving with the clock and the scroll. */
export function streakAt(i: number, seconds: number, q: number): number {
  const s = streaks[i];
  const run = seconds * s.speed + s.offset * 5 + q * STREAK_SCROLL * Math.sign(s.speed);
  return (((run % STREAK_RUN) + STREAK_RUN) % STREAK_RUN) - STREAK_RUN / 2;
}
