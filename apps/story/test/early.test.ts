import { describe, expect, it } from 'vitest';
import vm from 'node:vm';
import { EARLY_SCRIPT } from '../lib/early';

/** Runs the head script against a fake browser and returns the attributes it set on <html>. */
function run(env: { connection?: object; deviceMemory?: number; reduce?: boolean; webgl?: boolean; width?: number }) {
  const attrs: Record<string, string> = {};
  const ctx = {
    window: {} as Record<string, unknown>,
    document: {
      documentElement: {
        dataset: attrs,
        clientWidth: env.width ?? 390,
      },
      createElement: () => ({ getContext: () => (env.webgl === false ? null : { getExtension: () => null }) }),
    },
    navigator: { connection: env.connection, deviceMemory: env.deviceMemory },
    matchMedia: (q: string) => ({ matches: env.reduce === true && q.includes('reduce') }),
  };
  ctx.window = ctx;
  vm.runInNewContext(EARLY_SCRIPT, ctx);
  return attrs;
}

describe('the head script', () => {
  it('sets live mode, the tier and the boot flag on a coping phone', () => {
    expect(run({ connection: { effectiveType: '4g' }, deviceMemory: 4 })).toMatchObject({ mode: 'live', tier: 'standard', boot: '1' });
  });
  it('sets stills for Save-Data', () => {
    expect(run({ connection: { saveData: true } }).mode).toBe('stills');
  });
  it('sets stills for a 3g phone with 2 GB', () => {
    expect(run({ connection: { effectiveType: '3g' }, deviceMemory: 2 }).mode).toBe('stills');
  });
  it('sets stills for Reduce Motion and for no WebGL', () => {
    expect(run({ reduce: true }).mode).toBe('stills');
    expect(run({ webgl: false }).mode).toBe('stills');
  });
  it('does not light the header lantern on load in stills mode', () => {
    expect(run({ reduce: true }).boot).toBeUndefined();
  });
  it('survives a browser with none of the optional APIs', () => {
    expect(run({}).mode).toBe('live');
  });
});

describe('the loader never locks her out', () => {
  it('opens the page from the head script after the give-up time, even if React never starts', () => {
    const attrs: Record<string, string> = {};
    const timers: { fn: () => void; ms: number }[] = [];
    const ctx = {
      window: {} as Record<string, unknown>,
      document: { documentElement: { dataset: attrs, clientWidth: 1440 }, createElement: () => ({ getContext: () => ({ getExtension: () => null }) }) },
      navigator: { connection: { effectiveType: '4g' }, deviceMemory: 8 },
      matchMedia: () => ({ matches: false }),
      setTimeout: (fn: () => void, ms: number) => timers.push({ fn, ms }),
    };
    ctx.window = ctx;
    vm.runInNewContext(EARLY_SCRIPT, ctx);
    expect('loading' in attrs).toBe(true);
    expect(timers).toHaveLength(1);
    expect(timers[0].ms).toBe(30000);
    timers[0].fn();
    expect('loading' in attrs).toBe(false);
    expect('intro' in attrs).toBe(false);
  });
  it('leaves the loader to the stage when the stage has drawn in time', () => {
    const attrs: Record<string, string> = {};
    const timers: (() => void)[] = [];
    const ctx = {
      window: {} as Record<string, unknown>,
      document: { documentElement: { dataset: attrs, clientWidth: 1440 }, createElement: () => ({ getContext: () => ({ getExtension: () => null }) }) },
      navigator: { connection: { effectiveType: '4g' }, deviceMemory: 8 },
      matchMedia: () => ({ matches: false }),
      setTimeout: (fn: () => void) => timers.push(fn),
    };
    ctx.window = ctx;
    vm.runInNewContext(EARLY_SCRIPT, ctx);
    attrs.stage = 'ready';
    attrs.loading = 'x';
    timers[0]();
    expect(attrs.loading).toBe('x');
  });
});
