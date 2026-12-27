import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLAD_AFTER_MS, GLAD_MS, gladFrames } from '../lib/glad';

const css = readFileSync(new URL('../app/globals.css', import.meta.url), 'utf8');
const up = (t: string) => -Number(/translateY\((-?[\d.]+)%/.exec(t)?.[1]);

describe('the lantern on "You\'re on the list."', () => {
  const frames = gladFrames();
  it('bounces, then stands still for the rest of the beat, and repeats with no jump', () => {
    expect(Math.max(...frames.map((f) => up(f.transform)))).toBeGreaterThan(15);
    const [stop, end] = frames.slice(-2);
    expect(end.offset).toBe(1);
    expect((end.offset - stop.offset) * GLAD_MS).toBeGreaterThan(1500);
    expect(stop.transform).toBe(end.transform);
    expect(end.transform.replace(/-0\.00/g, '0.00')).toBe(frames[0].transform.replace(/-0\.00/g, '0.00'));
  });
  it('keeps its frames in order', () => {
    frames.slice(1).forEach((f, i) => expect(f.offset).toBeGreaterThan(frames[i].offset));
  });
  it('keeps the arrow\'s beat, and waits until it is lit', () => {
    expect(css).toContain(`animation: draw ${GLAD_MS / 1000}s`);
    expect(Number(/glad-unlit ([\d.]+)s/.exec(css)?.[1]) * 1000 - GLAD_AFTER_MS).toBeLessThanOrEqual(100);
  });
});
