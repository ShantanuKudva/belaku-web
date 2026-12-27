import { describe, expect, it } from 'vitest';
import { IDLE_MS, hintShown, nudgeAt } from '../lib/idle';

describe('the nudge when the page sits still', () => {
  it('waits four seconds of stillness', () => {
    expect(IDLE_MS).toBe(4000);
    expect(hintShown(3999)).toBe(false);
    expect(hintShown(4000)).toBe(true);
    expect(nudgeAt(0)).toBe(0);
    expect(nudgeAt(3999)).toBe(0);
  });
  it('bobs the lantern down twice, then rests, and repeats', () => {
    const at = (ms: number) => nudgeAt(IDLE_MS + ms);
    expect(at(0)).toBe(0);
    expect(at(300)).toBeGreaterThan(0.9); // first bob at its lowest
    expect(at(600)).toBeCloseTo(0, 6);
    expect(at(900)).toBeGreaterThan(0.9); // second bob
    expect(at(2000)).toBe(0); // resting
    expect(at(5300)).toBeGreaterThan(0.9); // and again
    for (let ms = 0; ms < 10000; ms += 37) expect(at(ms)).toBeGreaterThanOrEqual(0);
  });
});
