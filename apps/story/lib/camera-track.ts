// The camera track: one camera moves through connected sets on keyframes of position, direction and
// field of view, with no cut. Position goes along a Catmull-Rom curve through the key positions, so
// the path has no corners; direction is a slerp of the keys' quaternions; the field of view is
// lerped. Each segment is eased in and out, so the camera rests at a key and the path is continuous.
import { Matrix4, Quaternion, Vector3 } from 'three';
import { clamp, ease, lerp } from './ease';

export type CameraKey = { p: number; pos: Vector3; q: Quaternion; fov: number };
export type CameraPose = { position: Vector3; quaternion: Quaternion; fov: number };

const look = new Matrix4();

/** A key at progress `p`: the camera stands at `pos`, looks at `target`, with `up` overhead. */
export function cameraKey(p: number, pos: Vector3, target: Vector3, up: Vector3, fov = 45): CameraKey {
  look.lookAt(pos, target, up);
  return { p, pos, q: new Quaternion().setFromRotationMatrix(look), fov };
}

/** Catmull-Rom through p1 and p2, with p0 and p3 as the neighbours that set the tangents. */
function catmullRom(p0: Vector3, p1: Vector3, p2: Vector3, p3: Vector3, t: number, out: Vector3): Vector3 {
  const t2 = t * t;
  const t3 = t2 * t;
  return out
    .set(0, 0, 0)
    .addScaledVector(p0, -0.5 * t3 + t2 - 0.5 * t)
    .addScaledVector(p1, 1.5 * t3 - 2.5 * t2 + 1)
    .addScaledVector(p2, -1.5 * t3 + 2 * t2 + 0.5 * t)
    .addScaledVector(p3, 0.5 * t3 - 0.5 * t2);
}

/** Writes the camera's pose at progress `p` into `out`. Holds the first and last keys outside the track. */
export function sampleCamera(track: readonly CameraKey[], p: number, out: CameraPose): CameraPose {
  let i = 0;
  while (i < track.length - 2 && p > track[i + 1].p) i++;
  const k1 = track[i];
  const k2 = track[i + 1];
  const k0 = track[Math.max(0, i - 1)];
  const k3 = track[Math.min(track.length - 1, i + 2)];
  const t = ease.io(clamp((p - k1.p) / (k2.p - k1.p), 0, 1));
  // Two keys at the same place are a hold. The curve would still lean on the next key there and swing the
  // camera the other way first, which reads as a bounce on the first scroll, so a hold stays put.
  if (k1.pos.distanceToSquared(k2.pos) < 1e-12) out.position.copy(k1.pos);
  else catmullRom(k0.pos, k1.pos, k2.pos, k3.pos, t, out.position);
  out.quaternion.slerpQuaternions(k1.q, k2.q, t);
  out.fov = lerp(k1.fov, k2.fov, t);
  return out;
}
