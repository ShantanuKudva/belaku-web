// The small parts the home cluster left behind: the thank-you hook, which the sign-up will play (#925), and what the clips add to the page's weight.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { MOMENT_SECONDS } from '../lib/moments';
import { resetThanks, thankYou, thanksSeconds } from '../lib/thanks';

const root = new URL('../', import.meta.url);
const text = (p: string) => readFileSync(new URL(p, root), 'utf8');

describe('the shy thank-you hook', () => {
  beforeEach(resetThanks);
  it('plays nothing until the waitlist form calls it', () => {
    expect(thanksSeconds(5000)).toBeNull();
  });
  it('runs from the call for as long as the moment lasts, then stops by itself', () => {
    thankYou(1000);
    expect(thanksSeconds(1000)).toBe(0);
    expect(thanksSeconds(2500)).toBeCloseTo(1.5, 9);
    expect(thanksSeconds(1000 + MOMENT_SECONDS.shy * 1000 + 1)).toBeNull();
    expect(thanksSeconds(2500)).toBeNull();
  });
  it('restarts when it is called again', () => {
    thankYou(0);
    thankYou(3000);
    expect(thanksSeconds(3500)).toBeCloseTo(0.5, 9);
  });
  it('is still playable by ?moment=shy for checking', () => {
    const lantern = text('components/stage/Lantern.tsx');
    expect(lantern).toMatch(/momentWanted/);
    expect(lantern).toMatch(/thanksSeconds/);
  });
});

describe('what the cluster adds', () => {
  it('names the clips nowhere the first beat loads, and imports Spark only dynamically (for the street\'s splat)', () => {
    const files = (dir: string): string[] =>
      readdirSync(new URL(dir, root), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? files(`${dir}${e.name}/`) : [`${dir}${e.name}`]));
    for (const rel of [...files('components/'), ...files('app/')].filter((f) => !f.startsWith('components/stage/') && f !== 'components/Stage.tsx'))
      expect(text(rel), rel).not.toMatch(/clips\/c\d(-s)?\.mp4|@sparkjsdev/);
    for (const rel of files('components/stage/')) expect(text(rel), rel).not.toMatch(/^import (?!type )[^\n]*from '@sparkjsdev\/spark'/m);
  });
  it('keeps the scene folder inside the budget the second cluster set, without the four filmed clips (#1385), which load ahead and are not part of it', () => {
    const total = readdirSync(new URL('public/scene', root), { recursive: true, withFileTypes: true })
      .filter((e) => e.isFile() && !/^clips/.test(path.relative(new URL('public/scene', root).pathname, e.parentPath)))
      .reduce((sum, e) => sum + statSync(path.join(e.parentPath, e.name)).size, 0);
    expect(total).toBeLessThan(8e6);
  });
});
