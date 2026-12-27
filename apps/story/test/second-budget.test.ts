// The byte budget (docs/adr/landing-and-waitlist.md section 11, "The player" and "Beats 4 and 6 (#1072)"):
// the splat is not in the first beat, and the page stays within its limits. The measured numbers come from the
// budget-phone script; these tests hold what the source can: that nothing of beat 6 is fetched or imported by
// anything the first beat loads, and the sizes of what was added.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const root = new URL('../', import.meta.url);
const file = (p: string) => new URL(p, root);
const size = (p: string) => statSync(file(p)).size;

/** Every source file of the app, except the tests. */
function sources(dir = ''): string[] {
  return readdirSync(file(dir || '.'), { withFileTypes: true }).flatMap((e) => {
    const rel = path.posix.join(dir, e.name);
    if (e.isDirectory()) return ['node_modules', '.next', 'out', 'public', 'test'].includes(e.name) ? [] : sources(rel);
    return /\.(tsx?|mjs)$/.test(e.name) && !rel.endsWith('.d.ts') ? [rel] : [];
  });
}

/** What the stage chunk holds: StageHost loads Stage with a dynamic import after the first beat has painted. */
const inStage = (rel: string) => rel === 'components/Stage.tsx' || rel.startsWith('components/stage/');

describe('the first beat', () => {
  const firstBeat = sources().filter((rel) => !inStage(rel) && !/^(make-|loader-files|map-|face-trim|lantern-numbers|ribs-map|budget)/.test(rel) && !rel.startsWith('lib/'));
  it('has files to check, and StageHost is the only way into the stage chunk', () => {
    expect(firstBeat).toContain('components/StageHost.tsx');
    expect(readFileSync(file('components/StageHost.tsx'), 'utf8')).toMatch(/lazy\(\(\) => import\('\.\/Stage'\)\)/);
  });
  it('never imports Spark, and never names the splat or the metro still', () => {
    for (const rel of firstBeat) {
      const src = readFileSync(file(rel), 'utf8');
      expect(src, rel).not.toMatch(/@sparkjsdev\/spark|metro\.spz|metro-path|scene\/metro|scene\/crossing/);
    }
  });
  it('is imported by no file outside the stage: only the stage chunk imports the stage', () => {
    for (const rel of firstBeat.filter((r) => r !== 'components/StageHost.tsx')) {
      expect(readFileSync(file(rel), 'utf8'), rel).not.toMatch(/from '(\.\.?\/)+(components\/)?(stage\/|Stage')/);
    }
  });
  it('imports Spark only by a dynamic import, so the stage chunk loads without it until the splat is wanted', () => {
    const stage = sources().filter(inStage);
    for (const rel of stage) {
      const src = readFileSync(file(rel), 'utf8');
      expect(src, rel).not.toMatch(/^import (?!type )[^\n]*from '@sparkjsdev\/spark'/m);
    }
    expect(stage.some((rel) => /import\('@sparkjsdev\/spark'\)/.test(readFileSync(file(rel), 'utf8')))).toBe(true);
  });
});

describe('what the cluster adds', () => {
  it('is the splat, its path, and two stills at two widths each', () => {
    for (const f of ['metro.spz', 'metro-path.json', 'crossing.webp', 'crossing-s.webp', 'metro.webp', 'metro-s.webp']) expect(size(`public/scene/${f}`), f).toBeGreaterThan(0);
  });
  it('keeps the splat at the size the design names: about 1.9 MB of SPZ', () => {
    expect(size('public/scene/metro.spz')).toBeGreaterThan(1.5e6);
    expect(size('public/scene/metro.spz')).toBeLessThan(2.0e6);
    expect(size('public/scene/metro-path.json')).toBeLessThan(30e3);
  });
  it('keeps a still small enough that a phone only takes the small one', () => {
    for (const n of ['crossing', 'metro']) {
      expect(size(`public/scene/${n}-s.webp`)).toBeLessThan(size(`public/scene/${n}.webp`));
      expect(size(`public/scene/${n}.webp`)).toBeLessThan(200e3);
    }
  });
  // What a width fetches of the scene folder, counting the four filmed clips (#1385) of that width (the wide set or the phone set), the posters that go with them and, on a phone, only the small stills.
  const sceneFor = (width: 'wide' | 'phone') => {
    const root = file('public/scene').pathname;
    const names = new Set(readdirSync(root, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(root, path.join(e.parentPath, e.name))));
    let total = 0;
    for (const rel of names) {
      const clips = rel.startsWith('clips' + path.sep) && !rel.startsWith(path.join('clips', 'ui') + path.sep) && !rel.endsWith('.json');
      const f = path.basename(rel);
      if (clips) {
        const phoneFile = /-s\.(mp4|webp)$/.test(f);
        const lastFrame = /-still(-s)?\.webp$/.test(f);
        // The stills fallback's own pictures are not fetched by the live page at either width.
        if (lastFrame || phoneFile !== (width === 'phone')) continue;
      } else if (width === 'phone' && /\.webp$/.test(f) && !/-s\.webp$/.test(f) && names.has(rel.replace(/\.webp$/, '-s.webp'))) continue;
      total += statSync(path.join(root, rel)).size;
    }
    return total;
  };
  it('keeps what a phone fetches inside the 14 MB page limit, the four filmed clips counted at the phone set', () => {
    // The page's own files outside the scene folder (fonts, stills, the lantern art) add about 1.2 MB; the budget script measures the whole page.
    expect(sceneFor('phone') + 1.2e6).toBeLessThan(14e6);
  });
});

describe('the budget script (budget-phone.mjs)', () => {
  const script = readFileSync(file('budget-phone.mjs'), 'utf8');
  it('serves a clip as video, and answers a range request with 206, as a host does and Chrome asks', () => {
    expect(script).toContain("'.mp4': 'video/mp4'");
    expect(script).toMatch(/res\.writeHead\(206, headers\)/);
    expect(script).toMatch(/'accept-ranges': 'bytes'/);
    expect(script).toMatch(/content-range/);
  });
  it('picks its GPU flags by platform and not only the Mac\'s Metal, which does not exist elsewhere', () => {
    expect(script).toMatch(/darwin: \['--use-angle=metal'/);
    expect(script).toMatch(/win32: \['--use-angle=d3d11'/);
    expect(script).toMatch(/linux: \['--use-angle=swiftshader'/);
    expect(script).toContain('GPU_FLAGS[process.platform]');
  });
  it('waits for every download before it reads the total, and fails if one is still coming or no clip came at all, so it cannot pass early', () => {
    expect(script).toMatch(/Network\.requestWillBeSent/);
    expect(script).toContain('/^https?:/.test(e.request.url)');
    expect(script).toMatch(/Network\.loadingFailed/);
    expect(script).toMatch(/await drained\(/);
    expect(script).toMatch(/withinBudget: bytesTotal < PAGE_BYTES && stillComing\.length === 0/);
    expect(script).toMatch(/clips\.length === 0\)\) process\.exitCode = 1/);
  });
});
