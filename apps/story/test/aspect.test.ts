import { describe, expect, it } from 'vitest';
import { aspectOf } from '../lib/aspect';

describe('the screen shape the scene is framed for', () => {
  it('is the canvas shape once it has a size', () => {
    expect(aspectOf({ width: 1440, height: 900 }, { width: 1, height: 1 })).toBeCloseTo(1.6, 9);
  });
  it('falls back to the window before the canvas is laid out, never 0 over 0', () => {
    expect(aspectOf({ width: 0, height: 0 }, { width: 390, height: 844 })).toBeCloseTo(390 / 844, 9);
    expect(aspectOf({ width: 300, height: 0 }, { width: 390, height: 844 })).toBeCloseTo(390 / 844, 9);
    expect(Number.isFinite(aspectOf({ width: 0, height: 0 }, { width: 0, height: 0 }))).toBe(true);
  });
});
