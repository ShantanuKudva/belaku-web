// The small light in each open eye (#1061). It is a shape in the animation itself, made at build time from the
// eye's own path, so it takes every move, blink and change of expression the eye does, and nothing is read back
// from a canvas while the page runs.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { eyeLights } from '../face-trim.mjs';

type Key = { t: number; s: { v: [number, number][] }[] };
type Layer = { nm: string; parent?: number; ks: unknown; shapes: { it: { ty: string; ks?: { k: Key[] }; o?: { k: number } }[] }[] };
const eyes = JSON.parse(readFileSync(join(__dirname, '..', 'public', 'scene', 'face', 'guide-eyes.json'), 'utf8'));
const shipped = JSON.parse(readFileSync(join(__dirname, '..', 'public', 'scene', 'face', 'guide-eye-lights.json'), 'utf8'));
const isEye = (l: Layer) => l.nm.startsWith('Eye');
const keysOf = (l: Layer) => l.shapes[0].it.find((i) => i.ty === 'sh')?.ks?.k as Key[];
const box = (v: [number, number][]) => {
  const xs = v.map((p) => p[0]);
  const ys = v.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, rx: (x1 - x0) / 2, ry: (y1 - y0) / 2 };
};
const markers = Object.fromEntries(eyes.markers.map((m: { cm: string; tm: number }) => [m.cm, m.tm]));
const at = (l: Layer, f: number) => {
  const k = keysOf(l);
  let i = 0;
  while (i + 1 < k.length && k[i + 1].t <= f) i++;
  return box(k[i].s[0].v);
};
const pairs: [string, Layer, Layer][] = eyes.layers.map((l: Layer, i: number) => [l.nm, l, shipped.layers[i]] as [string, Layer, Layer]).filter((x: [string, Layer, Layer]) => isEye(x[1]));

describe('the eye lights file', () => {
  it('is what the script makes from the trimmed eyes', () => {
    expect(shipped).toEqual(JSON.parse(JSON.stringify(eyeLights(eyes))));
  });
  it('keeps the markers and everything that moves the eyes, so the lights move with them', () => {
    expect(shipped.markers).toEqual(eyes.markers);
    expect(pairs.length).toBe(2);
    for (const [, eye, light] of pairs) {
      expect(light.ks).toEqual(eye.ks);
      expect(light.parent).toBe(eye.parent);
    }
    expect(shipped.layers.filter((l: Layer) => !isEye(l))).toEqual(eyes.layers.filter((l: Layer) => !isEye(l)));
  });
  it.each(pairs)('%s: changes shape at the same frames as the eye', (_, eye, light) => {
    expect(keysOf(light).map((k) => k.t)).toEqual(keysOf(eye).map((k) => k.t));
  });
  it.each(pairs)('%s: sits inside an open eye, high and to one side, and round', (_, eye, light) => {
    for (const name of ['calm', 'curious']) {
      const e = at(eye, markers[name]);
      const l = at(light, markers[name]);
      expect(l.rx).toBeGreaterThan(e.rx * 0.25);
      expect(l.ry).toBeCloseTo(l.rx, 3);
      expect(l.cy).toBeLessThan(e.cy);
      expect(Math.hypot((Math.abs(l.cx - e.cx) + l.rx) / e.rx, 0)).toBeLessThan(1);
      expect((Math.abs(l.cy - e.cy) + l.ry) / e.ry).toBeLessThan(1);
    }
  });
  it.each(pairs)('%s: is gone from the crescent of the happy face', (_, __, light) => {
    const l = at(light, markers['happy.still']);
    expect(l.rx).toBe(0);
    expect(l.ry).toBe(0);
  });
  it('is fully opaque, since only its alpha is used', () => {
    for (const [, , light] of pairs) expect(light.shapes[0].it.find((i) => i.ty === 'fl')?.o?.k).toBe(100);
  });
});

describe('the page', () => {
  it('reads nothing back from a canvas to draw the face', () => {
    const src = readFileSync(join(__dirname, '..', 'lib', 'lantern-face.ts'), 'utf8');
    expect(src).not.toMatch(/getImageData|willReadFrequently/);
  });
});
