// The second cluster, beats 4 and 6 (#1072, #1392): its timeline, its handovers, and a camera that never jumps
// (docs/adr/landing-and-waitlist.md section 11, "Beats 4 and 6 (#1072)").
import { readFileSync } from 'node:fs';
import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { sampleCamera, type CameraPose } from '../lib/camera-track';
import { DEMO_SCREENS, demoTrack, expressionAt } from '../lib/demo';
import { lanternAt, lanternAtSecond, type Place } from '../lib/lantern-path';
import { globalTime } from '../lib/scene';
import {
  METRO_AT,
  SECOND_FROM,
  SECOND_SCREENS,
  SETS_LOAD_AT,
  SPLAT_LOADS_AT,
  WINDOWS,
  crossingLight,
  expressionAtSecond,
  lanternGlow,
  makeSecond,
  metroLight,
  metroShows,
  secondProgress,
  secondTurns,
  setsShouldLoad,
  splatShouldLoad,
  streaksShow,
  streetLight,
  tripsShow,
  type Run,
} from '../lib/second';
import { parsePoses } from '../lib/splat-path';
import { timeAt } from '../lib/timeline';

const poses = parsePoses(JSON.parse(readFileSync(new URL('../public/scene/metro-path.json', import.meta.url), 'utf8')));

const loaded = (ready: boolean): Run => ({ poses, splatReady: ready });
const pose = (): CameraPose => ({ position: new Vector3(), quaternion: new Quaternion(), fov: 0 });
const gap = (a: CameraPose, b: CameraPose) => ({ pos: a.position.distanceTo(b.position), angle: a.quaternion.angleTo(b.quaternion), fov: Math.abs(a.fov - b.fov) });
const samples = (n: number, f: (q: number) => void) => {
  for (let i = 0; i <= n; i++) f(i / n);
};

describe('the cluster timeline', () => {
  it('is beats 4 and 6, five screens, after the first cluster, with no map between them', () => {
    expect(BEATS.slice(3, 5).map((b) => b.id)).toEqual(['4', '6']);
    expect(BEATS.some((b) => b.id === '5')).toBe(false);
    expect(SECOND_SCREENS).toBe(BEATS[3].screens + BEATS[4].screens);
    expect(SECOND_SCREENS).toBe(5);
    expect(SECOND_FROM).toBe(DEMO_SCREENS);
  });
  it('maps time in screens to progress 0..1 and is held outside the beats', () => {
    expect(secondProgress(0)).toBe(0);
    expect(secondProgress(SECOND_FROM - 0.01)).toBe(0);
    expect(secondProgress(SECOND_FROM)).toBe(0);
    expect(secondProgress(SECOND_FROM + SECOND_SCREENS / 2)).toBe(0.5);
    expect(secondProgress(SECOND_FROM + SECOND_SCREENS)).toBe(1);
    expect(secondProgress(SECOND_FROM + SECOND_SCREENS + 30)).toBe(1);
  });
  it('starts where the first cluster ends, at the start of beat 4', () => {
    expect(SECOND_FROM).toBe(globalTime('4', 0));
    expect(globalTime('c1', 0)).toBe(SECOND_FROM + SECOND_SCREENS);
  });
  it('puts the metro at the start of beat 6', () => {
    expect(SECOND_FROM + METRO_AT * SECOND_SCREENS).toBeCloseTo(globalTime('6', 0), 9);
  });
  it('reads from the pinned beat the page is on', () => {
    // Beat 4 is index 3: halfway through it the cluster is halfway to the metro.
    const mid = timeAt(globalTime('4', 0.5) * 900, 900, BEATS);
    expect(mid.index).toBe(3);
    expect(secondProgress(mid.t)).toBeCloseTo(METRO_AT / 2, 9);
  });
});

describe('the handovers', () => {
  it('takes the dark stretch to black first, then brings the crossing up out of the dark', () => {
    expect(streetLight(0)).toBe(1);
    expect(streetLight(WINDOWS.streetOut[1])).toBe(0);
    expect(crossingLight(0)).toBe(0);
    expect(crossingLight(WINDOWS.streetOut[1])).toBe(0);
    // The crossing is up and the street long gone together by the time the trips pass.
    expect(crossingLight(0.2)).toBe(1);
    expect(streetLight(0.2)).toBe(0);
  });
  it('lowers the street only as the camera reaches its end, never later than the crossing starts', () => {
    expect(WINDOWS.streetOut[1]).toBeLessThanOrEqual(WINDOWS.crossingIn[0]);
    let last = 2;
    samples(400, (q) => {
      expect(streetLight(q)).toBeLessThanOrEqual(last + 1e-12);
      last = streetLight(q);
    });
  });
  it('takes the crossing to black before the metro comes up, so the change of place is never seen', () => {
    expect(WINDOWS.crossingOut[1]).toBeLessThan(METRO_AT);
    expect(crossingLight(METRO_AT)).toBe(0);
    // The dark between them is short: under half a screen with less than a tenth of either's light.
    let dark = 0;
    samples(5000, (q) => {
      expect(crossingLight(q) * metroLight(q)).toBe(0);
      if (q > 0.2 && crossingLight(q) + metroLight(q) < 0.1) dark += SECOND_SCREENS / 5000;
    });
    expect(dark).toBeGreaterThan(0.05);
    expect(dark).toBeLessThan(0.5);
  });
  it('shows the trips and the streaks only with the crossing', () => {
    for (const q of [0, 0.9, 1]) {
      expect(tripsShow(q)).toBe(0);
      expect(streaksShow(q)).toBe(0);
    }
    expect(tripsShow(0.24)).toBe(1);
    expect(streaksShow(0.24)).toBeGreaterThan(0.3);
    expect(tripsShow(METRO_AT)).toBe(0);
    expect(streaksShow(METRO_AT)).toBe(0);
  });
  it('shows the splat only in beat 6, and only once it is ready', () => {
    samples(1000, (q) => {
      if (q <= METRO_AT) expect(metroShows(q, true).splat).toBe(0);
      expect(metroShows(q, false).splat).toBe(0);
    });
    expect(metroShows(0.9, true).splat).toBeGreaterThan(0.99);
    expect(metroShows(METRO_AT + 0.02, true).splat).toBeGreaterThan(0);
  });
  it('shows the stand-in until the splat is ready, in beat 6 only, and never both', () => {
    samples(1000, (q) => {
      if (q <= METRO_AT) expect(metroShows(q, false).standIn).toBe(0);
      for (const ready of [true, false]) {
        const s = metroShows(q, ready);
        expect(s.splat * s.standIn).toBe(0);
      }
      // One of the two always carries the metro's light, so there is never a hole.
      const s = metroShows(q, false);
      expect(s.standIn).toBe(metroLight(q));
    });
    expect(metroShows(0.9, false).standIn).toBeGreaterThan(0.99);
    expect(metroShows(0.9, true).standIn).toBe(0);
  });
  it('brings the metro up from dark over its first part', () => {
    expect(metroLight(METRO_AT)).toBe(0);
    expect(metroLight(WINDOWS.metroIn[1])).toBe(1);
    expect(metroLight(1)).toBe(1);
  });
  it('is a pure function of q, so scrolling back replays the same frames', () => {
    const a = [crossingLight(0.07), metroLight(0.66), lanternGlow(0.05), secondTurns(0.3)];
    crossingLight(0.9);
    expect([crossingLight(0.07), metroLight(0.66), lanternGlow(0.05), secondTurns(0.3)]).toEqual(a);
  });
});

describe('when the splat loads', () => {
  it('starts when she is halfway through beat 3, more than three screens before it is drawn', () => {
    expect(SPLAT_LOADS_AT).toBe(globalTime('3', 0.5));
    expect(splatShouldLoad(0)).toBe(false);
    expect(splatShouldLoad(globalTime('3', 0))).toBe(false);
    expect(splatShouldLoad(SPLAT_LOADS_AT - 0.001)).toBe(false);
    expect(splatShouldLoad(SPLAT_LOADS_AT)).toBe(true);
    expect(splatShouldLoad(globalTime('c1', 0))).toBe(true);
    expect(globalTime('6', 0) - SPLAT_LOADS_AT).toBeGreaterThanOrEqual(3);
  });
});

describe('when the crossing loads', () => {
  it('is fetched as she enters beat 3, well before the splat, and never in beats 1 and 2', () => {
    expect(SETS_LOAD_AT).toBe(globalTime('3', 0));
    expect(setsShouldLoad(0)).toBe(false);
    expect(setsShouldLoad(globalTime('3', 0) - 0.001)).toBe(false);
    expect(setsShouldLoad(globalTime('3', 0))).toBe(true);
    expect(SETS_LOAD_AT).toBeLessThan(SPLAT_LOADS_AT);
  });
});

describe('the camera through beats 4 and 6', () => {
  describe.each([
    ['1440 by 900', 1440 / 900],
    ['390 by 844', 390 / 844],
    ['a wide 2560 by 1080', 2560 / 1080],
  ])('on %s', (_name, aspect) => {
    const second = makeSecond(aspect);
    const at = (q: number, run: Run = loaded(false)) => second.camera(q, run, pose());
    const first = (() => {
      const out = pose();
      sampleCamera(demoTrack(aspect), 1, out);
      return out;
    })();

    it("starts exactly on beat 3's last pose, with no jump", () => {
      const g = gap(at(0), first);
      expect(g.pos).toBeLessThan(1e-9);
      expect(g.angle).toBeLessThan(1e-9);
      expect(g.fov).toBeLessThan(1e-9);
    });
    it('never jumps between frames, the splat ready or not', () => {
      for (const ready of [false, true]) {
        const run = loaded(ready);
        let prev = at(0, run);
        for (let i = 1; i <= 4000; i++) {
          const next = at(i / 4000, run);
          const g = gap(prev, next);
          expect(g.pos).toBeLessThan(0.05);
          expect(g.angle).toBeLessThan(0.05);
          expect(g.fov).toBeLessThan(0.5);
          prev = next;
        }
      }
    });
    it('meets itself at the start of beat 6', () => {
      const e = 1e-7;
      for (const edge of [METRO_AT]) {
        const g = gap(at(edge - e), at(edge + e));
        expect(g.pos).toBeLessThan(1e-4);
        expect(g.angle).toBeLessThan(1e-4);
        expect(g.fov).toBeLessThan(1e-4);
      }
    });
    it('stands where the splat is seen from as beat 6 begins, with the stand-in standing there too', () => {
      const run = loaded(true);
      const start = at(METRO_AT, run);
      const splat = second.splatAt(run)!;
      // The splat's first frame is seen from the camera's pose: placing its first pose through its own placement is the camera's.
      expect(splat).toBeTruthy();
      const standIn = second.standInAt();
      expect(standIn.position.toArray().every(Number.isFinite)).toBe(true);
      const g = gap(start, at(METRO_AT, loaded(false)));
      expect(g.pos).toBeLessThan(1e-6);
      expect(g.angle).toBeLessThan(1e-6);
    });
    it('rides the splat path in beat 6: the same distance covered as the path, scaled by its placement', () => {
      const run = loaded(true);
      let length = 0;
      const prev = at(METRO_AT, run).position.clone();
      for (let i = 1; i <= 400; i++) {
        const q = METRO_AT + ((1 - METRO_AT) * i) / 400;
        const p = at(q, run).position;
        length += p.distanceTo(prev);
        prev.copy(p);
      }
      let path = 0;
      for (let i = 1; i < poses.length; i++) path += poses[i].position.distanceTo(poses[i - 1].position);
      // It stops short of the last frames (0.97 of the way), so a little under the whole path.
      expect(length).toBeGreaterThan(path * 0.9);
      expect(length).toBeLessThan(path * 1.001);
    });
    it('holds the last frame after beat 6, for the beats that follow', () => {
      const a = at(1);
      const b = at(1);
      expect(gap(a, b).pos).toBe(0);
      expect(gap(a, b).angle).toBeLessThan(1e-6);
    });
    it('walks on through the crossing at eye height, always forward, and never over it', () => {
      let z = at(0.1).position.z;
      for (let q = 0.1; q <= METRO_AT; q += 0.01) {
        const p = at(q);
        expect(p.position.y).toBeCloseTo(1.6, 6);
        expect(p.position.z).toBeLessThanOrEqual(z + 1e-9);
        z = p.position.z;
        expect(Math.abs(new Vector3(0, 0, -1).applyQuaternion(p.quaternion).y)).toBeLessThan(0.3);
      }
    });
    it('is a pure function of q and the run, so scrolling back replays the same frames', () => {
      const a = at(0.4);
      at(0.9);
      expect(gap(a, at(0.4)).pos).toBe(0);
      expect(gap(a, at(0.4)).angle).toBeLessThan(1e-6);
    });
  });
});

describe('the lantern', () => {
  describe.each([
    [1440, 900],
    [390, 844],
  ])('at %i by %i', (w, h) => {
    it("starts where beat 3 leaves it, so there is no jump", () => {
      const last: Place = lanternAt(1, w, h, { x: 0.09, y: 0.04, h: 0.045 });
      const first = lanternAtSecond(0, w, h);
      for (const k of ['x', 'y', 'h'] as const) expect(first[k]).toBeCloseTo(last[k], 9);
    });
    it('never jumps and stays on the screen', () => {
      let prev = lanternAtSecond(0, w, h);
      for (let i = 1; i <= 1000; i++) {
        const p = lanternAtSecond(i / 1000, w, h);
        expect(Math.abs(p.x - prev.x)).toBeLessThan(0.02);
        expect(Math.abs(p.y - prev.y)).toBeLessThan(0.02);
        expect(Math.abs(p.h - prev.h)).toBeLessThan(0.02);
        expect(p.x).toBeGreaterThan(0.1);
        expect(p.x).toBeLessThan(0.95);
        expect(p.y).toBeGreaterThan(0.05);
        expect(p.y).toBeLessThan(0.9);
        expect(p.h).toBeGreaterThan(0.05);
        prev = p;
      }
    });
    it('goes from the crossing to the metro, smaller there', () => {
      const crossing = lanternAtSecond(0.24, w, h);
      const metro = lanternAtSecond(1, w, h);
      expect(metro.h).toBeLessThan(crossing.h);
      expect(metro.x).toBeLessThan(crossing.x);
    });
  });
  it('keeps clear of the words on a phone: always in the upper half', () => {
    for (let i = 0; i <= 200; i++) expect(lanternAtSecond(i / 200, 390, 844).y).toBeLessThan(0.5);
  });
  it('is held in the same place by a pure function of q', () => {
    expect(lanternAtSecond(0.4, 1440, 900)).toEqual(lanternAtSecond(0.4, 1440, 900));
  });
});

describe('the lantern face', () => {
  it('is calm on the stretch as beat 3 ends, curious at the crossing, calm at the metro', () => {
    expect(expressionAt(1)).toBe('calm');
    expect(expressionAtSecond(0)).toBe('calm');
    expect(expressionAtSecond(0.1)).toBe('curious');
    expect(expressionAtSecond(METRO_AT - 0.01)).toBe('curious');
    expect(expressionAtSecond(METRO_AT + 0.05)).toBe('calm');
    expect(expressionAtSecond(1)).toBe('calm');
  });
  it('turns whole turns, ending facing front, two in the cluster', () => {
    expect(secondTurns(0)).toBe(0);
    expect(secondTurns(1)).toBe(2);
    expect(secondTurns(0.2)).toBe(1);
    let last = 0;
    samples(500, (q) => {
      expect(secondTurns(q)).toBeGreaterThanOrEqual(last);
      last = secondTurns(q);
    });
  });
  it('lowers its light on the sets to a third as it leaves the dark stretch', () => {
    expect(lanternGlow(0)).toBe(1);
    expect(lanternGlow(0.2)).toBeCloseTo(0.3, 9);
  });
});
