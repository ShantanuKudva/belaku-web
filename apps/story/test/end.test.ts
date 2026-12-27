// What the first six beats know about the page after them (docs/adr/landing-and-waitlist.md section 11). The ending itself
// is in test/map-ending.test.ts.
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BEATS, lanternLit } from '../lib/beats';
import { heldLight, lanternVisibility, momentNow, tableHidden } from '../lib/end';
import { filmsEnd } from '../lib/film';
import { WORDS } from '../lib/words';
import { globalTime } from '../lib/scene';

const story = new URL('..', import.meta.url).pathname;

describe('the beats', () => {
  it('go from clip 3 to the map, the phone and the cream page: beats 12 to 15 are gone', () => {
    expect(BEATS.map((b) => b.id).slice(-8)).toEqual(['c3', 'map', 'p1', 'p2', 'p3', 'p4', 'p5', 'end']);
    for (const id of ['12', '13', '14', '15']) {
      expect(BEATS.some((b) => b.id === id), id).toBe(false);
      expect(WORDS[id], id).toBeUndefined();
    }
    expect(filmsEnd()).toBe(globalTime('map', 0));
  });
  it('keep the header lantern lit from the map on', () => {
    for (const id of ['map', 'p1', 'p5', 'end']) expect(lanternLit(id), id).toBe(true);
  });
  it('leave nothing of the home cluster in the page: no home folder, no journey clips, no home modules', () => {
    expect(existsSync(`${story}public/scene/home`)).toBe(false);
    for (const f of ['lib/home.ts', 'lib/journey.ts', 'lib/header-ink.ts', 'components/stage/Home.tsx', 'components/stage/Clips.tsx', 'components/stage/Hand.tsx', 'components/stage/Paper.tsx', 'make-journey.mjs']) expect(existsSync(`${story}${f}`), f).toBe(false);
    const walk = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));
    for (const f of [...walk(`${story}components`), ...walk(`${story}lib`), ...walk(`${story}app`)]) expect(readFileSync(f, 'utf8'), f).not.toMatch(/scene\/home\/|journey-c\d/);
  });
});

describe('the lantern', () => {
  it('leaves before the clips and stays out to the end: the map ending has its own marker', () => {
    expect(lanternVisibility(globalTime('6', 0.2))).toBe(1);
    for (let t = globalTime('c1', 0); t <= globalTime('end', 1); t += 0.25) expect(lanternVisibility(t), `t ${t}`).toBe(0);
  });
  it('plays the thank-you when the waitlist calls it, and nothing else', () => {
    expect(momentNow(null)).toBeNull();
    expect(momentNow(1.2)).toEqual({ moment: 'shy', seconds: 1.2 });
  });
});

describe('what the earlier beats keep', () => {
  it('holds the metro to the end of beat 6, then goes dark under the clips', () => {
    expect(heldLight(globalTime('6', 0.99))).toBe(1);
    expect(heldLight(globalTime('c1', 1))).toBe(0);
  });
  it('hides the table from the clips on', () => {
    expect(tableHidden(globalTime('6', 0.5))).toBe(false);
    expect(tableHidden(globalTime('c1', 0))).toBe(true);
  });
});
