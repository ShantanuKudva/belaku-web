import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { DEMO_SCREENS, TABLE, demoProgress, demoTrack, expressionAt, lightAt } from '../lib/demo';

describe('the demo cluster (beats 1 to 3)', () => {
  it('spans the first three beats', () => {
    expect(DEMO_SCREENS).toBe(BEATS[0].screens + BEATS[1].screens + BEATS[2].screens);
  });
  it('maps time in screens to progress 0..1 and holds at the ends', () => {
    expect(demoProgress(0)).toBe(0);
    expect(demoProgress(DEMO_SCREENS / 2)).toBe(0.5);
    expect(demoProgress(DEMO_SCREENS)).toBe(1);
    expect(demoProgress(DEMO_SCREENS + 40)).toBe(1);
  });
});

describe('the light through the cluster', () => {
  it('lets dusk fall on the table and the lantern take over', () => {
    expect(lightAt(0).table).toBeGreaterThan(lightAt(0.3).table);
    expect(lightAt(0.3).table).toBeLessThan(0.1);
  });
  it('brings the street up only after the lantern has arrived, so it appears out of her glow', () => {
    expect(lightAt(0.5).street).toBe(0);
    expect(lightAt(0.66).street).toBe(0);
    expect(lightAt(0.9).street).toBeGreaterThan(0.6);
  });
  it('makes the lantern pool brighter in the street than at the table', () => {
    expect(lightAt(0.9).glow).toBeGreaterThan(lightAt(0.05).glow);
  });
  it('is a pure function of progress', () => {
    expect(lightAt(0.4)).toEqual(lightAt(0.4));
  });
});

describe('the lantern face', () => {
  it('is happy at the start, curious in the dark, happy again, then calm on the stretch', () => {
    expect(expressionAt(0.05)).toBe('happy');
    expect(expressionAt(0.2)).toBe('curious');
    expect(expressionAt(0.5)).toBe('happy');
    expect(expressionAt(0.9)).toBe('calm');
  });
});

describe('the first frame matches the still under it', () => {
  it('shows the table at its own brightness, with no vignette or bloom, until dusk starts', () => {
    for (const p of [0, 0.04, 0.08]) {
      expect(lightAt(p).table).toBe(1);
      expect(lightAt(p).vignette).toBe(0);
      expect(lightAt(p).bloom).toBe(0);
      expect(lightAt(p).undoTone).toBe(1);
    }
    expect(lightAt(0.2).undoTone).toBe(0);
    expect(lightAt(0.2).vignette).toBeGreaterThan(0);
  });
  it('frames the table the way the still fills the screen (object-fit: cover)', () => {
    const tan = Math.tan((45 * Math.PI) / 360);
    for (const aspect of [1440 / 900, 1920 / 1080, 390 / 844, 1]) {
      const start = demoTrack(aspect)[0];
      const high = 2 * start.pos.y * tan;
      const wide = high * aspect;
      // Cover: the still fills the screen and the larger side is cut, so one side matches exactly.
      expect(wide).toBeLessThanOrEqual(TABLE.w + 1e-9);
      expect(high).toBeLessThanOrEqual(TABLE.d + 1e-9);
      expect(Math.max(wide / TABLE.w, high / TABLE.d)).toBeCloseTo(1, 9);
      // Centred, as the still is.
      expect(start.pos.x).toBe(0);
      expect(start.pos.z).toBe(0);
    }
  });
});
