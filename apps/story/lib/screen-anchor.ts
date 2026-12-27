// Holding a thing to the screen while the camera moves: a point a given distance in front of the
// camera that lands on a screen pixel, and the world height that fills a given number of pixels at
// that distance. The lantern leads from such a point, then is handed to the world.
import { MathUtils, Vector3, type PerspectiveCamera } from 'three';

const ray = new Vector3();
const fwd = new Vector3();

/**
 * Writes into `out` the point `depth` metres in front of `camera` (along its view axis) that lands
 * on pixel (sx, sy) of a `width` by `height` screen. The camera's matrices must be current.
 */
export function screenPoint(camera: PerspectiveCamera, width: number, height: number, sx: number, sy: number, depth: number, out: Vector3): Vector3 {
  ray.set((sx / width) * 2 - 1, -(sy / height) * 2 + 1, 0.5).unproject(camera).sub(camera.position).normalize();
  fwd.set(0, 0, -1).applyQuaternion(camera.quaternion);
  return out.copy(camera.position).addScaledVector(ray, depth / ray.dot(fwd));
}

/** The world height that fills `px` pixels of a screen `height` pixels tall, `depth` metres out. */
export function sizeFor(fovDeg: number, height: number, px: number, depth: number): number {
  return ((px / height) * 2 * depth * Math.tan(MathUtils.degToRad(fovDeg) / 2));
}
