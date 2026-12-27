// The lantern's place on the screen through beats 1 to 3 (docs/adr/landing-and-waitlist.md section 11,
// "Beats 1 to 3 (#918)"). It is held to the screen and the world moves behind it, so a circling camera never
// throws it about.
import { describe, expect, it } from 'vitest';
import { lanternAt, type Place } from '../lib/lantern-path';

const HEADER: Place = { x: 0.09, y: 0.04, h: 0.045 };
const walk = (w: number, h: number, step = 0.002) => {
  const out: Place[] = [];
  for (let p = 0; p <= 1 + 1e-9; p += step) out.push(lanternAt(p, w, h, HEADER));
  return out;
};

describe.each([
  [1440, 900],
  [390, 844],
])('at %i by %i', (w, h) => {
  const path = walk(w, h);
  it('starts on the header and stays there until the scroll is under way', () => {
    expect(path[0]).toMatchObject(HEADER);
    expect(lanternAt(0.06, w, h, HEADER)).toMatchObject(HEADER);
  });
  it('never jumps: less than 2.5% of the screen and 2.5% of its height per 0.2% of the way', () => {
    for (let i = 1; i < path.length; i++) {
      expect(Math.abs(path[i].x - path[i - 1].x)).toBeLessThan(0.025);
      expect(Math.abs(path[i].y - path[i - 1].y)).toBeLessThan(0.025);
      expect(Math.abs(path[i].h - path[i - 1].h)).toBeLessThan(0.025);
    }
  });
  it('holds still in beat 2 while the camera circles it', () => {
    const beat2 = path.slice(Math.round(0.3 / 0.002), Math.round(0.6 / 0.002));
    const span = (k: 'x' | 'y' | 'h') => Math.max(...beat2.map((q) => q[k])) - Math.min(...beat2.map((q) => q[k]));
    expect(span('x')).toBeLessThan(0.04);
    expect(span('y')).toBeLessThan(0.04);
    expect(span('h')).toBeLessThan(0.04);
  });
  it('turns round in its growth once only: it grows to lead, then shrinks onto the road', () => {
    let turns = 0;
    let dir = 0;
    for (let i = 1; i < path.length; i++) {
      const d = path[i].h - path[i - 1].h;
      if (Math.abs(d) < 1e-6) continue;
      if (dir && Math.sign(d) !== dir) turns++;
      dir = Math.sign(d);
    }
    expect(turns).toBeLessThanOrEqual(1);
  });
  it('stays on the screen', () => {
    for (const q of path) {
      expect(q.x).toBeGreaterThan(0);
      expect(q.x).toBeLessThan(1);
      expect(q.y + q.h / 2).toBeLessThan(1);
    }
  });
  it('is the same scrolling back', () => {
    for (const p of [0.17, 0.45, 0.7]) expect(lanternAt(p, w, h, HEADER)).toEqual(lanternAt(p, w, h, HEADER));
  });
});

describe('the way out of the header', () => {
  it('goes round the coffee cup on a wide screen', () => {
    // The cup's place in the still, as a share of the screen: centre (0.52, 0.36), radius 0.1 of the width.
    for (let p = 0.08; p < 0.2; p += 0.002) {
      const q = lanternAt(p, 1440, 900, HEADER);
      const dx = q.x - 0.52;
      const dy = (q.y - 0.36) * (900 / 1440);
      expect(Math.hypot(dx, dy)).toBeGreaterThan(0.1 * 0.8 + (q.h * 900) / 1440 / 2 - 0.02);
    }
  });
});
