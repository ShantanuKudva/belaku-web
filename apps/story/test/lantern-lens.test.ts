// The lantern's own lens (docs/adr/landing-and-waitlist.md section 11, "Beats 1 to 3 (#918)"): aimed straight at
// it and shifted, so it lands where the page's camera sees it and a wide lens never stretches it near an edge.
import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { aimLens } from '../lib/lantern-lens';

const camera = new PerspectiveCamera(45, 1.6, 0.02, 200);
camera.position.set(0.3, 1.7, 0.2);
camera.lookAt(0.1, 0.2, -0.4);
camera.updateMatrixWorld();

/** How wide and tall a small ball at `at` is on the screen, in pixels of a 1440 by 900 screen. */
function ball(cam: PerspectiveCamera, at: Vector3, r: number) {
  const right = new Vector3(1, 0, 0).applyQuaternion(cam.quaternion);
  const up = new Vector3(0, 1, 0).applyQuaternion(cam.quaternion);
  const px = (v: Vector3) => v.clone().project(cam);
  const w = (px(at.clone().addScaledVector(right, r)).x - px(at.clone().addScaledVector(right, -r)).x) * 720;
  const h = (px(at.clone().addScaledVector(up, r)).y - px(at.clone().addScaledVector(up, -r)).y) * 450;
  return { w, h };
}

describe('the lantern lens', () => {
  const corner = new Vector3(-0.86, 0.86, 0.5).unproject(camera).sub(camera.position).normalize().multiplyScalar(0.7).add(camera.position);
  const lens = new PerspectiveCamera();
  aimLens(lens, camera, corner);

  it('puts it where the page camera sees it', () => {
    const a = corner.clone().project(camera);
    const b = corner.clone().project(lens);
    expect(b.x).toBeCloseTo(a.x, 5);
    expect(b.y).toBeCloseTo(a.y, 5);
  });
  it('keeps it round in the corner', () => {
    const { w, h } = ball(lens, corner, 0.02);
    expect(w / h).toBeCloseTo(1, 2);
  });
  it('is aimed straight at it', () => {
    const dir = corner.clone().sub(lens.position).normalize();
    const fwd = new Vector3(0, 0, -1).applyQuaternion(lens.quaternion);
    expect(fwd.dot(dir)).toBeCloseTo(1, 5);
  });
});
