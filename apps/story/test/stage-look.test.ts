import { describe, expect, it } from 'vitest';
import { asOnStage } from '../lib/stage-look';

const grey = (w: number, h: number, v: number) => new Uint8ClampedArray(w * h * 4).fill(v);

describe('the skyline as the stage shows it', () => {
  it('darkens the shadows, as neutral tone mapping does, and never touches the alpha', () => {
    const o = asOnStage(grey(9, 9, 60), 9, 9, [1, 1]);
    const middle = 40 * 4;
    expect(o[middle]).toBeLessThan(50);
    expect(o[middle + 3]).toBe(255);
  });
  it('darkens toward the corners of the window, sooner when the window shows less of the picture', () => {
    const at = (seen: [number, number], x: number) => asOnStage(grey(21, 21, 160), 21, 21, seen)[(10 * 21 + x) * 4];
    expect(at([1, 1], 0)).toBeLessThan(at([1, 1], 10));
    expect(at([0.3, 1], 6)).toBeLessThan(at([1, 1], 6));
    expect(at([0.3, 1], 10)).toBe(at([1, 1], 10));
  });
});
