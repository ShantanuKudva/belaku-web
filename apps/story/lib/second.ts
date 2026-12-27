// The second cluster, beats 4 and 6: out of the dark stretch to the crossing, on through it, and onto the metro's splat.
// Ported from the approved sketch of 2026-12-02 (belaku-film-work/review/demo2/street.js), with its timings re-derived
// for the page's beats; the design is docs/adr/landing-and-waitlist.md section 11, "Beats 4 and 6 (#1072)". The night map
// stood between the two until 2026-12-27 (#1392). It is pure, like lib/demo.ts: progress `q` runs 0 to 1 over the two
// beats, and everything the scene shows is a function of it.
//
// One camera, no cut. The camera's path is joined end to end by construction: the crossing's first pose is beat 3's last,
// and the splat is moved so that its first frame is seen from the crossing's last pose.
import { Quaternion, Vector3 } from 'three';
import { BEATS } from './beats';
import { sampleCamera, type CameraPose } from './camera-track';
import { CROSSING, METRO, projectorPitch } from './cards';
import { DEMO_SCREENS, demoTrack, type Expression } from './demo';
import { clamp, ease, fit, lerp } from './ease';
import { placeOn, poseAlong, rideFov, rideShare, through, type Pose } from './splat-path';

// ---------- the timeline ----------

/** Beats 4 and 6, in screens. */
const BEATS_4_AND_6 = BEATS.slice(3, 5);
/** The second cluster starts where the first ends. */
export const SECOND_FROM = DEMO_SCREENS;
export const SECOND_SCREENS = BEATS_4_AND_6.reduce((sum, b) => sum + b.screens, 0);

/** Time in screens to progress through the cluster, held at 0 before it and 1 after. */
export const secondProgress = (t: number): number => clamp((t - SECOND_FROM) / SECOND_SCREENS, 0, 1);

/** Screens from the start of beat 4, as progress. */
const at = (screens: number) => screens / SECOND_SCREENS;
const span = (from: number, to: number) => [at(from), at(to)] as const;
/** Where beat 6 (the metro) begins. */
export const METRO_AT = at(BEATS_4_AND_6[0].screens);

/**
 * The splat starts loading when she is halfway through beat 3, three and a half screens before it is drawn: it had
 * four while the map stood between. Before then nothing of beat 6 has been fetched (the budget, #981).
 */
export const SPLAT_LOADS_AT = SECOND_FROM - BEATS[2].screens / 2;
export const splatShouldLoad = (t: number): boolean => t >= SPLAT_LOADS_AT;

/**
 * Where each handover sits, in `q`, written in screens from the start of beat 4. Each is a window the eased value
 * crosses: the one before the other has gone, the way a cut in a film is made.
 */
export const WINDOWS = {
  /** The dark stretch's light falls to black as the camera reaches its far end. */
  streetOut: span(0, 0.28),
  /** The crossing comes up out of the dark, once the street has gone. */
  crossingIn: span(0.28, 0.76),
  /** The crossing falls to black as she walks on through it, a little before beat 6 begins. */
  crossingOut: span(1.45, 1.9),
  /** The trips arrive after the crossing is up, and go before it does. */
  tripsIn: span(0.36, 0.8),
  tripsOut: span(1.45, 1.85),
  /** The metro comes up from dark over its first 0.6 of a screen. */
  metroIn: span(2, 2.64),
} as const;

const io = ease.io;
const win = (q: number, [a, b]: readonly [number, number]) => fit(q, a, b);

/** How much of the dark stretch's own light is left, 1 to 0. It multiplies the street's light and its lights. */
export const streetLight = (q: number): number => 1 - io(win(q, WINDOWS.streetOut));

/** How lit the crossing is, 0 to 1: up out of the dark, then down as the camera walks on through it. */
export const crossingLight = (q: number): number => io(win(q, WINDOWS.crossingIn)) * (1 - io(win(q, WINDOWS.crossingOut)));

/** How much of the trips' lights show, 0 to 1. */
export const tripsShow = (q: number): number => io(win(q, WINDOWS.tripsIn)) * (1 - io(win(q, WINDOWS.tripsOut)));

/** The headlight streaks: they come out of the dark first, ease back once the crossing is up, then go with it. */
export const streaksShow = (q: number): number => io(fit(q, at(0.2), at(0.56))) * (1 - 0.6 * fit(q, at(0.56), at(0.96))) * (1 - io(win(q, WINDOWS.crossingOut)));

/** The metro's light, 0 to 1, coming up from dark. It is 0 until beat 6 begins. */
export const metroLight = (q: number): number => io(win(q, WINDOWS.metroIn));

/**
 * Multisampling is turned off from here: in the dark after the crossing has gone and before the metro comes up, so
 * rebuilding the buffers is never seen. A splat blended four times a pixel took beat 6 from 60 frames a second to 20.
 */
export const MSAA_OFF_FROM = (WINDOWS.crossingOut[1] + METRO_AT) / 2;

/** The composer's samples at progress `q` of beats 4 and 6: 4 on a tier that wants them, until the splat. */
export const multisampling = (antialias: boolean, q: number): number => (antialias && q < MSAA_OFF_FROM ? 4 : 0);

/**
 * Which of the metro's two sets shows, each as its light. The splat shows only once it is ready, and the
 * projected still stands in until then, so the page never shows a hole.
 */
export function metroShows(q: number, splatReady: boolean): { splat: number; standIn: number } {
  const light = metroLight(q);
  return splatReady ? { splat: light, standIn: 0 } : { splat: 0, standIn: light };
}

/** The lantern's own light on the sets falls to a third as it leaves the dark stretch, so it never washes the crossing. */
export const lanternGlow = (q: number): number => lerp(1, 0.3, io(fit(q, 0, at(0.8))));

/** Full turns the lantern makes in the cluster: once out of the dark, once on to the metro. */
export const secondTurns = (q: number): number => io(fit(q, 0, at(0.8))) + io(fit(q, at(1.7), at(2.5)));

/** Calm on the stretch, curious at the crossing and calm at the metro (#1061). */
export function expressionAtSecond(q: number): Expression {
  return q < at(0.24) ? 'calm' : q < METRO_AT ? 'curious' : 'calm';
}

// ---------- the world ----------

/** Where the crossing set stands: its still's camera, at the origin of its own space, starts where beat 3's ends. */
export const CROSSING_AT = new Vector3(0.85, 0, -7.8);

/** The crossing's camera stands this high, at her eyes. */
const EYE = 1.6;
/** She walks on this far through the crossing, in metres, as its light goes: enough to feel, short of the trips' spot. */
const WALKS_ON = 1.6;
/** Beyond this the crossing's still is 36 degrees exactly: it is a wide screen and the still is cut top and bottom. */
const CROSSING_WIDE = 2.36;

/** What the page learns as it loads: the splat's poses, and whether the splat is ready to draw. */
export type Run = { poses: readonly Pose[] | null; splatReady: boolean };
export const newRun = (): Run => ({ poses: null, splatReady: false });

/** The metro stand-in's own still camera: its height, and its pitch up. */
const STAND_IN = { height: 1.8, pitch: projectorPitch(METRO) };
/** How far the stand-in camera drifts along the road in beat 6, in its own space, and how far it turns. */
const STAND_IN_MOVE = { to: new Vector3(1.1, 0, -1.0), yaw: -0.045 };

/** The pose of the still camera that took the metro still, in the stand-in's own space. */
export function standInOrigin(): Pose {
  return { position: new Vector3(0, STAND_IN.height, 0), quaternion: new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), STAND_IN.pitch) };
}

const yaw = new Quaternion();
const yawAxis = new Vector3(0, 1, 0);

export type Second = {
  /** Writes the camera's pose at `q` into `out`. */
  camera(q: number, run: Run, out: CameraPose): CameraPose;
  /** Where the stand-in set must stand, and where the splat must, so that each one's first view is seen from the crossing's last. */
  standInAt(): Pose;
  splatAt(run: Run): Pose | null;
};

/**
 * The camera for a screen of this shape: the walk into and on through the crossing, then the ride along the splat's path.
 */
export function makeSecond(aspect: number): Second {
  const end: CameraPose = { position: new Vector3(), quaternion: new Quaternion(), fov: 45 };
  // Beat 3's last pose, which this cluster's first pose is.
  sampleCamera(demoTrack(aspect), 1, end);

  const cross = new Vector3();
  const crossQ = new Quaternion();
  const pitchAxis = new Vector3(1, 0, 0);
  const scratch: Pose = { position: new Vector3(), quaternion: new Quaternion() };
  const along: Pose = { position: new Vector3(), quaternion: new Quaternion() };

  /** The crossing's camera, at `q` from 0 to METRO_AT. */
  const crossingPose = (q: number, out: CameraPose): CameraPose => {
    // Forward and settle (cubic out), drift across the whole beat, then on through it, gathering pace into the dark.
    const go = ease.cubicOut(fit(q, 0, at(0.64)));
    const on = fit(q, at(1.1), METRO_AT) ** 2;
    const drift = fit(q, 0, METRO_AT);
    cross.set(CROSSING_AT.x + lerp(-0.5, 0.35, drift), EYE, CROSSING_AT.z + lerp(1.6, -0.25, go) - on * WALKS_ON);
    crossQ.setFromAxisAngle(pitchAxis, projectorPitch(CROSSING));
    out.fov = lerp(aspect > CROSSING_WIDE ? CROSSING.vfov : lerp(44, 41, go), rideFov(aspect), on);
    // The first moments carry beat 3's last pose over to it, so there is no jump.
    const w = io(fit(q, 0, at(0.4)));
    out.position.lerpVectors(end.position, cross, w);
    out.quaternion.copy(end.quaternion).slerp(crossQ, w);
    out.fov = lerp(end.fov, out.fov, w);
    return out;
  };

  /** Where the camera stands when beat 4 ends: the splat's first frame, and the stand-in's, are seen from here. */
  const last: CameraPose = crossingPose(METRO_AT, { position: new Vector3(), quaternion: new Quaternion(), fov: 0 });
  const standIn = placeOn(last, standInOrigin());
  const standInAt = (): Pose => standIn;
  const splatAt = (run: Run): Pose | null => (run.poses ? placeOn(last, run.poses[0]) : null);

  return {
    standInAt,
    splatAt,
    camera(q, run, out) {
      if (q < METRO_AT) return crossingPose(q, out);
      // Beat 6: along the path the splat was filmed on, or the stand-in's gentle push until the splat is ready.
      const u = fit(q, METRO_AT, 1);
      if (run.splatReady && run.poses) {
        const at = splatAt(run);
        if (at) {
          through(at, poseAlong(run.poses, rideShare(u), along), scratch);
        }
      } else {
        const origin = standInOrigin();
        const s = rideShare(u) / 0.97;
        along.position.copy(origin.position).addScaledVector(STAND_IN_MOVE.to, s);
        along.quaternion.copy(origin.quaternion).multiply(yaw.setFromAxisAngle(yawAxis, STAND_IN_MOVE.yaw * s));
        through(standIn, along, scratch);
      }
      out.position.copy(scratch.position);
      out.quaternion.copy(scratch.quaternion);
      out.fov = rideFov(aspect);
      return out;
    },
  };
}

/**
 * The crossing is fetched when she enters beat 3, because it is small (under 0.1 MB) and the first thing the cluster
 * draws. The splat, which is not small, waits for `SPLAT_LOADS_AT`.
 */
export const SETS_LOAD_AT = BEATS.slice(0, 2).reduce((sum, b) => sum + b.screens, 0);
export const setsShouldLoad = (t: number): boolean => t >= SETS_LOAD_AT;
