import { PerspectiveCamera, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { screenPoint, sizeFor } from '../lib/screen-anchor';

function camera() {
  const c = new PerspectiveCamera(45, 1440 / 900, 0.02, 200);
  c.position.set(0.3, 1.6, -2);
  c.lookAt(-1, 1.2, -9);
  c.updateMatrixWorld();
  c.updateProjectionMatrix();
  return c;
}

describe('holding a thing to the screen', () => {
  it('puts a point on the pixel it was asked for', () => {
    const c = camera();
    for (const [sx, sy] of [[720, 450], [950, 450], [100, 800], [1400, 20]]) {
      const p = screenPoint(c, 1440, 900, sx, sy, 0.55, new Vector3());
      const ndc = p.clone().project(c);
      expect(((ndc.x + 1) / 2) * 1440).toBeCloseTo(sx, 3);
      expect((1 - (ndc.y + 1) / 2) * 900).toBeCloseTo(sy, 3);
    }
  });
  it('puts it the asked distance out along the view axis', () => {
    const c = camera();
    const p = screenPoint(c, 1440, 900, 300, 700, 0.55, new Vector3());
    const axis = new Vector3(0, 0, -1).applyQuaternion(c.quaternion);
    expect(p.clone().sub(c.position).dot(axis)).toBeCloseTo(0.55, 6);
  });
  it('sizes a thing so that it fills the pixels asked for', () => {
    const c = camera();
    const h = sizeFor(c.fov, 900, 450, 0.55);
    const a = screenPoint(c, 1440, 900, 720, 225, 0.55, new Vector3());
    const b = screenPoint(c, 1440, 900, 720, 675, 0.55, new Vector3());
    expect(a.distanceTo(b)).toBeCloseTo(h, 5);
  });
});
