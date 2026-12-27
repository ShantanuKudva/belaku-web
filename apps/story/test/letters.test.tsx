import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BEATS } from '../lib/beats';
import { ease, fit } from '../lib/ease';
import { blockProgress, labelState, letterState, riseOpacity, riseState, splitWords, windowsFor } from '../lib/letters';
import { layout } from '../lib/timeline';
import { ScrubWordsView } from '../components/ScrubWords';
import { Page } from '../components/Page';

describe('fit and the eases', () => {
  it('clamps outside the window and holds the end values', () => {
    expect(fit(-5, 0, 1, 10, 20)).toBe(10);
    expect(fit(5, 0, 1, 10, 20)).toBe(20);
    expect(fit(0.5, 0, 1, 10, 20)).toBe(15);
  });
  it('eases inside the window, and the eases start at 0 and end at 1', () => {
    for (const e of Object.values(ease)) {
      expect(e(0)).toBeCloseTo(0, 6);
      expect(e(1)).toBeCloseTo(1, 6);
    }
    expect(fit(0.5, 0, 1, 0, 1, ease.expoOut)).toBeGreaterThan(0.9);
    expect(fit(0.5, 0, 1, 0, 1, ease.cubicIn)).toBeCloseTo(0.125, 6);
  });
});

describe('the splitter', () => {
  const join = (w: string[][]) => w.map((x) => x.join('')).join(' ');

  it('splits English into words of letters and keeps every character', () => {
    const w = splitWords('Seen something? Say it.');
    expect(w.map((x) => x.length)).toEqual([4, 10, 3, 3]);
    expect(join(w)).toBe('Seen something? Say it.');
  });

  it('never breaks a Kannada conjunct: the consonants of ಕ್ಷ share one box', () => {
    const w = splitWords('ಲಕ್ಷ್ಮಿ ಕ್ಷ ಬೆಳಕು');
    expect(join(w)).toBe('ಲಕ್ಷ್ಮಿ ಕ್ಷ ಬೆಳಕು');
    // ka + virama + ssa is three code points; the platform's segmenter cuts it in two, we do not.
    expect(Array.from('ಕ್ಷ').length).toBe(3);
    expect(w[1]).toEqual(['ಕ್ಷ']);
    expect(w[0]).toEqual(['ಲ', 'ಕ್ಷ್ಮಿ']);
    // A vowel sign stays with its consonant.
    expect(w[2]).toEqual(['ಬೆ', 'ಳ', 'ಕು']);
  });

  it('never cuts inside a grapheme cluster, whatever the script', () => {
    const seg = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    for (const text of ['ಕನ್ನಡ ಬೆಳಕು', 'हिन्दी', 'é 👨‍👩‍👧', 'தமிழ்']) {
      const bounds = new Set<number>();
      let at = 0;
      for (const g of seg.segment(text.replace(/ /g, ''))) {
        bounds.add(at);
        at += g.segment.length;
      }
      let pos = 0;
      for (const word of splitWords(text)) {
        for (const letter of word) {
          expect(bounds.has(pos), `${text}: ${letter}`).toBe(true);
          pos += letter.length;
        }
      }
    }
  });

  it('keeps an emoji with its modifier, and a flag, whole', () => {
    const w = splitWords('hi 👍🏽 🇮🇳');
    expect(w[1]).toEqual(['👍🏽']);
    expect(w[2]).toEqual(['🇮🇳']);
  });

  it('keeps a combining mark with its base', () => {
    expect(splitWords('éa')[0]).toEqual(['é', 'a']);
  });
});

describe('the windows', () => {
  it('start beat 1 already in, and leave the end beat in', () => {
    const first = windowsFor(0, BEATS);
    expect(blockProgress(0, first).pin).toBe(1);
    const last = windowsFor(BEATS.length - 1, BEATS);
    expect(blockProgress(1, last).pout).toBe(0);
  });
  it('bring a middle beat in over its first part and out over its last, and nothing between', () => {
    const w = windowsFor(1, BEATS);
    expect(blockProgress(-0.5, w)).toEqual({ pin: 0, pout: 0 });
    expect(blockProgress(0, w).pin).toBeCloseTo(1 / 5, 6);
    expect(blockProgress(0.5, w)).toEqual({ pin: 1, pout: 0 });
    expect(blockProgress(1, w)).toEqual({ pin: 1, pout: 1 });
  });
});

// Up to the map ending: there the screen is given to the lights, and its words wait for them to land (test/map-ending.test.ts).
// The phone's words change in time and not by these windows (test/phone-show.test.ts).
const HANDOVERS = BEATS.findIndex((b) => b.id === 'map');

describe('the handover between beats', () => {
  it('starts each in window before the previous out window ends, so the screen is never empty of words', () => {
    const starts = layout(BEATS).starts;
    for (let i = 1; i < HANDOVERS; i++) {
      const prev = windowsFor(i - 1, BEATS);
      const next = windowsFor(i, BEATS);
      const outEnd = starts[i - 1] + prev.out[1] * BEATS[i - 1].screens;
      const inStart = starts[i] + next.in[0] * BEATS[i].screens;
      expect(inStart, `${BEATS[i - 1].id} to ${BEATS[i].id}`).toBeLessThan(outEnd);
    }
  });
  it('overlaps by a fifth of the window, so the new letters start as the old are gone', () => {
    const w = windowsFor(2, BEATS);
    const share = w.in[1] - w.in[0];
    expect(-w.in[0] / share).toBeCloseTo(1 / 5, 6);
  });
  it('never shows two beats\' words together: every part of one has gone before any part of the next comes', () => {
    const starts = layout(BEATS).starts;
    for (const tall of [false, true])
      for (let i = 1; i < HANDOVERS; i++) {
        const most = (t: number, j: number) => {
          const { pin, pout } = blockProgress((t - starts[j]) / BEATS[j].screens, windowsFor(j, BEATS, tall));
          const rs = Array.from({ length: 21 }, (_, k) => k / 20);
          return Math.max(...rs.map((r) => letterState(r, pin, pout).opacity), ...rs.map((r) => labelState(r, pin, pout).opacity), riseOpacity(0, pin, pout), riseOpacity(1, pin, pout));
        };
        for (let t = starts[i] - 1; t < starts[i] + 1; t += 0.005) expect(Math.min(most(t, i - 1), most(t, i)), `${BEATS[i - 1].id} and ${BEATS[i].id} at ${t.toFixed(3)}`).toBeLessThan(0.02);
      }
  });
  it('leaves no gap and no pile-up: the old headline is under half opacity before the new one passes it', () => {
    const starts = layout(BEATS).starts;
    for (let i = 1; i < HANDOVERS; i++) {
      const prev = windowsFor(i - 1, BEATS);
      const next = windowsFor(i, BEATS);
      const peak = (t: number, j: number, win: ReturnType<typeof windowsFor>) => {
        const { pin, pout } = blockProgress((t - starts[j]) / BEATS[j].screens, win);
        let best = 0;
        for (let k = 0; k <= 20; k++) best = Math.max(best, letterState(k / 20, pin, pout).opacity);
        return best;
      };
      const from = starts[i - 1] + prev.out[0] * BEATS[i - 1].screens;
      const to = starts[i] + 0.5;
      let gap = 0;
      for (let t = from; t < to; t += 0.01) {
        const a = peak(t, i - 1, prev);
        const b = peak(t, i, next);
        expect(Math.min(a, b), `${BEATS[i].id} piled up at ${t.toFixed(2)}`).toBeLessThanOrEqual(0.5);
        gap = a > 0.25 || b > 0.25 ? 0 : gap + 0.01;
        expect(gap, `${BEATS[i].id} empty at ${t.toFixed(2)}`).toBeLessThanOrEqual(0.15);
      }
    }
  });
});

describe('a headline letter', () => {
  const n = 12;
  const rs = Array.from({ length: n }, (_, i) => i / (n - 1));

  it('is invisible before the in window', () => {
    for (const r of rs) expect(letterState(r, 0, 0).opacity).toBe(0);
  });
  it('is at full opacity, at rest and sharp at the end of the in window', () => {
    for (const r of rs) {
      const s = letterState(r, 1, 0);
      expect(s.opacity).toBe(1);
      expect(s.x).toBe(0);
    }
  });
  it('arrives as a wave: the first letter is ahead of the last', () => {
    const a = letterState(0, 0.4, 0);
    const b = letterState(1, 0.4, 0);
    expect(a.opacity).toBeGreaterThan(b.opacity);
    expect(a.x).toBeLessThan(b.x);
  });
  it('slides a quarter of an x-height at the start, with no blur', () => {
    const s = letterState(1, 0.3, 0);
    expect(s.x).toBeCloseTo(0.25, 6);
    // A blur per letter repaints every frame on a phone; only opacity and movement are animated.
    expect(Object.keys(s).sort()).toEqual(['opacity', 'x']);
  });
  it('goes out again, and is gone when the out window ends', () => {
    for (const r of rs) expect(letterState(r, 1, 1).opacity).toBe(0);
    expect(letterState(0, 1, 0.5).opacity).toBeLessThan(1);
  });
  it('is a pure function of the timeline: the same point gives the same value forward or back', () => {
    const w = windowsFor(2, BEATS);
    const at = (u: number) => {
      const p = blockProgress(u, w);
      return letterState(0.4, p.pin, p.pout);
    };
    const forward = [0.02, 0.1, 0.2, 0.5, 0.9, 0.95].map(at);
    at(0.7);
    at(0.01);
    const back = [0.95, 0.9, 0.5, 0.2, 0.1, 0.02].map(at).reverse();
    expect(back).toEqual(forward);
  });
});

describe('a label, and a rising line', () => {
  it('slides in from the left to rest and out to the right', () => {
    expect(labelState(0.5, 0, 0).x).toBe(-1);
    expect(labelState(0.5, 1, 0)).toEqual({ opacity: 1, x: 0 });
    expect(labelState(0.5, 1, 1).x).toBe(1);
    expect(labelState(0.5, 1, 1).opacity).toBe(0);
  });
  it('rises from below its mask, later for each line, rests, and leaves upward', () => {
    expect(riseState(0, 0, 0)).toBeCloseTo(1.1, 6);
    expect(riseState(0, 1, 0)).toBe(0);
    expect(riseState(1, 0.5, 0)).toBeGreaterThan(riseState(0, 0.5, 0));
    expect(riseState(0, 1, 1)).toBeCloseTo(-1.1, 6);
    expect([riseOpacity(0, 0.2, 0), riseOpacity(0, 1, 0), riseOpacity(1, 1, 0), riseOpacity(0, 1, 0.8)]).toEqual([0, 1, 1, 0]);
  });
});

describe('the block in the page', () => {
  const html = renderToStaticMarkup(<ScrubWordsView id="3" split />);

  it('exposes the whole text to assistive tech and hides the letters', () => {
    expect(html).toContain('<span class="sr">Seen something? Say it.</span>');
    expect(html).toContain('<span class="sr">THREE TAPS. NO NAME.</span>');
    const letters = html.match(/<span class="c"[^>]*>/g) ?? [];
    expect(letters.length).toBeGreaterThan(30);
    for (const l of letters) expect(l).toContain('aria-hidden="true"');
  });
  it('keeps each word unbroken', () => {
    expect(html).toMatch(/<span class="w">/);
  });
  it('gives the whole words, still, when not split: no letter spans at all', () => {
    const plain = renderToStaticMarkup(<ScrubWordsView id="3" split={false} />);
    expect(plain).not.toContain('class="c"');
    expect(plain).toContain('Seen something? Say it.');
  });
  it('is the plain text in the server render of the page, so it reads with scripts off', () => {
    const page = renderToStaticMarkup(<Page />);
    expect(page).not.toContain('class="c"');
    expect(page).toContain('Seen something? Say it.');
  });
});

describe('Reduce Motion, Save-Data and the weak phone', () => {
  it('keep the words whole and still: the stills mode never splits', async () => {
    const { wantsScrub } = await import('../lib/letters');
    expect(wantsScrub({ mode: 'stills', reducedMotion: false })).toBe(false);
    expect(wantsScrub({ mode: 'live', reducedMotion: true })).toBe(false);
    expect(wantsScrub({ mode: undefined, reducedMotion: false })).toBe(false);
    expect(wantsScrub({ mode: 'live', reducedMotion: false })).toBe(true);
  });
});

describe('the letters on screen', () => {
  it('animate only what the GPU moves without repainting', async () => {
    const { readFileSync } = await import('node:fs');
    const src = readFileSync(new URL('../components/ScrubWords.tsx', import.meta.url), 'utf8');
    expect(src).not.toMatch(/style\.filter/);
  });
});
