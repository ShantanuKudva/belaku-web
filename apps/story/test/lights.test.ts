// Beat 2's lights (docs/adr/landing-and-waitlist.md section 11, "Beats 1 to 3 (#918)"): warm points gather
// round the lantern with the footnote, then move to places along the road, where a few stay. And the dark
// stretch stays unseen until its own moment, so beat 2 is the dark and the lights, with no shapes in it.
import { describe, expect, it } from 'vitest';
import { LIGHTS, buildLights, lightsAt, quietAt, streetReach } from '../lib/lights';
import { STILL } from '../lib/street';

describe('the lights', () => {
  const l = buildLights();
  it('are the same on every visit', () => {
    expect(buildLights()).toEqual(l);
    expect(l.home.length).toBe(LIGHTS * 3);
  });
  it('stand round the lantern, 2.5 to 43 m away', () => {
    for (let i = 0; i < LIGHTS; i++) {
      const r = Math.hypot(l.home[i * 3], l.home[i * 3 + 2] + 2);
      expect(r).toBeGreaterThanOrEqual(2.49);
      expect(r).toBeLessThanOrEqual(43);
    }
  });
  it('land on the road of beat 3, ahead of its camera', () => {
    for (let i = 0; i < LIGHTS; i++) {
      expect(l.road[i * 3]).toBeGreaterThanOrEqual(-1.6);
      expect(l.road[i * 3]).toBeLessThanOrEqual(2.8);
      expect(l.road[i * 3 + 1]).toBeLessThan(0.1);
      expect(l.road[i * 3 + 2]).toBeLessThan(STILL.stand);
    }
  });
  it('mostly fade on the road, and one in four stays', () => {
    const kept = Array.from(l.keep).filter((k) => k === 1).length / LIGHTS;
    expect(kept).toBeGreaterThan(0.2);
    expect(kept).toBeLessThan(0.3);
  });
});

describe('the timeline', () => {
  it('has no lights on the table, all of them in beat 2, and the road full by beat 3', () => {
    expect(lightsAt(0.3)).toEqual({ opacity: 0, move: 0 });
    expect(lightsAt(0.5)).toEqual({ opacity: 1, move: 0 });
    expect(lightsAt(0.8)).toEqual({ opacity: 1, move: 1 });
  });
  it('moves the lights while the lantern goes down the road', () => {
    const m = [0.6, 0.65, 0.7, 0.75, 0.78].map((p) => lightsAt(p).move);
    expect(m[0]).toBe(0);
    expect([...m].sort((a, b) => a - b)).toEqual(m);
    expect(m[4]).toBe(1);
  });
  it('keeps the dark stretch unseen until the lantern sets off towards it', () => {
    for (const p of [0, 0.2, 0.4, 0.5, 0.6]) expect(streetReach(p)).toBe(0);
    expect(streetReach(0.7)).toBeGreaterThan(0);
    expect(streetReach(0.78)).toBe(1);
  });
});

describe('the quiet patch behind the words', () => {
  it('covers the words at the bottom left on a wide screen and the bottom on a phone', () => {
    const wide = quietAt(1440, 900);
    // The widest headline ends at 702 px of 1440; past it the road is clear for the lights.
    expect(((wide.right + 1) / 2) * 1440).toBeGreaterThan(700);
    expect(((wide.right + 1) / 2) * 1440).toBeLessThan(740);
    const phone = quietAt(390, 844);
    expect(phone.right).toBeGreaterThanOrEqual(1);
    // The words start 72% of the way down a phone; the road above them keeps its lights.
    expect(phone.top).toBeLessThan(-0.35);
    expect(phone.top).toBeGreaterThan(-0.5);
  });
});
