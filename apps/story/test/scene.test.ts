import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { layout } from '../lib/timeline';
import { globalTime, sampleScene, sampleTrack } from '../lib/scene';

const mid = (id: string) => {
  const { starts } = layout(BEATS);
  const i = BEATS.findIndex((b) => b.id === id);
  return starts[i] + BEATS[i].screens / 2;
};

describe('sampleTrack', () => {
  const keys = [
    { t: 0, v: [0, 10] },
    { t: 2, v: [4, 20] },
  ];
  it('holds the first and last keys outside their range', () => {
    expect(sampleTrack(keys, -5)).toEqual([0, 10]);
    expect(sampleTrack(keys, 9)).toEqual([4, 20]);
  });
  it('interpolates every channel and is exact at a key', () => {
    expect(sampleTrack(keys, 2)).toEqual([4, 20]);
    const m = sampleTrack(keys, 1);
    expect(m[0]).toBeCloseTo(2);
    expect(m[1]).toBeCloseTo(15);
  });
  it('plays backwards by sampling an earlier time', () => {
    expect(sampleTrack(keys, 0.5)).toEqual(sampleTrack(keys, 0.5));
    expect(sampleTrack(keys, 0.5)[0]).toBeLessThan(sampleTrack(keys, 1.5)[0]);
  });
});

describe('globalTime', () => {
  it('turns a beat id and a fraction into screens from the top', () => {
    expect(globalTime('1', 0)).toBe(0);
    expect(globalTime('2', 0)).toBe(2);
    expect(globalTime('2', 0.5)).toBe(3.5);
  });
  it('throws on a beat that does not exist, so a typo in a track fails loudly', () => {
    expect(() => globalTime('99', 0)).toThrow();
  });
});

describe('sampleScene', () => {
  it('is a pure function of time', () => {
    expect(sampleScene(7.25)).toEqual(sampleScene(7.25));
  });
  it('turns the ground flat dark for clips c2 and c3, and night again for the map', () => {
    const lum = (id: string) => sampleScene(mid(id)).bg.reduce((a, c) => a + c, 0);
    expect(lum('map')).toBe(lum('6'));
    expect(lum('c2')).toBeLessThan(lum('6'));
    expect(sampleScene(mid('c2')).bg).toEqual(sampleScene(mid('c3')).bg);
  });
  it('holds one flat dark ground behind every clip, c1 and c4 as well', () => {
    const flat = sampleScene(mid('c1')).bg;
    expect(flat.every((c) => c < 0.06)).toBe(true);
    expect(sampleScene(mid('c4')).bg).toEqual(flat);
  });
});
