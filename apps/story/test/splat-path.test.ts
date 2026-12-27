// The metro splat's camera path, parsed from COLMAP's poses (docs/adr/landing-and-waitlist.md section 11,
// "Beats 4 and 6 (#1072)"): the camera in beat 6 stays on the path the clip was filmed on, since a splat holds
// only near it.
import { readFileSync } from 'node:fs';
import { Matrix3, Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { METRO_FOCAL, METRO_FOV, RIDE_END, parsePoses, placeOn, poseAlong, rideFov, rideShare, through, type Pose } from '../lib/splat-path';

const rows = JSON.parse(readFileSync(new URL('../public/scene/metro-path.json', import.meta.url), 'utf8')) as number[][];
const poses = parsePoses(rows);
const blank = (): Pose => ({ position: new Vector3(), quaternion: new Quaternion() });

describe('the splat path', () => {
  it('has a pose for each frame of the clip', () => {
    expect(rows.length).toBe(120);
    expect(poses).toHaveLength(120);
  });
  it('puts the camera where COLMAP solved it: minus the rotation inverse applied to the translation', () => {
    // Worked a second way, with matrices: R is the world to camera rotation, C = -R^T t.
    rows.forEach((r, i) => {
      const [w, x, y, z, a, b, c] = r;
      const R = new Matrix4().makeRotationFromQuaternion(new Quaternion(x, y, z, w));
      const Rt = new Matrix3().setFromMatrix4(R).transpose();
      const C = new Vector3(a, b, c).applyMatrix3(Rt).negate();
      expect(poses[i].position.distanceTo(C)).toBeLessThan(1e-9);
    });
  });
  it('looks along the clip: three.js looks down -z where COLMAP looks down +z, and up is up where COLMAP has it down', () => {
    rows.forEach((r, i) => {
      const [w, x, y, z] = r;
      const R = new Matrix3().setFromMatrix4(new Matrix4().makeRotationFromQuaternion(new Quaternion(x, y, z, w)));
      // The camera's forward in the world is R^T applied to COLMAP's +z; its up is R^T applied to -y.
      const forward = new Vector3(0, 0, 1).applyMatrix3(R.clone().transpose());
      const up = new Vector3(0, -1, 0).applyMatrix3(R.clone().transpose());
      expect(new Vector3(0, 0, -1).applyQuaternion(poses[i].quaternion).distanceTo(forward)).toBeLessThan(1e-9);
      expect(new Vector3(0, 1, 0).applyQuaternion(poses[i].quaternion).distanceTo(up)).toBeLessThan(1e-9);
    });
  });
  it('is a smooth path: no frame jumps from the one before', () => {
    for (let i = 1; i < poses.length; i++) {
      expect(poses[i].position.distanceTo(poses[i - 1].position)).toBeLessThan(0.5);
      expect(poses[i].quaternion.angleTo(poses[i - 1].quaternion)).toBeLessThan(0.1);
    }
    expect(poses.every((p) => Math.abs(p.quaternion.length() - 1) < 1e-9)).toBe(true);
  });
  it('rejects a path that is not poses, so a broken file is a failed load', () => {
    expect(() => parsePoses([])).toThrow();
    expect(() => parsePoses([[1, 0, 0, 0, 0, 0, 0]])).toThrow();
    expect(() => parsePoses([[1, 0, 0, 0, 0, 0], [1, 0, 0, 0, 0, 0, 0]])).toThrow();
    expect(() => parsePoses([[1, 0, 0, 0, 0, 0, NaN], [1, 0, 0, 0, 0, 0, 0]])).toThrow();
  });
});

describe('the ride', () => {
  it('samples between frames: the ends are the first and last, the middle is between', () => {
    const out = blank();
    poseAlong(poses, 0, out);
    expect(out.position.distanceTo(poses[0].position)).toBe(0);
    poseAlong(poses, 1, out);
    expect(out.position.distanceTo(poses[119].position)).toBeLessThan(1e-9);
    poseAlong(poses, 0.5 / 119, out);
    expect(out.position.distanceTo(poses[0].position.clone().lerp(poses[1].position, 0.5))).toBeLessThan(1e-9);
    // Held outside the path.
    expect(poseAlong(poses, -3, blank()).position.distanceTo(poses[0].position)).toBe(0);
    expect(poseAlong(poses, 9, blank()).position.distanceTo(poses[119].position)).toBeLessThan(1e-9);
  });
  it('is eased out, arrives short of the last frames and never reverses', () => {
    expect(rideShare(0)).toBe(0);
    expect(rideShare(1)).toBeCloseTo(RIDE_END, 9);
    expect(rideShare(2)).toBeCloseTo(RIDE_END, 9);
    let last = -1;
    for (let i = 0; i <= 200; i++) {
      expect(rideShare(i / 200)).toBeGreaterThanOrEqual(last);
      last = rideShare(i / 200);
    }
    // Quick at first and slow at the end.
    expect(rideShare(0.1) - rideShare(0)).toBeGreaterThan(rideShare(1) - rideShare(0.9));
  });
});

describe('the field of view', () => {
  it("is the clip's own, from its focal length and 720-pixel height", () => {
    expect(METRO_FOV).toBeCloseTo((2 * Math.atan(360 / METRO_FOCAL) * 180) / Math.PI, 9);
    expect(METRO_FOV).toBeGreaterThan(30);
    expect(METRO_FOV).toBeLessThan(40);
  });
  it('keeps the clip height on a screen narrower than 16 by 9, and its width on a wider one', () => {
    expect(rideFov(390 / 844)).toBe(METRO_FOV);
    expect(rideFov(16 / 9)).toBe(METRO_FOV);
    const wide = rideFov(2560 / 1080);
    expect(wide).toBeLessThan(METRO_FOV);
    // Width kept: the horizontal half-angle is the clip's.
    const half = (fov: number, aspect: number) => Math.atan(Math.tan((fov * Math.PI) / 360) * aspect);
    expect(half(wide, 2560 / 1080)).toBeCloseTo(half(METRO_FOV, 16 / 9), 9);
  });
});

describe('putting the splat where its first frame is seen from', () => {
  const target: Pose = { position: new Vector3(4, 0.4, -9), quaternion: new Quaternion().setFromAxisAngle(new Vector3(1, 0.3, 0).normalize(), -0.5) };
  const placement = placeOn(target, poses[0]);
  it("carries the path's first pose exactly onto the target", () => {
    const out = through(placement, poses[0], blank());
    expect(out.position.distanceTo(target.position)).toBeLessThan(1e-9);
    expect(out.quaternion.angleTo(target.quaternion)).toBeLessThan(1e-6);
  });
  it('moves the path rigidly: distances and turns along it are kept', () => {
    for (const i of [10, 60, 119]) {
      const out = through(placement, poses[i], blank());
      expect(out.position.distanceTo(target.position)).toBeCloseTo(poses[i].position.distanceTo(poses[0].position), 9);
      expect(out.quaternion.angleTo(target.quaternion)).toBeCloseTo(poses[i].quaternion.angleTo(poses[0].quaternion), 6);
    }
  });
});
