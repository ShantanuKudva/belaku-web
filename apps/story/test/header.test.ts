import { describe, expect, it } from 'vitest';
import { BEATS, lanternLit } from '../lib/beats';

describe('the header lantern', () => {
  it('dims for clips c2 and c3, the alarm clips, and for no other beat', () => {
    const dim = BEATS.filter((b) => !lanternLit(b.id)).map((b) => b.id);
    expect(dim).toEqual(['c2', 'c3']);
  });
  it('is lit through c1 and c4, and lit again after the alarm clips', () => {
    expect(lanternLit('c1')).toBe(true);
    expect(lanternLit('c4')).toBe(true);
    expect(lanternLit('map')).toBe(true);
  });
  it('is lit for an id it does not know, so a bad id never darkens the header', () => {
    expect(lanternLit('nope')).toBe(true);
  });
});
