// The four filmed clips of beats C1 to C4 (#1385): the timeline, the handovers, the hold under the skyline, the files and
// the screens (docs/adr/landing-and-waitlist.md section 11, "The player (#1385)").
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COVERED,
  FILMS, FILM_CROP, FILM_FPS, IN, LOAD_AHEAD, OUT, SKYLINE_CLIP, SKYLINE_HOLD, SKYLINE_TURN, skylineClock, clipTime, filmFrame, filmFrameTime, filmShows, filmWanted, filmsEnd, filmsGone, frameCrop, frameToScreen, landedFrame, newFilmRun, playSpan, project, screensAt, type FilmData,
} from '../lib/film';
import { COVER } from '../lib/map-ending';
import { SKYLINE, skylineShown, skylineTurn } from '../lib/pixel-skyline';
import { globalTime } from '../lib/scene';

const all = FILMS.map(() => true);
const none = FILMS.map(() => false);
const start = (i: number) => globalTime(FILMS[i].id, 0);
const pub = (p: string) => new URL(`../public${p}`, import.meta.url).pathname;
const haveFfprobe = spawnSync('ffprobe', ['-version']).status === 0;
const probe = (file: string, extra: string[]) => execFileSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', ...extra, '-of', 'csv=p=0', file]).toString().trim();
const dataOf = (i: number): FilmData => JSON.parse(readFileSync(pub(FILMS[i].data), 'utf8'));
const close = (a: number, b: number, d = 1e-9) => Math.abs(a - b) < d;

describe('the clips', () => {
  it('are the four clip beats in the order they play, clip 3 last, each with two videos, two posters and its screens under public/scene/clips', () => {
    expect(FILMS.map((c) => c.id)).toEqual(['c1', 'c2', 'c4', 'c3']);
    expect(FILMS[SKYLINE_CLIP].id).toBe('c3');
    expect(SKYLINE_CLIP).toBe(FILMS.length - 1);
    for (const c of FILMS) {
      expect(c.video).toBe(`/scene/clips/${c.id}.mp4`);
      expect(c.videoSmall).toBe(`/scene/clips/${c.id}-s.mp4`);
      expect(c.poster).toBe(`/scene/clips/${c.id}.webp`);
      expect(c.posterSmall).toBe(`/scene/clips/${c.id}-s.webp`);
      expect(c.data).toBe(`/scene/clips/${c.id}.json`);
      for (const f of [c.video, c.videoSmall, c.poster, c.posterSmall, c.data, `/scene/clips/${c.id}-still.webp`, `/scene/clips/${c.id}-still-s.webp`]) expect(existsSync(pub(f)), f).toBe(true);
    }
  });
  it.skipIf(!haveFfprobe)('run at 24 frames a second, 1280 by 720 and 336 by 540, with the frame count the timeline uses', () => {
    for (const c of FILMS) {
      expect(probe(pub(c.video), ['-show_entries', 'stream=width,height,r_frame_rate'])).toBe('1280,720,24/1');
      expect(probe(pub(c.videoSmall), ['-show_entries', 'stream=width,height,r_frame_rate'])).toBe('336,540,24/1');
      for (const v of [c.video, c.videoSmall]) expect(Number(probe(pub(v), ['-count_packets', '-show_entries', 'stream=nb_read_packets']))).toBe(c.frames);
    }
  });
  it.skipIf(!haveFfprobe)('have a keyframe at least every 6 frames, so a seek decodes at most five frames before the one asked for', () => {
    for (const c of FILMS) {
      const keys = probe(pub(c.videoSmall), ['-show_entries', 'packet=flags', '-show_packets']).split('\n').map((l) => l.includes('K'));
      let gap = 0;
      for (const k of keys) {
        gap = k ? 0 : gap + 1;
        expect(gap).toBeLessThan(6);
      }
    }
  });
  it('hold one screens entry per frame, and every image they name is on disk', () => {
    FILMS.forEach((c, i) => {
      const d = dataOf(i);
      expect(d.fps).toBe(FILM_FPS);
      expect(d.frames.length).toBe(c.frames);
      for (const img of d.images) expect(existsSync(pub(img)), img).toBe(true);
      for (const f of d.frames)
        for (const s of f) {
          expect(s.length).toBe(11);
          expect(s[0]).toBeGreaterThanOrEqual(-1);
          expect(s[0]).toBeLessThan(d.images.length);
          expect(s[1]).toBeLessThan(s[2]);
        }
    });
  });
  it('draw a screen on every clip, and none on clip 3 after its handover to the scooter', () => {
    FILMS.forEach((_, i) => expect(dataOf(i).frames.some((f) => f.length > 0)).toBe(true));
    const c3 = dataOf(SKYLINE_CLIP);
    // c3-4, the ride off and the city, has no phone: its last 180 frames.
    expect(c3.frames.slice(-180).every((f) => f.length === 0)).toBe(true);
    // The guardians' two phones side by side in c3-2.
    expect(c3.frames.some((f) => f.length === 2)).toBe(true);
  });
});

describe('the timeline', () => {
  it('plays each clip across its own beat, from the end of its come-up', () => {
    FILMS.forEach((c, i) => {
      const [a, b] = playSpan(i);
      expect(a).toBeCloseTo(start(i) + IN);
      expect(clipTime(i, a - 0.2)).toBe(0);
      expect(clipTime(i, b + 0.2)).toBeCloseTo((c.frames - 1) / FILM_FPS);
      // A steady rate: halfway through the span is halfway through the clip.
      expect(clipTime(i, (a + b) / 2)).toBeCloseTo((c.frames - 1) / FILM_FPS / 2);
    });
  });
  it('holds clip 3, the last, on its last frame, the skyline, for its last 2 screens', () => {
    expect(filmsEnd()).toBe(globalTime('map', 0));
    expect(playSpan(SKYLINE_CLIP)[1]).toBeCloseTo(filmsEnd() - SKYLINE_HOLD);
  });
  it('turns the skyline over 1.2 screens of the hold, from the last frame, and keeps it all art to the end', () => {
    const b = playSpan(SKYLINE_CLIP)[1];
    // Hidden while the clip plays; it turns only from the last frame, which the art is made from, so nothing jumps.
    expect(skylineShown(skylineClock(b - 0.01))).toBe(false);
    expect(clipTime(SKYLINE_CLIP, b)).toBeCloseTo((FILMS[SKYLINE_CLIP].frames - 1) / FILM_FPS);
    expect(skylineShown(skylineClock(b))).toBe(true);
    // All photograph at the start of the turn, all art after SKYLINE_TURN screens, at least as slow as the pixel table's.
    expect(skylineTurn(skylineClock(b), 3)).toBeCloseTo(3.75);
    expect(skylineTurn(skylineClock(b + SKYLINE_TURN / 2), 3)).toBeCloseTo(3.75 / 2);
    expect(skylineTurn(skylineClock(b + SKYLINE_TURN), 3)).toBeCloseTo(0);
    expect(SKYLINE_TURN).toBeGreaterThanOrEqual(1.2);
    // The art cycles held for the rest of the beat, and until the map ending has covered it.
    expect(skylineTurn(skylineClock(filmsEnd() - 0.01), 3)).toBeCloseTo(0);
    expect(b + SKYLINE_TURN).toBeLessThan(filmsEnd());
    // The clip's own end is the art's frame: SKYLINE.to is frame 680 at 24 fps, the clip's length.
    expect(FILMS[SKYLINE_CLIP].frames / FILM_FPS).toBeCloseTo(SKYLINE.to);
  });
  it('draws nothing before C1 or once the last clip has gone dark', () => {
    expect(filmShows(start(0) - 0.01, all).every((s) => s.opacity === 0)).toBe(true);
    expect(filmShows(filmsGone(), all).every((s) => s.opacity === 0)).toBe(true);
  });
  it('brings each clip up out of the dark over the one before, held whole', () => {
    for (let i = 1; i < FILMS.length; i++) {
      const mid = filmShows(start(i) + IN / 2, all);
      expect(mid[i].opacity).toBeGreaterThan(0);
      expect(mid[i].opacity).toBeLessThan(1);
      expect(mid[i].light).toBe(mid[i].opacity);
      expect(mid[i - 1]).toMatchObject({ opacity: 1, light: 1 });
      expect(mid[i].time).toBe(0);
      expect(mid[i - 1].time).toBeCloseTo((FILMS[i - 1].frames - 1) / FILM_FPS);
      // Nothing older shows through.
      for (let k = 0; k < i - 1; k++) expect(mid[k].opacity).toBe(0);
      const after = filmShows(start(i) + IN + 0.01, all);
      expect(after[i]).toMatchObject({ opacity: 1, light: 1 });
      expect(after[i - 1].opacity).toBe(0);
    }
  });
  it('keeps the last clip up until the map ending has covered it, then takes it to dark over half a screen', () => {
    const end = filmsGone();
    expect(end - OUT - filmsEnd()).toBeCloseTo(COVERED);
    expect(COVERED).toBeGreaterThan(COVER[1]);
    const last = FILMS.length - 1;
    expect(filmShows(end - OUT - 0.01, all)[last].light).toBe(1);
    expect(filmShows(end - OUT / 2, all)[last].light).toBeCloseTo(0.5);
    expect(filmShows(end - 1e-6, all)[last]).toMatchObject({ opacity: 1 });
    expect(filmShows(end - 1e-6, all)[last].light).toBeLessThan(1e-3);
  });
  it('keeps the clip before held when a clip has no picture yet, never a hole', () => {
    const t = start(2) + IN + 0.5;
    const late = [true, true, false, true];
    const s = filmShows(t, late);
    expect(s[1]).toMatchObject({ opacity: 1, light: 1 });
    expect(s[2].opacity).toBe(0);
    expect(filmShows(t, none).every((x) => x.opacity === 0)).toBe(true);
  });
  it('asks for a clip 2.5 screens ahead, holds at most two at once, and keeps one whose next has not arrived', () => {
    expect(filmWanted(0, start(0) - LOAD_AHEAD - 0.01)).toBe(false);
    expect(filmWanted(0, start(0) - LOAD_AHEAD + 0.01)).toBe(true);
    for (let t = start(0) - LOAD_AHEAD; t < globalTime('map', 1); t += 0.05) expect(FILMS.filter((_, i) => filmWanted(i, t, all)).length, `t ${t}`).toBeLessThanOrEqual(2);
    const late = start(1) + IN + 1;
    expect(filmWanted(0, late, all)).toBe(false);
    expect(filmWanted(0, late, [true, false, false, false])).toBe(true);
  });
  it('starts with nothing ready', () => {
    expect(newFilmRun().ready).toEqual(none);
  });
});

describe('frames and seeks', () => {
  it('quantises a time to a frame inside the clip, and seeks to the middle of it', () => {
    expect(filmFrame(0, -1)).toBe(0);
    expect(filmFrame(0, 100)).toBe(FILMS[0].frames - 1);
    expect(filmFrame(0, 10 / FILM_FPS)).toBe(10);
    expect(filmFrameTime(10)).toBeCloseTo(10.5 / FILM_FPS);
    // The frame a landed seek shows is the one asked for.
    for (const f of [0, 1, 239, 719]) expect(landedFrame(0, filmFrameTime(f))).toBe(f);
  });
});

describe('the screens', () => {
  const quad = [0.4, 0.3, 0.6, 0.32, 0.58, 0.8, 0.38, 0.75];
  it('map the corners to the screenshot square, and the middle of the glass inside it', () => {
    const m = frameToScreen(quad);
    const want = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let k = 0; k < 4; k++) {
      const [u, v] = project(m, quad[k * 2], quad[k * 2 + 1]);
      expect(close(u, want[k][0], 1e-9) && close(v, want[k][1], 1e-9), `corner ${k}: ${u}, ${v}`).toBe(true);
    }
    const [u, v] = project(m, 0.49, 0.55);
    expect(u).toBeGreaterThan(0);
    expect(u).toBeLessThan(1);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(1);
  });
  it('handle a glass seen flat on, where the map is affine', () => {
    const m = frameToScreen([0.1, 0.1, 0.3, 0.1, 0.3, 0.5, 0.1, 0.5]);
    expect(project(m, 0.2, 0.3)).toEqual([expect.closeTo(0.5), expect.closeTo(0.5)]);
  });
  it('read a frame of the file as its image, rows and corners', () => {
    const d: FilmData = { fps: 24, images: ['/a.webp'], ui: { width: 1179, height: 2556, radius: 0.14 }, frames: [[], [[0, 0, 2556, ...quad]], [[-1, 48, 2412, ...quad]]] };
    expect(screensAt(d, 0)).toEqual([]);
    expect(screensAt(d, 1)).toEqual([{ image: 0, rows: [0, 2556], corners: quad }]);
    expect(screensAt(d, 2)[0].image).toBe(-1);
    expect(screensAt(d, 99)[0].image).toBe(-1);
  });
  it('place the phone set on the full frame through the same crop the home cluster uses', () => {
    expect(frameCrop(false)).toEqual([0, 1]);
    expect(frameCrop(true)).toEqual([FILM_CROP.x / 1280, FILM_CROP.width / 1280]);
  });
});
