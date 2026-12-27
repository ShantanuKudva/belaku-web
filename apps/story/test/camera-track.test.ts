import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { cameraKey, sampleCamera, type CameraPose } from '../lib/camera-track';
import { DEMO_TRACK, demoTrack } from '../lib/demo';

const pose = (): CameraPose => ({ position: new Vector3(), quaternion: new Quaternion(), fov: 0 });
const at = (track: Parameters<typeof sampleCamera>[0], p: number) => {
  const out = pose();
  sampleCamera(track, p, out);
  return out;
};
const gap = (a: CameraPose, b: CameraPose) => ({
  pos: a.position.distanceTo(b.position),
  angle: a.quaternion.angleTo(b.quaternion),
  fov: Math.abs(a.fov - b.fov),
});

const UP = new Vector3(0, 1, 0);
const track = [
  cameraKey(0, new Vector3(0, 2, 0), new Vector3(0, 0, -1), UP),
  cameraKey(0.3, new Vector3(1, 2, -2), new Vector3(0, 0, -5), UP, 50),
  cameraKey(0.7, new Vector3(-1, 1, -4), new Vector3(2, 1, -9), UP, 40),
  cameraKey(1, new Vector3(0, 1, -8), new Vector3(0, 1, -20), UP),
];

describe('the camera track', () => {
  it('holds still between two keys at the same place, with no swing toward the next', () => {
    const held = [
      cameraKey(0, new Vector3(0, 2, 0), new Vector3(0, 0, 0), new Vector3(0, 0, -1)),
      cameraKey(0.1, new Vector3(0, 2, 0), new Vector3(0, 0, 0), new Vector3(0, 0, -1)),
      cameraKey(0.5, new Vector3(0.5, 1, -0.5), new Vector3(0.4, 0, -0.6), new Vector3(0, 0, -1)),
      cameraKey(1, new Vector3(0, 1.5, -2), new Vector3(0, 1.4, -4), UP),
    ];
    for (let i = 0; i <= 100; i++) expect(at(held, (0.1 * i) / 100).position.distanceTo(held[0].pos)).toBeLessThan(1e-9);
  });
  it('never backs away from where it is going as it sets off', () => {
    // Leaving a hold, the camera moves only toward the next key: the distance to it never grows.
    const held = demoTrack(1440 / 900);
    let last = Infinity;
    for (let i = 0; i <= 200; i++) {
      const d = at(held, 0.08 + (0.18 * i) / 200).position.distanceTo(held[2].pos);
      expect(d).toBeLessThanOrEqual(last + 1e-9);
      last = d;
    }
  });
  it('passes exactly through every key', () => {
    for (const k of track) {
      const s = at(track, k.p);
      const g = gap(s, { position: k.pos, quaternion: k.q, fov: k.fov });
      expect(g.pos).toBeLessThan(1e-9);
      expect(g.angle).toBeLessThan(1e-6);
      expect(g.fov).toBeLessThan(1e-9);
    }
  });

  it('is continuous at every key: no jump from one side to the other', () => {
    const e = 1e-6;
    for (const k of track.slice(1, -1)) {
      const g = gap(at(track, k.p - e), at(track, k.p + e));
      expect(g.pos).toBeLessThan(1e-4);
      expect(g.angle).toBeLessThan(1e-3);
      expect(g.fov).toBeLessThan(1e-3);
    }
  });

  it('holds the first and last keys outside the track', () => {
    expect(gap(at(track, -1), at(track, 0)).pos).toBe(0);
    expect(gap(at(track, 5), at(track, 1)).pos).toBe(0);
  });

  it('interpolates the field of view between keys', () => {
    const mid = at(track, 0.5).fov;
    expect(mid).toBeLessThan(50);
    expect(mid).toBeGreaterThan(40);
  });

  it('is a pure function of p, so scrolling back replays the same frames', () => {
    const a = at(track, 0.42);
    at(track, 0.9);
    const b = at(track, 0.42);
    expect(gap(a, b)).toEqual({ pos: 0, angle: 0, fov: 0 });
  });

  it('turns by the short way between keys', () => {
    for (let i = 1; i < 200; i++) {
      const g = gap(at(track, (i - 1) / 200), at(track, i / 200));
      expect(g.angle).toBeLessThan(0.2);
    }
  });
});

describe('the demo track (beats 1 to 3)', () => {
  it('runs from 0 to 1 with keys in order', () => {
    expect(DEMO_TRACK[0].p).toBe(0);
    expect(DEMO_TRACK[DEMO_TRACK.length - 1].p).toBe(1);
    for (let i = 1; i < DEMO_TRACK.length; i++) expect(DEMO_TRACK[i].p).toBeGreaterThanOrEqual(DEMO_TRACK[i - 1].p);
  });
  it("starts top down over the table and reaches the street projector's place", () => {
    const start = at(DEMO_TRACK, 0);
    expect(start.position.y).toBeGreaterThan(1);
    expect(start.position.x).toBeCloseTo(0);
    const atStreet = at(DEMO_TRACK, 0.74);
    expect(atStreet.position.toArray()).toEqual([0, 1.5, -3]);
    expect(atStreet.fov).toBe(45);
  });
  it('never jumps between frames, on a wide screen or a phone', () => {
    for (const track of [DEMO_TRACK, demoTrack(390 / 844)])
    for (let i = 1; i <= 2000; i++) {
      const g = gap(at(track, (i - 1) / 2000), at(track, i / 2000));
      expect(g.pos).toBeLessThan(0.05);
      expect(g.angle).toBeLessThan(0.05);
    }
  });
});
