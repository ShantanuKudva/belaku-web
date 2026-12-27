// The lantern's two moments, the proud bounce and the shy thank-you, as approved by the founder
// on 2026-12-05 from a sketch (docs/adr/landing-and-waitlist.md section 11, "The proud bounce and the shy thank-you
// (#923)"). Both use faces the app already has; only the lantern's movement is new. Distances are in the lantern
// mesh's own units, where it is 2.3 tall, so they scale with it wherever it is on the screen.
import { clamp, ease, fit } from './ease';

export type Moment = 'proud' | 'shy';
export type MomentFace = 'calm' | 'happy' | 'searching' | 'patient';

export type MomentPose = {
  face: MomentFace;
  /** Up, in mesh units. */
  lift: number;
  /** Height scale: under 1 is squashed (it keeps its volume, so it widens as it squashes). */
  squash: number;
  /** Rotation about the view axis, the forward axis and the up axis, in radians. */
  lean: number;
  bow: number;
  turn: number;
  /** A multiple of the paper's own glow. */
  glow: number;
};

/** How long each moment lasts before the lantern is back at rest. */
export const MOMENT_SECONDS: Record<Moment, number> = { proud: 3.2, shy: 4 };

const hump = (t: number) => Math.sin(Math.PI * clamp(t, 0, 1));

/** When the proud bounce touches down, in seconds into it: the lantern's squash starts here. Nothing else is drawn at this moment: the dust puff the first build lifted here is gone (docs/adr/landing-and-waitlist.md, 2026-12-06). */
export const PROUD_LANDS_AT = 1.05;

function proud(t: number): MomentPose {
  // Crouch, hop, a squash on landing, a small second hop, settle.
  const crouch = fit(t, 0.2, 0.45);
  const up = fit(t, 0.45, 0.8);
  const land = fit(t, PROUD_LANDS_AT, PROUD_LANDS_AT + 0.2);
  const hop2 = fit(t, 1.25, 1.6);
  const rest = fit(t, 1.6, 2);
  const lift = 0.55 * hump(ease.io(fit(t, 0.45, PROUD_LANDS_AT))) + 0.15 * hump(hop2);
  const squash = 1 - (t < 0.45 ? 0.08 * hump(crouch) : 0) + (t < 0.8 ? 0.05 * hump(up) : 0) - 0.1 * hump(land) - 0.04 * hump(rest);
  return {
    // The happy face from the crouch until it has settled.
    face: t > 0.2 && t < MOMENT_SECONDS.proud ? 'happy' : 'calm',
    lift,
    squash,
    lean: 0.06 * Math.sin(Math.PI * 2 * fit(t, 0.5, 1.05)),
    bow: 0,
    turn: 0,
    glow: 1 + 0.35 * hump(fit(t, 0.4, 2.4)),
  };
}

function shy(t: number): MomentPose {
  // A glance aside, then eyes down with a small smile, a little bow and a turn away, then back, a touch warmer.
  const glance = fit(t, 0.1, 0.5) * (1 - fit(t, 0.9, 1.1));
  const bow = hump(fit(t, 0.9, 2.4));
  const away = hump(fit(t, 1, 2.6));
  return {
    face: t < 0.1 ? 'calm' : t < 0.9 ? 'searching' : t < 2.9 ? 'patient' : 'happy',
    lift: -0.06 * bow,
    squash: 1,
    lean: 0.05 * away,
    bow: 0.16 * bow,
    turn: -0.32 * away + 0.12 * glance,
    glow: 1 + 0.2 * fit(t, 1.2, 2.2) * (1 - 0.5 * fit(t, 3.2, 4)),
  };
}

/** The lantern's pose `t` seconds into a moment. */
export const momentAt = (m: Moment, t: number): MomentPose => (m === 'proud' ? proud(t) : shy(t));

/** `?moment=proud` or `?moment=shy` plays one over and over, for checking. The page plays only the thank-you, at the end card (lib/end.ts). */
export function momentWanted(search: string): Moment | null {
  const m = new URLSearchParams(search).get('moment');
  return m === 'proud' || m === 'shy' ? m : null;
}
