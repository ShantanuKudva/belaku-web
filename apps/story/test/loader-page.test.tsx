// The loader is in the server HTML and shown only in live mode; the intro hides the header's wordmark
// and lantern until it brings them; neither the loader nor the intro counts as the page sitting idle.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import vm from 'node:vm';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it } from 'vitest';
import { Page } from '../components/Page';
import { EARLY_SCRIPT } from '../lib/early';
import { INTRO_SCROLL_SLACK } from '../lib/intro';
import { hintShown } from '../lib/idle';
import { idleMs, resetIdle } from '../components/idleClock';

const css = readFileSync(join(__dirname, '..', 'app', 'globals.css'), 'utf8');
const html = renderToStaticMarkup(<Page />);

/** The text of one rule: the block that follows a selector. */
const rule = (selector: string): string => {
  const at = css.indexOf(`${selector} {`);
  if (at < 0) throw new Error(`no rule for ${selector}`);
  return css.slice(at, css.indexOf('}', at));
};

describe('the loader in the page', () => {
  it('is in the server HTML, at the top, so it is there at first paint', () => {
    expect(html).toContain('<div id="loader" aria-hidden="true">');
    expect(html.indexOf('id="loader"')).toBeLessThan(html.indexOf('<header'));
    expect(html).toMatch(/class="pct">00</);
    expect(html).toContain('Belaku<sup>™</sup>');
  });
  it('is hidden unless the page is live and still loading, so the stills fallback has none', () => {
    expect(rule('#loader')).toContain('display: none');
    expect(css).toMatch(/html\[data-mode='live'\]\[data-loading\] #loader \{[^}]*display: block/);
  });
  it('draws its pictures as backgrounds that only the live mode asks for, so the stills fallback never fetches them', () => {
    expect(html).not.toMatch(/loader-(unlit|lit|happy)\.webp/);
    for (const name of ['unlit', 'lit', 'happy']) expect(css).toMatch(new RegExp(`html\\[data-mode='live'\\] #loader \\.${name} \\{[^}]*loader-${name}\\.webp`));
  });
  it('holds the page still under it', () => {
    expect(css).toMatch(/html\[data-loading\] body \{[^}]*overflow: hidden/);
  });
  it('has no red', () => {
    const block = css.slice(css.indexOf('/* The loader (#1095)'));
    expect(block).not.toMatch(/#f00|#e00|\bred\b|rgba?\(\s*2[0-5]\d,\s*[0-4]?\d,\s*[0-4]?\d/i);
  });
});

/** Runs the head script against a fake browser and returns what it set on <html>. */
function run(env: { width?: number; scrollY?: number; webgl?: boolean; reduce?: boolean }) {
  const attrs: Record<string, string> = {};
  const ctx = {
    window: {} as Record<string, unknown>,
    scrollY: env.scrollY ?? 0,
    document: {
      documentElement: { dataset: attrs, clientWidth: env.width ?? 390 },
      createElement: () => ({ getContext: () => (env.webgl === false ? null : { getExtension: () => null }) }),
    },
    navigator: { connection: { effectiveType: '4g' }, deviceMemory: 4 },
    matchMedia: (q: string) => ({ matches: env.reduce === true && q.includes('reduce') }),
  };
  ctx.window = ctx;
  vm.runInNewContext(EARLY_SCRIPT, ctx);
  return attrs;
}

describe('the head script arms the loader and the intro', () => {
  it('arms both in live mode at the top', () => {
    expect(run({})).toMatchObject({ mode: 'live', loading: '', intro: '' });
  });
  it('arms the loader but not the intro after a reload part way down', () => {
    const a = run({ scrollY: INTRO_SCROLL_SLACK + 1 });
    expect(a).toMatchObject({ mode: 'live', loading: '' });
    expect(a).not.toHaveProperty('intro');
  });
  it('arms neither in the stills fallback, which is where reduced motion and no WebGL land', () => {
    for (const env of [{ reduce: true }, { webgl: false }]) {
      const a = run(env);
      expect(a.mode).toBe('stills');
      expect(a).not.toHaveProperty('loading');
      expect(a).not.toHaveProperty('intro');
    }
  });
});

describe('the intro in the page', () => {
  it('hides the header\'s wordmark and lantern from the first paint until the intro brings them', () => {
    expect(rule("html[data-intro] #top .mark")).toContain('visibility: hidden');
    expect(css).toMatch(/html\[data-intro\] #top \.lantern[^{]*\{[^}]*visibility: hidden/);
    // The header is in the HTML either way, so the stills fallback and scripts-off still read it.
    expect(html).toContain('<span class="mark">Belaku™</span>');
  });
  it('keeps the 3D canvas out of sight until it ends, then lets the 2D lantern hand over as before', () => {
    expect(css).toMatch(/html\[data-intro\] #stage \{[^}]*opacity: 0/);
    expect(css).toContain("html[data-mode='live'][data-stage='ready'] #top .lantern { opacity: 0; }");
  });
  it('draws the hand twice, mirrored, over everything but the loader', () => {
    expect(rule('.intro-hand img')).toContain('scaleX(-1)');
    expect(rule('.intro-hand')).toMatch(/z-index: 12/);
  });
});

describe('the idle nudge', () => {
  const dataset: Record<string, string> = {};
  const g = globalThis as unknown as { document?: unknown };
  const saved = g.document;
  afterEach(() => {
    for (const k of Object.keys(dataset)) delete dataset[k];
    g.document = saved;
  });
  const withFlags = () => {
    g.document = { documentElement: { dataset } };
  };
  it('does not count the loader as idle, however long it lasts', () => {
    withFlags();
    dataset.loading = '';
    expect(hintShown(idleMs(performance.now() + 60_000))).toBe(false);
  });
  it('does not count the intro as idle', () => {
    withFlags();
    dataset.intro = '';
    expect(hintShown(idleMs(performance.now() + 60_000))).toBe(false);
  });
  it('starts counting only after they have gone', () => {
    withFlags();
    dataset.loading = '';
    const t = performance.now() + 60_000;
    idleMs(t);
    delete dataset.loading;
    expect(idleMs(t + 1000)).toBe(1000);
    resetIdle();
    expect(idleMs(performance.now() + 10)).toBeLessThan(100);
  });
});
