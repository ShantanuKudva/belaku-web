import { describe, expect, it } from 'vitest';
import { MOMENT_SECONDS, momentAt, momentWanted } from '../lib/moments';

describe('the proud bounce', () => {
  it('wears the happy face from the crouch until it settles, then calm', () => {
    expect(momentAt('proud', 0).face).toBe('calm');
    for (const t of [0.3, 0.7, 1.2, 2.5]) expect(momentAt('proud', t).face).toBe('happy');
    expect(momentAt('proud', MOMENT_SECONDS.proud).face).toBe('calm');
  });
  it('hops up, squashes on landing and comes to rest where it began', () => {
    const top = Math.max(...Array.from({ length: 100 }, (_, i) => momentAt('proud', i / 50).lift));
    expect(top).toBeGreaterThan(0.4);
    expect(momentAt('proud', 1.15).squash).toBeLessThan(0.95);
    const end = momentAt('proud', MOMENT_SECONDS.proud);
    expect(end.lift).toBeCloseTo(0, 6);
    expect(end.squash).toBeCloseTo(1, 6);
  });
  it('brightens its glow and lets it fall back', () => {
    expect(momentAt('proud', 1.4).glow).toBeGreaterThan(1.2);
    expect(momentAt('proud', MOMENT_SECONDS.proud).glow).toBeCloseTo(1, 6);
  });
});

describe('the shy thank-you', () => {
  it('glances aside, closes its eyes with a small smile, then comes back happy', () => {
    expect(momentAt('shy', 0.3).face).toBe('searching');
    expect(momentAt('shy', 1.6).face).toBe('patient');
    expect(momentAt('shy', 3.0).face).toBe('happy');
  });
  it('bows a little and turns away, then faces her again', () => {
    const mid = momentAt('shy', 1.7);
    expect(mid.bow).toBeGreaterThan(0.1);
    expect(mid.turn).toBeLessThan(-0.2);
    const end = momentAt('shy', MOMENT_SECONDS.shy);
    expect(end.bow).toBeCloseTo(0, 6);
    expect(end.turn).toBeCloseTo(0, 6);
  });
  it('ends a touch warmer than it began', () => {
    expect(momentAt('shy', 2.4).glow).toBeGreaterThan(1.1);
  });
});

describe('playing a moment', () => {
  it('only plays one the page asks for, and only those two', () => {
    expect(momentWanted('?moment=proud')).toBe('proud');
    expect(momentWanted('?moment=shy')).toBe('shy');
    expect(momentWanted('?moment=laugh')).toBeNull();
    expect(momentWanted('')).toBeNull();
  });
});
