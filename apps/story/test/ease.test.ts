import { describe, expect, it } from 'vitest';
import { clamp, ease, fit, lerp } from '../lib/ease';

describe('the eases', () => {
  const all = Object.entries(ease);
  it.each(all)('%s runs from 0 to 1', (_name, f) => {
    expect(f(0)).toBeCloseTo(0, 10);
    expect(f(1)).toBeCloseTo(1, 10);
  });
  it.each(all)('%s never goes backwards', (_name, f) => {
    let prev = f(0);
    for (let i = 1; i <= 100; i++) {
      const v = f(i / 100);
      expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
      prev = v;
    }
  });
  it('io is symmetric about the middle', () => {
    expect(ease.io(0.5)).toBeCloseTo(0.5, 10);
    expect(ease.io(0.25) + ease.io(0.75)).toBeCloseTo(1, 10);
  });
  it('cubicOut leads and cubicIn lags the line', () => {
    expect(ease.cubicOut(0.3)).toBeGreaterThan(0.3);
    expect(ease.cubicIn(0.3)).toBeLessThan(0.3);
  });
});

describe('clamp and lerp', () => {
  it('clamps both ends', () => {
    expect(clamp(-1, 0, 1)).toBe(0);
    expect(clamp(2, 0, 1)).toBe(1);
    expect(clamp(0.4, 0, 1)).toBe(0.4);
  });
  it('lerps', () => {
    expect(lerp(10, 20, 0.25)).toBe(12.5);
  });
});

describe('fit', () => {
  it('maps a window of v onto a range, linear by default', () => {
    expect(fit(5, 0, 10)).toBe(0.5);
    expect(fit(5, 0, 10, 100, 200)).toBe(150);
  });
  it('holds the ends outside the window', () => {
    expect(fit(-3, 0, 10, 1, 2)).toBe(1);
    expect(fit(30, 0, 10, 1, 2)).toBe(2);
  });
  it('applies the ease inside the window', () => {
    expect(fit(2.5, 0, 10, 0, 1, ease.cubicIn)).toBeCloseTo(0.25 ** 3, 10);
  });
  it('runs backwards when the range does', () => {
    expect(fit(0.25, 0, 1, 1, 0)).toBe(0.75);
  });
});
