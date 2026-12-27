// The scaffold's demo track: beats 1 to 3 of the first cluster, ported from the approved sketch
// (belaku-film-work/review/demo2). The table from above, the camera lifting off it into the dark to
// circle the lantern, then the lantern going down the road and the camera settling into the dark
// stretch's own viewpoint, which appears out of the lantern's glow. Scene tickets replace the keys,
// not the machinery. Progress `p` runs 0 to 1 over the three beats.
import { Vector3 } from 'three';
import { BEATS } from './beats';
import { cameraKey, type CameraKey } from './camera-track';
import { clamp, ease, fit, lerp } from './ease';
import { STILL } from './street';

/** Beats 1 to 3, in screens. */
export const DEMO_SCREENS = BEATS[0].screens + BEATS[1].screens + BEATS[2].screens;

/** Time in screens to progress through the cluster, held at 0 and 1 outside it. */
export const demoProgress = (t: number) => clamp(t / DEMO_SCREENS, 0, 1);

const V = (x: number, y: number, z: number) => new Vector3(x, y, z);
const UP = V(0, 1, 0);
const DOWN = V(0, 0, -1);
const ZS = STILL.stand;

/** Where the lantern floats in the dark studio between the table and the street. */
const STUDIO = V(0, 1.42, -2.0);

/** Look past the lantern so it sits right of centre while the camera circles it; the words sit left. */
function around(pos: Vector3, at: Vector3, side: number): Vector3 {
  const right = new Vector3().subVectors(at, pos).cross(UP).normalize();
  return at.clone().addScaledVector(right, side);
}

/** The table set's plane in metres, in the still's proportions (1920 by 1479). */
export const TABLE = { w: 2.4, d: 1.848 } as const;
/** The page camera's vertical field of view over the table. */
const TABLE_FOV = 45;

/**
 * How high over the table the camera starts so that it frames the table exactly as beat 1's still fills
 * the screen under it (object-fit: cover, centred): the canvas then fades in over the still with no jump.
 */
export function tableHeight(aspect: number, fov = TABLE_FOV): number {
  const tan = Math.tan((fov * Math.PI) / 360);
  // Cover: whichever side of the table is relatively shorter fills the screen; the other is cut.
  return aspect >= TABLE.w / TABLE.d ? TABLE.w / aspect / (2 * tan) : TABLE.d / (2 * tan);
}

/** The keys after the start, which do not depend on the screen's shape. */
const MOVES: readonly CameraKey[] = [
  // Beat 1: the camera sinks toward the runner as dusk falls on the table.
  cameraKey(0.26, V(0.34, 1.15, 0.24), V(0.3, 0, -0.08), DOWN),
  // Then lifts off the table into the dark, tilting up to look ahead.
  cameraKey(0.4, V(0.05, 1.55, -0.55), V(-0.45, 1.36, -2.0), UP),
  // Beat 2: it circles the lantern in the dark.
  cameraKey(0.5, V(0.95, 1.5, -1.25), around(V(0.95, 1.5, -1.25), STUDIO, -0.3), UP, 42),
  cameraKey(0.6, V(-0.7, 1.55, -1.1), around(V(-0.7, 1.55, -1.1), STUDIO, -0.3), UP, 42),
  // The lantern drifts down the road and the camera settles into the street's own viewpoint.
  cameraKey(0.74, V(0, STILL.height, ZS), V(...STILL.lookAt), UP, STILL.vfov),
  // Beat 3: walking pace along the stretch.
  cameraKey(1.0, V(0.35, 1.48, ZS - 3.2), V(-0.9, 3.6, ZS - 100), UP),
];

/** The track for a screen of this shape: it starts over the table, framed as the still is, and holds there until dusk. */
export function demoTrack(aspect: number): readonly CameraKey[] {
  const h = tableHeight(aspect);
  return [cameraKey(0.0, V(0, h, 0), V(0, 0, 0), DOWN), cameraKey(0.08, V(0, h, 0), V(0, 0, 0), DOWN), ...MOVES];
}

/** The track on a 1440 by 900 screen, for tests and anything that does not know the screen. */
export const DEMO_TRACK = demoTrack(1440 / 900);

/** How far the lantern has lit and lifted (`lift`), and how far the dark has taken over from the table (`world`). */
export const lanternState = (p: number) => ({
  lift: ease.io(fit(p, 0.08, 0.28)),
  world: ease.io(fit(p, 0.37, 0.43)),
  /** Full turns it has made: one lifting off the table, one going down the road. */
  turns: ease.io(fit(p, 0.1, 0.3)) + ease.io(fit(p, 0.62, 0.76)),
});

/**
 * The light through the cluster. Dusk falls on the table and the lantern takes over; the street's
 * own light comes up only once the lantern has arrived, so the set appears out of its glow. Each
 * set's material keeps the photograph as its own light (`table`, `street`: emissive intensity) and
 * takes the lantern's warm pool on top (`glow`). `flicker` is the lantern's breathing, around 1.
 */
export function lightAt(p: number, flicker = 1) {
  const { lift, world } = lanternState(p);
  const arrive = fit(p, 0.66, 0.8);
  return {
    // At the start the table is the still exactly, so the canvas takes over from it unseen.
    table: lerp(1, 0.05, ease.io(fit(p, 0.08, 0.3))),
    street: lerp(0, 0.72, ease.io(fit(p, 0.66, 0.82))),
    // It casts nothing on the table until it has left the header.
    glow: lerp(0.28 * lift, 1.6, world) * flicker * lerp(1, 5, arrive),
    glowDistance: lerp(2.0, 3.0, world) + arrive * 2,
    halo: lerp(0.25, 0.7, lift) * flicker,
    paper: lerp(0.42, 0.62, lift) * flicker,
    // The table undoes the tone mapping until dusk starts, so it is the still exactly (lib/tone.ts).
    undoTone: 1 - fit(p, 0.08, 0.2),
    // No bloom and no vignette on the still's frame; both come in with dusk.
    bloom: lerp(0.35, 0.7, fit(p, 0.2, 0.45)) * lerp(1, 0.75, fit(p, 0.7, 0.85)) * fit(p, 0.08, 0.2),
    vignette: lerp(0, 0.55, fit(p, 0.08, 0.4)) * lerp(1, 0.75, fit(p, 0.7, 0.85)),
  };
}

/** The faces the page wears: the story's three, and the two the lantern's moments add (lib/moments.ts). */
export type Expression = 'happy' | 'curious' | 'calm' | 'patient' | 'searching';

/** Expressions follow the story. The blink is in the eyes' Lottie file, so the page keeps none. */
export function expressionAt(p: number): Expression {
  return p < 0.1 ? 'happy' : p < 0.4 ? 'curious' : p < 0.64 ? 'happy' : 'calm';
}
