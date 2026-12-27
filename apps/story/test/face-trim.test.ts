// The trimmed face files play the same frames as the app's: a kept frame is interpolated between the
// same two keyframes, and the markers keep their names and times.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { KEPT_SECTIONS, keptRanges, trimFace, trimKeyframes } from '../face-trim.mjs';
import { HAVE_APP, LANTERN_SOURCE } from './app-repo';

const resources = join(LANTERN_SOURCE, 'Resources');
const original = (part: string) => JSON.parse(readFileSync(join(resources, `guide-${part}.json`), 'utf8'));
const shipped = (part: string) => JSON.parse(readFileSync(join(__dirname, '..', 'public', 'scene', 'face', `guide-${part}.json`), 'utf8'));

type Keys = { t: number }[];
const isKeys = (v: unknown): v is Keys => Array.isArray(v) && v.length > 0 && typeof v[0] === 'object' && v[0] !== null && !Array.isArray(v[0]) && typeof v[0].t === 'number' && 's' in v[0];

/** Every keyframe array of a tree, by its path. */
function keyframes(node: unknown, path = '', out = new Map<string, Keys>()) {
  if (isKeys(node)) out.set(path, node);
  else if (Array.isArray(node)) node.forEach((x, i) => keyframes(x, `${path}[${i}]`, out));
  else if (node && typeof node === 'object') for (const [k, v] of Object.entries(node)) keyframes(v, `${path}.${k}`, out);
  return out;
}

/** The two keyframes that bracket frame `f`: the last at or before it, and the next. */
function bracket(keys: Keys, f: number) {
  let i = 0;
  while (i + 1 < keys.length && keys[i + 1].t <= f) i++;
  return [keys[i], keys[i + 1] ?? null];
}

describe.skipIf(HAVE_APP)('the trimmed faces', () => {
  it.skip('match the app\'s own, which needs BELAKU_REPO', () => {});
});

describe.each(HAVE_APP ? ['eyes', 'mouth'] : [])('guide-%s.json, trimmed', (part) => {
  const src = original(part);
  const out = shipped(part);

  it('is what the build step writes from the app file', () => {
    expect(out).toEqual(JSON.parse(JSON.stringify(trimFace(src))));
  });

  it('keeps the markers of the played sections, with their names and times', () => {
    expect(out.markers.map((m: { cm: string }) => m.cm).sort()).toEqual([...KEPT_SECTIONS].sort());
    for (const m of out.markers) expect(src.markers).toContainEqual(m);
  });

  it('plays happy.still, calm and curious, and each has a loop', () => {
    for (const name of ['calm', 'happy.still', 'curious']) {
      expect(out.markers.some((m: { cm: string }) => m.cm === name)).toBe(true);
      expect(out.markers.some((m: { cm: string }) => m.cm === `${name}.loop`)).toBe(true);
    }
  });

  it('has the same frame rate, size and length, so no frame number moves', () => {
    for (const k of ['fr', 'ip', 'op', 'w', 'h']) expect(out[k]).toBe(src[k]);
  });

  it('holds every kept frame between the same two keyframes as the original', () => {
    // Written as JSON, a negative zero is a zero, so the original is compared as it would read from a file.
    const was = keyframes(JSON.parse(JSON.stringify(src.layers)));
    const now = keyframes(out.layers);
    expect([...now.keys()].every((k) => was.has(k))).toBe(true);
    let checked = 0;
    for (const [lo, hi] of keptRanges(src)) {
      for (let f = lo; f <= hi; f++) {
        for (const [path, keys] of was) {
          const [a, b] = bracket(keys, f);
          const kept = now.get(path);
          expect(kept, `${path} lost at frame ${f}`).toBeDefined();
          const [ka, kb] = bracket(kept as Keys, f);
          expect(ka).toEqual(a);
          expect(kb).toEqual(b);
          checked++;
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  }, 30_000);

  it('drops the keyframes of the sections it does not play', () => {
    const was = [...keyframes(src.layers).values()].reduce((n, k) => n + k.length, 0);
    const now = [...keyframes(out.layers).values()].reduce((n, k) => n + k.length, 0);
    expect(now).toBeLessThan(was / 4);
  });
});

describe('trimKeyframes', () => {
  const keys = [0, 10, 20, 30, 40].map((t) => ({ t, s: [t] }));
  it('keeps the keyframes either side of a range, so its first and last frames interpolate', () => {
    expect(trimKeyframes(keys, [[12, 25]]).map((k) => k.t)).toEqual([10, 20, 30]);
  });
  it('keeps the first keyframe for frames before it and the last for frames after it', () => {
    expect(trimKeyframes(keys, [[-5, 3]]).map((k) => k.t)).toEqual([0, 10]);
    expect(trimKeyframes(keys, [[45, 50]]).map((k) => k.t)).toEqual([40]);
  });
});
