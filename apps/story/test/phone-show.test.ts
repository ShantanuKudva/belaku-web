// The phone after the map (#1391; docs/adr/landing-and-waitlist.md section 11, "The phone (#1391)").
import { existsSync, readFileSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { decodeMap, type MapFile } from '../lib/map';
import { mapFrom, TRIP } from '../lib/map-ending';
import { CHANGE_S, GROW, HOME_PLACE, HOME_SCREEN, ISLAND, LONG, OPEN, PHONE_BEATS, PHONE_SCREENS, SHORT, SHOW_AT, captionAt, come, faceAt, isPage, lanternAt, open, phoneShows, pinAt, poseAt, spring, standsAt, wanted } from '../lib/phone-show';
import { globalTime } from '../lib/scene';
import { GRID, makeTrip } from '../lib/trip-home';
import { WORDS } from '../lib/words';

const story = new URL('..', import.meta.url).pathname;
const still = (i: number) => ({ from: i, to: i, s: 99 });
const SIZES = [[1440, 860], [390, 844]] as const;

describe('the order', () => {
  it('follows the map and ends on the cream page', () => {
    expect(BEATS.map((b) => b.id).slice(-7)).toEqual(['map', ...PHONE_BEATS, 'end']);
    expect(PHONE_SCREENS).toHaveLength(PHONE_BEATS.length);
  });
  it('waits for the trip, grows, shows each screen after the last, then opens', () => {
    const order = [mapFrom() + TRIP[1], ...GROW, ...SHOW_AT.slice(1), ...OPEN];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(SHOW_AT[0]).toBe(GROW[1]);
    expect(isPage(globalTime('end', 0))).toBe(true);
    expect(isPage(globalTime('end', 0) - 0.05)).toBe(false);
  });
  it('gives the trip outside the app the time it needs before the next screen', () => {
    expect(SHOW_AT[HOME_SCREEN] + LONG[1]).toBeLessThan(SHOW_AT[HOME_SCREEN + 1] - 0.3);
    expect(SHORT[1]).toBeLessThan(LONG[0]);
  });
  it('asks for one screen at a time, the same scrolling down and back', () => {
    SHOW_AT.forEach((a, i) => {
      expect(wanted(a)).toBe(i);
      if (i > 0) expect(wanted(a - 0.01)).toBe(i - 1);
    });
    expect(wanted(0)).toBe(0);
  });
  it('uses only approved frames', () => {
    const lock = readFileSync(`${story}../../docs/page.md`, 'utf8');
    for (const s of PHONE_SCREENS) expect(lock, s.locked).toMatch(new RegExp(`^\\| ${s.locked} \\|[^|]*\\| approved \\|`, 'm'));
  });
});

describe('a change', () => {
  it('springs once and never past its end', () => {
    let last = 0;
    for (let s = 0; s <= 1; s += 0.01) {
      expect(spring(s)).toBeGreaterThanOrEqual(last);
      expect(spring(s)).toBeLessThanOrEqual(1);
      last = spring(s);
    }
    expect(spring(0)).toBe(0);
    expect(spring(CHANGE_S)).toBe(1);
    expect(spring(CHANGE_S - 1e-6)).toBeGreaterThan(0.99);
  });
  it('is a push between two of the app\'s screens, and shows the same pictures backwards', () => {
    const t = SHOW_AT[1];
    const there = faceAt({ from: 0, to: 1, s: 0.1 }, t);
    const back = faceAt({ from: 1, to: 0, s: 0.1 }, t);
    expect(there).toMatchObject({ low: 0, high: 1, zoom: false });
    expect(back).toMatchObject({ low: 0, high: 1, zoom: false });
    expect(there.k + back.k).toBeCloseTo(1);
  });
  it('closes the app to the Home Screen and opens it from there', () => {
    const t = SHOW_AT[HOME_SCREEN];
    for (const app of [HOME_SCREEN - 1, HOME_SCREEN + 1]) {
      const closing = faceAt({ from: app, to: HOME_SCREEN, s: 0.1 }, t);
      const opening = faceAt({ from: HOME_SCREEN, to: app, s: 0.1 }, t);
      expect(closing).toMatchObject({ low: HOME_SCREEN, high: app, zoom: true });
      expect(opening).toMatchObject({ low: HOME_SCREEN, high: app, zoom: true });
      expect(closing.k).toBeGreaterThan(faceAt({ from: app, to: HOME_SCREEN, s: 0.3 }, t).k);
      expect(opening.k).toBeLessThan(faceAt({ from: HOME_SCREEN, to: app, s: 0.3 }, t).k);
    }
  });
  it('shows one caption at rest, and no more than one more than half there during a change', () => {
    const t = SHOW_AT[1] + 0.2;
    expect(PHONE_BEATS.map((_, i) => captionAt(i, still(1), t).opacity)).toEqual([0, 1, 0, 0, 0]);
    for (let s = 0; s < CHANGE_S; s += 0.02) for (const c of [{ from: 0, to: 1, s }, { from: 3, to: 1, s }]) expect(PHONE_BEATS.filter((_, i) => captionAt(i, c, t).opacity > 0.5).length).toBeLessThanOrEqual(1);
  });
  it('has the words of every screen gone before the page opens far', () => {
    const t = OPEN[0] + 0.3;
    for (const i of PHONE_BEATS.keys()) expect(captionAt(i, still(4), t).opacity).toBe(0);
  });
});

describe('the trip outside the app', () => {
  const at = (q: number) => faceAt(still(HOME_SCREEN), SHOW_AT[HOME_SCREEN] + q).island;
  it('is not there, then short, then open, by scroll, and the same back', () => {
    expect(at(0).width).toBe(0);
    expect([at(0.6).width, at(0.6).height, at(0.6).open]).toEqual([...ISLAND.short, 0]);
    expect([at(1.3).width, at(1.3).height, at(1.3).open]).toEqual([...ISLAND.long, 1]);
  });
  it('grows without a jump', () => {
    for (let q = 0; q < 1.4; q += 0.005) if (at(q).width > 0) expect(at(q + 0.005).width - at(q).width).toBeLessThan(6);
  });
  it('shows over the Home Screen only, and folds away as the app opens over it', () => {
    for (const i of [0, 1, 3, 4]) expect(faceAt(still(i), SHOW_AT[i]).island.width, `screen ${i}`).toBe(0);
    const t = SHOW_AT[HOME_SCREEN + 1];
    expect(faceAt({ from: HOME_SCREEN, to: HOME_SCREEN + 1, s: 0 }, t).island.width).toBe(ISLAND.long[0]);
    expect(faceAt({ from: HOME_SCREEN, to: HOME_SCREEN + 1, s: 0.25 }, t).island.width).toBe(0);
  });
  it('nests its corners: a button\'s corner is the island\'s less the padding between them', () => {
    expect(ISLAND.radius - ISLAND.padding).toBe(ISLAND.button.radius);
    expect(ISLAND.button.radius * 2).toBe(ISLAND.button.height);
    expect(ISLAND.long[0]).toBeLessThan(390);
  });
});

describe('where it stands', () => {
  it('grows out of the Home pin of the trip', () => {
    const map = decodeMap(JSON.parse(readFileSync(`${story}public/scene/map.json`, 'utf8')) as MapFile);
    const home = makeTrip(map).points.at(-1)!;
    expect(home.x / GRID.width).toBeCloseTo(HOME_PLACE[0], 3);
    expect(home.y / GRID.height).toBeCloseTo(HOME_PLACE[1], 3);
    for (const [w, h] of SIZES) {
      const p = poseAt(GROW[0], w, h);
      expect([p.x, p.y]).toEqual(pinAt(w, h));
      expect(p.high).toBeLessThan(50);
      expect(Math.abs(p.x)).toBeLessThan(w / 2);
    }
  });
  it('stands still from when it has grown until it opens, whole in the window', () => {
    for (const [w, h] of SIZES) {
      const a = poseAt(GROW[1], w, h);
      expect(poseAt(OPEN[0], w, h)).toEqual(a);
      for (const [k, v] of Object.entries(standsAt(w, h))) expect(a[k as keyof typeof a], k).toBeCloseTo(v);
      expect(Math.abs(a.x) + (a.high * 0.48) / 2).toBeLessThan(w / 2);
      expect(Math.abs(a.y) + a.high / 2).toBeLessThan(h / 2);
    }
  });
  it('opens past every edge, square on', () => {
    for (const [w, h] of SIZES) {
      const p = poseAt(OPEN[1], w, h);
      expect(p).toMatchObject({ turn: 0, lean: 0 });
      expect(p.high * 0.45).toBeGreaterThan(w);
      expect(p.high * 0.95).toBeGreaterThan(h);
    }
  });
  it('shows only between the map and the page', () => {
    expect(phoneShows(GROW[0])).toBe(false);
    expect(phoneShows(GROW[0] + 0.01)).toBe(true);
    expect(phoneShows(OPEN[1])).toBe(false);
    expect([come(GROW[0]), come(GROW[1]), open(OPEN[0]), open(OPEN[1])]).toEqual([0, 1, 0, 1]);
  });
  it('sends the lantern to the wordmark, whole and upright', () => {
    expect(lanternAt(OPEN[0]).opacity).toBe(0);
    const end = lanternAt(OPEN[1]);
    expect(end).toMatchObject({ along: 1, opacity: 1, scale: 1 });
    expect(end.tilt).toBeCloseTo(0);
  });
});

describe('the words', () => {
  it('name no feature that only one phone has', () => {
    for (const id of [...PHONE_BEATS, 'end']) expect(Object.values(WORDS[id]).join(' '), id).not.toMatch(/island|live activit|lock screen widget|siri/i);
  });
  it('hold no placeholder', () => {
    for (const id of [...PHONE_BEATS, 'end']) expect(Object.values(WORDS[id]).join(' '), id).not.toMatch(/\[|\]/);
  });
});

describe('the files', () => {
  it('are all there, under a phone\'s share of the page budget', () => {
    const files = ['phone.glb', 'trip-short.webp', 'trip-open.webp', ...PHONE_SCREENS.map((s) => `${s.file}.webp`)];
    let total = 0;
    for (const f of files) {
      const p = `${story}public/scene/phone/${f}`;
      expect(existsSync(p), f).toBe(true);
      total += statSync(p).size;
    }
    expect(total).toBeLessThan(1_100_000);
  });
});

describe('where the phone stands', () => {
  it('is beside its words on any window on its side, a small phone included, and under them on a tall one', () => {
    for (const [w, h] of [[667, 375], [844, 390], [1440, 860]]) expect(standsAt(w, h).x, `${w}`).toBeLessThan(0);
    for (const [w, h] of [[320, 568], [390, 844], [820, 1180]]) expect(standsAt(w, h).x, `${w}`).toBe(0);
  });
});
