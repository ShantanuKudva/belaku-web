// The camera path a splat was filmed on, from COLMAP's solved poses, and how the page rides it.
// A splat holds only near that path, so the camera in beat 6 stays on it (docs/adr/landing-and-waitlist.md
// section 11, "Beats 4 and 6 (#1072)"). No three.js scene or renderer in here: poses are plain vectors, so a
// test can hold every rule.
import { MathUtils, Quaternion, Vector3 } from 'three';
import { clamp } from './ease';

export type Pose = { position: Vector3; quaternion: Quaternion };

/** The metro clip's frame is 1280 by 720 and COLMAP solved a focal length of 1152.94 px for it. */
export const METRO_FOCAL = 1152.94;
const FRAME_HALF_HEIGHT = 360;
const FRAME_ASPECT = 16 / 9;

/** The clip's vertical field of view in degrees, from its focal length. */
export const METRO_FOV = MathUtils.radToDeg(2 * Math.atan(FRAME_HALF_HEIGHT / METRO_FOCAL));

/**
 * COLMAP's camera looks down +z with y pointing down; three.js looks down -z with y up. Turning half a
 * turn about x converts one to the other.
 */
const TURN = new Quaternion(1, 0, 0, 0);

/**
 * Reads COLMAP's rows `[qw, qx, qy, qz, tx, ty, tz]`, one per frame. COLMAP gives the world to camera
 * transform, so the camera's place is minus the rotation's inverse applied to the translation.
 * Throws on a row that is not seven finite numbers, so a broken file is a failed load and not a wrong path.
 */
export function parsePoses(rows: readonly (readonly number[])[]): Pose[] {
  if (rows.length < 2) throw new Error('a camera path needs at least two frames');
  return rows.map((r, i) => {
    if (r.length !== 7 || !r.every(Number.isFinite)) throw new Error(`pose ${i} is not seven numbers`);
    const [w, x, y, z, a, b, c] = r;
    const inverse = new Quaternion(x, y, z, w).normalize().conjugate();
    return { position: new Vector3(a, b, c).applyQuaternion(inverse).negate(), quaternion: inverse.clone().multiply(TURN) };
  });
}

/**
 * The field of view for a screen of this shape. The clip is 16:9: a narrower screen keeps the clip's height, so
 * its field is the clip's own, and a wider one keeps its width, so the field is cut down to match.
 */
export function rideFov(aspect: number, fov = METRO_FOV): number {
  if (aspect <= FRAME_ASPECT) return fov;
  return MathUtils.radToDeg(2 * Math.atan((Math.tan(MathUtils.degToRad(fov) / 2) * FRAME_ASPECT) / aspect));
}

/** How far along the clip the camera gets: the last few frames are where its solve is least certain. */
export const RIDE_END = 0.97;

/**
 * How far along the path she is at `u`, 0 to 1 through beat 6. It eases out, so the ride arrives slowly and
 * the lane is held, which is where the splat is trained best.
 */
export const rideShare = (u: number): number => RIDE_END * (1 - Math.pow(1 - clamp(u, 0, 1), 1.25));

/** The camera's pose at `s` (0 to 1 of the path), between its two nearest frames. */
export function poseAlong(poses: readonly Pose[], s: number, out: Pose): Pose {
  const x = clamp(s, 0, 1) * (poses.length - 1);
  const i = Math.min(poses.length - 2, Math.floor(x));
  const f = x - i;
  out.position.lerpVectors(poses[i].position, poses[i + 1].position, f);
  out.quaternion.slerpQuaternions(poses[i].quaternion, poses[i + 1].quaternion, f);
  return out;
}

/**
 * Where to put the splat so that its first frame is seen from `target`: the rigid move that carries the
 * path's first pose onto it. Everything the camera then does along the path is the same move of the path.
 */
export function placeOn(target: Pose, first: Pose): Pose {
  const quaternion = target.quaternion.clone().multiply(first.quaternion.clone().invert());
  return { quaternion, position: target.position.clone().sub(first.position.clone().applyQuaternion(quaternion)) };
}

/** A pose in the splat's own space, as it is in the world once the splat stands at `placement`. */
export function through(placement: Pose, pose: Pose, out: Pose): Pose {
  out.position.copy(pose.position).applyQuaternion(placement.quaternion).add(placement.position);
  out.quaternion.copy(placement.quaternion).multiply(pose.quaternion);
  return out;
}
