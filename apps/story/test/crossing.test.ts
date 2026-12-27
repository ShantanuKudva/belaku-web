// Beat 4's crossing (docs/adr/landing-and-waitlist.md section 11, "Beats 4 and 6 (#1072)"): the projected still
// with its walkers painted out, one warm light for each trip that passes, and headlights smeared past. The
// lights are seeded, so every visit sees the same ones, and no number is drawn: the page shows a count only
// when the server has computed it.
import { readFileSync, readdirSync } from 'node:fs';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { CROSSING, METRO, buildCards, cardProjector, onGround, projectorPitch } from '../lib/cards';
import { FAR_Z, NEAR_Z, SPOT, STREAKS, TRIPS, nearSpot, spotGlow, streakAt, streaks, tripAt, trips } from '../lib/crossing';

describe('the crossing set', () => {
  it('stands two cards on the still, the shopfronts and the bus, with the walkers painted out of it', () => {
    expect(CROSSING.cards).toHaveLength(2);
    expect(CROSSING.cards[0].h).toBe(14);
    expect(CROSSING.cards[1].h).toBe(3.4);
  });
  it('is projected from the still: the base of each card lands on its mark', () => {
    const projector = cardProjector(CROSSING);
    const built = buildCards(CROSSING, projector);
    expect(built.cards).toHaveLength(2);
    built.cards.forEach((g, i) => {
      const uv = g.attributes.uv;
      const pos = g.attributes.position;
      const c = CROSSING.cards[i];
      // The quad's first vertex is a base corner, the one with the lowest y, at one end of the mark.
      let base = 0;
      for (let v = 1; v < pos.count; v++) if (pos.getY(v) < pos.getY(base) - 1e-9 || (Math.abs(pos.getY(v) - pos.getY(base)) < 1e-9 && pos.getX(v) < pos.getX(base))) base = v;
      const a = onGround(projector, c.a);
      expect(pos.getY(base)).toBeCloseTo(0, 6);
      const near = [a, onGround(projector, c.b)].some((m) => Math.hypot(pos.getX(base) - m.x, pos.getZ(base) - m.z) < 1e-6);
      expect(near).toBe(true);
      const mark = [c.a, c.b].find((m) => Math.abs(uv.getX(base) - m[0]) < 1e-6);
      expect(mark).toBeTruthy();
      expect(uv.getY(base)).toBeCloseTo(1 - (mark as readonly [number, number])[1], 6);
    });
  });
  it('casts a mark onto the ground in front of the camera, and refuses one above the horizon', () => {
    const p = cardProjector(CROSSING);
    const g = onGround(p, [0.5, 0.7]);
    expect(g.y).toBeCloseTo(0, 9);
    expect(g.z).toBeLessThan(0);
    expect(() => onGround(p, [0.5, 0.1])).toThrow();
  });
  it("has the still's camera look down at the crossing and up at the metro, as each photograph was taken", () => {
    expect(projectorPitch(CROSSING)).toBeLessThan(0);
    expect(projectorPitch(METRO)).toBeGreaterThan(0);
    expect(cardProjector(CROSSING).position.toArray()).toEqual([0, 1.6, 0]);
    expect(cardProjector(METRO).position.toArray()).toEqual([0, 1.8, 0]);
  });
  it("gives the metro stand-in all six of the sketch's cards", () => {
    expect(METRO.cards).toHaveLength(6);
    expect(buildCards(METRO).cards).toHaveLength(6);
  });
});

describe('the trip lights', () => {
  const states = (seconds: number, q: number) => Array.from({ length: TRIPS }, (_, i) => tripAt(i, seconds, q));
  it('are twenty-two, and the streaks fourteen', () => {
    expect(trips).toHaveLength(22);
    expect(TRIPS).toBe(22);
    expect(streaks).toHaveLength(14);
    expect(STREAKS).toBe(14);
  });
  it('are seeded: the same on every visit', () => {
    expect(states(3.7, 0.12)).toEqual(states(3.7, 0.12));
    expect(trips).toEqual(Array.from({ length: TRIPS }, (_, i) => trips[i]));
    expect(Array.from({ length: STREAKS }, (_, i) => streakAt(i, 9.1, 0.2))).toEqual(Array.from({ length: STREAKS }, (_, i) => streakAt(i, 9.1, 0.2)));
  });
  it('no two start together, so they never bunch at the same moment', () => {
    expect(new Set(trips.map((t) => t.offset.toFixed(6))).size).toBe(TRIPS);
  });
  it('run both ways along the road, between the camera and the far end', () => {
    expect(trips.some((t) => t.dir > 0) && trips.some((t) => t.dir < 0)).toBe(true);
    for (let s = 0; s < 60; s += 0.7)
      for (const t of states(s, (s % 25) / 100)) {
        expect(t.z).toBeGreaterThanOrEqual(FAR_Z - 1e-9);
        expect(t.z).toBeLessThanOrEqual(NEAR_Z + 1e-9);
        expect(t.glow).toBeGreaterThanOrEqual(0);
        expect(t.glow).toBeLessThanOrEqual(1);
        expect(t.y).toBeGreaterThan(0.9);
        expect(t.y).toBeLessThan(1);
      }
  });
  it('fade in and out along their journey, so none pops', () => {
    for (let i = 0; i < TRIPS; i++) {
      // Walking the clock a little at a time, a light's glow moves smoothly.
      let prev = tripAt(i, 0, 0.1).glow;
      for (let s = 0.05; s < 40; s += 0.05) {
        const g = tripAt(i, s, 0.1).glow;
        expect(Math.abs(g - prev)).toBeLessThan(0.1);
        prev = g;
      }
    }
  });
  it('move with the scroll as well as the clock, so scrubbing moves the traffic', () => {
    expect(tripAt(3, 5, 0.05)).not.toEqual(tripAt(3, 5, 0.15));
  });
  it("brightens the spot as lights pass it, and keeps it from ever going dead or blowing out", () => {
    const quiet = spotGlow(0, 1);
    expect(quiet).toBeGreaterThan(0.1);
    expect(spotGlow(2, 1)).toBeGreaterThan(quiet);
    expect(spotGlow(100, 1)).toBeLessThanOrEqual(0.5);
    expect(spotGlow(5, 0)).toBe(0);
    // Put one light on the spot and one far away.
    const on = nearSpot([{ x: SPOT.x, y: 1, z: SPOT.z, glow: 1 }]);
    const off = nearSpot([{ x: SPOT.x, y: 1, z: FAR_Z, glow: 1 }]);
    expect(on).toBeCloseTo(1, 9);
    expect(off).toBeLessThan(0.01);
    // Over a minute the spot sees lights pass: it is brighter some times than others.
    const glows = Array.from({ length: 600 }, (_, k) => nearSpot(states(k * 0.1, 0.1)));
    expect(Math.max(...glows)).toBeGreaterThan(Math.min(...glows) + 0.5);
  });
  it('are always headed to the same place for streaks: a run of 40 m and no more', () => {
    for (let i = 0; i < STREAKS; i++)
      for (let s = 0; s < 30; s += 1.3) {
        const x = streakAt(i, s, 0.2);
        expect(x).toBeGreaterThanOrEqual(-20);
        expect(x).toBeLessThan(20);
      }
  });
});

describe('no number is drawn', () => {
  const stage = new URL('../components/stage/', import.meta.url);
  const sources = readdirSync(stage)
    .filter((f) => /^(Crossing|Second|MetroSet)\.tsx$/.test(f))
    .map((f) => [f, readFileSync(new URL(f, stage), 'utf8')] as const);
  it('has the files to check', () => {
    expect(sources.map(([f]) => f).sort()).toEqual(['Crossing.tsx', 'MetroSet.tsx', 'Second.tsx']);
  });
  it('writes no text to the page and puts none on a texture: the lights are shapes only', () => {
    for (const [, src] of sources) {
      expect(src).not.toMatch(/textContent|innerText|innerHTML|fillText|strokeText|<Text|<Html|Billboard/);
    }
  });
  it('the crossing module offers no formatter or counter, only places and strengths', () => {
    const lib = readFileSync(new URL('../lib/crossing.ts', import.meta.url), 'utf8');
    expect(lib).not.toMatch(/toFixed|toLocaleString|String\(|\.length\b.*(?:draw|show)/);
  });
  it('keeps the spot a point on the ground, not a label', () => {
    expect(new Vector3(SPOT.x, SPOT.y, SPOT.z).y).toBeLessThan(0.1);
  });
});
