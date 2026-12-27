import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { createPlayhead } from '../lib/playhead';

/** A window that records what is read and throws on any write: the playhead may only look. */
function watchedWindow(y: { v: number }) {
  const reads: string[] = [];
  const win = new Proxy({} as { scrollY: number }, {
    get(_t, key) {
      reads.push(String(key));
      if (key === 'scrollY') return y.v;
      throw new Error(`the playhead touched window.${String(key)}`);
    },
    set(_t, key) {
      throw new Error(`the playhead wrote window.${String(key)}`);
    },
  });
  return { win, reads };
}

const head = (y: { v: number }) => createPlayhead({ win: watchedWindow(y).win, screenPx: () => 800, beats: BEATS, tauMs: 143 });

describe('the eased timeline', () => {
  it('reads native scroll and eases only its own value toward it', () => {
    const y = { v: 0 };
    const h = head(y);
    expect(h.value()).toBe(0);
    y.v = 1600; // two screens
    expect(h.target()).toBe(2);
    const first = h.step(16);
    expect(first).toBeGreaterThan(0);
    expect(first).toBeLessThan(2);
    let v = first;
    for (let i = 0; i < 120; i++) v = h.step(16);
    expect(v).toBeCloseTo(2, 3);
  });

  it('never writes the scroll position, and reads nothing but scrollY', () => {
    const y = { v: 5000 };
    const { win, reads } = watchedWindow(y);
    const h = createPlayhead({ win, screenPx: () => 800, beats: BEATS, tauMs: 143 });
    for (let i = 0; i < 200; i++) {
      y.v = 5000 + 400 * Math.sin(i / 10);
      h.step(16.7);
    }
    expect(new Set(reads)).toEqual(new Set(['scrollY']));
    expect(y.v).toBeCloseTo(5000 + 400 * Math.sin(199 / 10), 6);
  });

  it('arrives at the same time at 30 Hz and at 120 Hz', () => {
    const a = head({ v: 4000 });
    const b = head({ v: 4000 });
    let va = 0;
    let vb = 0;
    for (let i = 0; i < 15; i++) va = a.step(1000 / 30);
    for (let i = 0; i < 60; i++) vb = b.step(1000 / 120);
    expect(va).toBeCloseTo(vb, 6);
  });

  it('clamps to the page, and settles exactly on the target', () => {
    const h = head({ v: 1e9 });
    const total = BEATS.reduce((a, b) => a + b.screens, 0);
    expect(h.target()).toBe(total);
    let v = 0;
    for (let i = 0; i < 600; i++) v = h.step(16);
    expect(v).toBe(total);
  });

  it('plays backwards when scroll goes back', () => {
    const y = { v: 8000 };
    const h = head(y);
    h.snap();
    expect(h.value()).toBe(10);
    y.v = 800;
    expect(h.step(50)).toBeLessThan(10);
  });
});

describe('no code in the story app moves the page', () => {
  const root = path.resolve(__dirname, '..');
  const files = ['lib', 'components', 'app'].flatMap((d) =>
    fs.readdirSync(path.join(root, d), { recursive: true, encoding: 'utf8' }).filter((f) => /\.(ts|tsx)$/.test(f)).map((f) => path.join(root, d, f)),
  );
  const banned = [/\bscrollTo\s*\(/, /\bscrollBy\s*\(/, /\bscrollIntoView\b/, /\bscrollTop\s*=/, /\bscrollY\s*=[^=]/, /history\.scrollRestoration\s*=/, /lenis/i, /gsap/i];
  it.each(banned.map((b) => [String(b), b] as const))('has nothing matching %s', (_n, re) => {
    for (const f of files) {
      const code = fs.readFileSync(f, 'utf8').split('\n').filter((l) => !l.trim().startsWith('//') && !l.trim().startsWith('*')).join('\n');
      expect(re.test(code), `${path.relative(root, f)} matches ${re}`).toBe(false);
    }
  });
});
