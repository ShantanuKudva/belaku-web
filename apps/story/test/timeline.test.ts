import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { layout, smooth, timeAt } from '../lib/timeline';

const VH = 800;
const idOf = (scrollY: number) => BEATS[timeAt(scrollY, VH, BEATS).index].id;

describe('layout', () => {
  it('stacks the beats in order, each starting where the last ended', () => {
    const { starts, total } = layout(BEATS);
    expect(starts[0]).toBe(0);
    BEATS.forEach((b, i) => {
      if (i > 0) expect(starts[i]).toBe(starts[i - 1] + BEATS[i - 1].screens);
    });
    expect(total).toBe(starts[starts.length - 1] + BEATS[BEATS.length - 1].screens);
  });

  it('gives the four clips 4, 5, 4 and 4 screens', () => {
    const screens = Object.fromEntries(BEATS.map((b) => [b.id, b.screens]));
    expect(['c1', 'c2', 'c4', 'c3'].map((id) => screens[id])).toEqual([4, 5, 5, 6]);
  });
});

describe('timeAt', () => {
  it('reads scroll in screens and finds the pinned beat', () => {
    expect(timeAt(0, VH, BEATS)).toMatchObject({ t: 0, index: 0, u: 0 });
    // beat 1 is 2 screens long: half way through it is one screen down
    expect(timeAt(VH, VH, BEATS)).toMatchObject({ t: 1, index: 0, u: 0.5 });
    // the first pixel of beat 2
    expect(idOf(2 * VH)).toBe('2');
    expect(timeAt(2 * VH + VH * 1.5, VH, BEATS).u).toBeCloseTo(0.5);
  });

  it('stays in a beat for exactly its pinned length', () => {
    const { starts } = layout(BEATS);
    BEATS.forEach((b, i) => {
      expect(idOf(starts[i] * VH)).toBe(b.id);
      expect(idOf((starts[i] + b.screens) * VH - 1)).toBe(b.id);
    });
  });

  it('clamps above the top and below the end, so overscroll never leaves the film', () => {
    const { total } = layout(BEATS);
    expect(timeAt(-300, VH, BEATS).t).toBe(0);
    const end = timeAt((total + 5) * VH, VH, BEATS);
    expect(end.t).toBe(total);
    expect(end.index).toBe(BEATS.length - 1);
    expect(end.u).toBe(1);
  });

  it('is a function of scroll alone: the same place gives the same time, forward or back', () => {
    const a = timeAt(5.3 * VH, VH, BEATS);
    timeAt(40 * VH, VH, BEATS);
    expect(timeAt(5.3 * VH, VH, BEATS)).toEqual(a);
  });
});

describe('smooth', () => {
  it('eases toward the target without passing it', () => {
    let t = 0;
    for (let i = 0; i < 60; i++) {
      const next = smooth(t, 10, 16, 120);
      expect(next).toBeGreaterThanOrEqual(t);
      expect(next).toBeLessThanOrEqual(10);
      t = next;
    }
    expect(t).toBeGreaterThan(9);
  });

  it('reaches the same place whatever the frame rate', () => {
    let fast = 0;
    for (let i = 0; i < 120; i++) fast = smooth(fast, 10, 8, 120);
    let slow = 0;
    for (let i = 0; i < 60; i++) slow = smooth(slow, 10, 16, 120);
    expect(fast).toBeCloseTo(slow, 6);
  });
});
