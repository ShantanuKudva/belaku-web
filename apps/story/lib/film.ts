// The four filmed clips of beats C1 to C4, as a timeline (docs/adr/landing-and-waitlist.md section 11, "Amended
// 2026-12-20: four filmed clips replace beats 7 to 11" and "The player (#1385)"). Pure, like lib/second.ts: every value
// is a function of the scroll alone, in screens from the top, so scrolling back plays the clips backwards. The video
// elements, the key and the screens are drawn by components/stage/Film.tsx.
import { BEATS } from './beats';
import { ease, fit } from './ease';
import { SKYLINE } from './pixel-skyline';
import { globalTime } from './scene';

const io = ease.io;

/** The film's rate. The corners are tracked per frame at this rate, so the page asks for the very frame they describe. */
export const FILM_FPS = 24;
/** Every clip is 1280 by 720. */
export const FILM_SIZE = [1280, 720] as const;
export const CLIP_ASPECT = 16 / 9;

/**
 * The phone set: each clip cut to the middle 448 of its 1280 columns (all the rows), which is what a portrait screen shows,
 * and scaled to 336 by 540. The frames, the rate and the keyframes are the same, so the scrub is unchanged; the set fits the
 * page's 14 MB limit for a phone (lib/quality.ts clipSet).
 */
export const FILM_CROP = { x: 416, width: 448 } as const;
export const FILM_PHONE_SIZE = [336, 540] as const;
export const PHONE_ASPECT = FILM_CROP.width / 720;

/** The share of the clip's width and height a cover-fit shows on a screen of this aspect: all of the width and the middle of the height on a wide screen, all of the height on a narrow one. `clipAspect` is the clip's own, the phone set's being narrower. */
export const coverRange = (aspect: number, clipAspect: number = CLIP_ASPECT): readonly [number, number] => (aspect > clipAspect ? [1, clipAspect / aspect] : [aspect / clipAspect, 1]);

export type FilmId = 'c1' | 'c2' | 'c3' | 'c4';

export type FilmClip = {
  id: FilmId;
  /** Frames in the cut, at FILM_FPS. Held equal to the clip's own file by test/film.test.ts. */
  frames: number;
  video: string;
  videoSmall: string;
  /** Frame 0 with its screen drawn in, shown until a frame of the video has landed. */
  poster: string;
  posterSmall: string;
  /** The screens: per frame, each screen's picture and corners (FilmData). */
  data: string;
};

const clip = (id: FilmId, frames: number): FilmClip => ({
  id,
  frames,
  video: `/scene/clips/${id}.mp4`,
  videoSmall: `/scene/clips/${id}-s.mp4`,
  poster: `/scene/clips/${id}.webp`,
  posterSmall: `/scene/clips/${id}-s.webp`,
  data: `/scene/clips/${id}.json`,
});

/**
 * In the order they play, which is the beats' order (lib/beats.ts): clip 1 v1, clip 2 v3.6, clip 4 v1, then clip 3 v2, whose
 * happy ending and skyline close the clips (founder, 2026-12-26). Made by make-clips.mjs.
 */
export const FILMS: readonly FilmClip[] = [clip('c1', 720), clip('c2', 751), clip('c4', 720), clip('c3', 680)];

/** The clip with the skyline over its end (lib/pixel-skyline.ts): clip 3, the last. */
export const SKYLINE_CLIP = 3;

// ---------- the timeline, in screens from the top ----------

/** A clip comes up out of the dark over its beat's first IN of a screen, on its first frame, over the one before held on its last. */
export const IN = 0.4;
/**
 * Clip 3, the last, plays to its last frame, the one the skyline's art is made from, and holds it for SKYLINE_HOLD of its
 * beat. The photograph turns into the art over the first SKYLINE_TURN of the hold, by scroll, as slowly as the pixel
 * table's turn (about 1.4 screens): run over the clip's own last two seconds it took 0.3 of a screen and was not smooth
 * (founder, 2026-12-26). Then the art cycles to the end of the beat.
 */
export const SKYLINE_TURN = 1.2;
export const SKYLINE_HOLD = 2.0;
/**
 * The last clip stays up past its beat until the map ending has covered it (lib/map-ending.ts COVER), then goes down to dark
 * over OUT. That is seen only if the ending did not load.
 */
export const COVERED = 0.3;
export const OUT = 0.5;
/** How far ahead a clip is fetched, in screens, and how long after the next has covered it it is kept. */
export const LOAD_AHEAD = 2.5;
export const LET_GO = 0.3;

const startOf = (i: number) => globalTime(FILMS[i].id, 0);
const lengthOf = (i: number) => BEATS.find((b) => b.id === FILMS[i].id)!.screens;
/** The start of the beat after the last clip. */
export const filmsEnd = (): number => {
  const last = FILMS[FILMS.length - 1].id;
  return globalTime(BEATS[BEATS.findIndex((b) => b.id === last) + 1].id, 0);
};
/** Nothing of the clips draws from here. */
export const filmsGone = (): number => filmsEnd() + COVERED + OUT;
/** Where clip `i` stops being the picture: once the next has come up over it, or for the last once it has gone dark. */
const coveredAt = (i: number) => (i + 1 < FILMS.length ? startOf(i + 1) + IN : filmsGone());

/** The span of scroll over which clip `i` plays, in screens; before it the clip shows frame 0, after it the last. */
export function playSpan(i: number): readonly [number, number] {
  const s = startOf(i);
  const hold = i === FILMS.length - 1 ? SKYLINE_HOLD : 0;
  return [s + IN, s + lengthOf(i) - hold];
}

/** Clip `i`'s own time at `t`, in seconds, from 0 to its last frame's time. A steady rate, so scroll speed is the footage's speed. */
export function clipTime(i: number, t: number): number {
  const [a, b] = playSpan(i);
  return fit(t, a, b) * ((FILMS[i].frames - 1) / FILM_FPS);
}

/**
 * The time handed to the skyline (components/stage/pixel-skyline.tsx), on its own clock (lib/pixel-skyline.ts SKYLINE):
 * before the turn while clip 3 plays, so the art is hidden, then SKYLINE.from to SKYLINE.to over SKYLINE_TURN of scroll
 * from the clip's last frame, then held all art.
 */
export function skylineClock(t: number): number {
  const at = playSpan(SKYLINE_CLIP)[1];
  if (t < at) return -1;
  return SKYLINE.from + fit(t, at, at + SKYLINE_TURN) * (SKYLINE.to - SKYLINE.from);
}

/** The frame a time asks for. A seek is quantised to a frame, so the video is asked again only when the picture would change. */
export const filmFrame = (i: number, seconds: number): number => Math.min(FILMS[i].frames - 1, Math.max(0, Math.round(seconds * FILM_FPS)));
/** The middle of the frame, so a rounding error in the container cannot show the one before. */
export const filmFrameTime = (frame: number): number => (frame + 0.5) / FILM_FPS;
/** The frame a landed seek shows, from the element's own time. */
export const landedFrame = (i: number, currentTime: number): number => filmFrame(i, currentTime - 0.5 / FILM_FPS);

/** Whether clip `i` is fetched and held at `t`. With `ready`, a clip is also kept while the next has been asked for and is not in, since it is what stays held under it. */
export function filmWanted(i: number, t: number, ready?: readonly boolean[]): boolean {
  if (t < startOf(i) - LOAD_AHEAD) return false;
  if (t <= coveredAt(i) + LET_GO) return true;
  const next = i + 1;
  return !!ready && next < FILMS.length && t <= coveredAt(next) + LET_GO && !ready[next];
}

/** How each clip draws at `t`: opacity over what is under it, brightness 0 to 1, and its own time in seconds. */
export type FilmShow = { opacity: number; light: number; time: number };

/**
 * The newest clip that has come in is drawn; while it is still coming up the one before stays whole under it, and nothing
 * older draws. A clip with no picture yet (`ready` false: no frame and no poster) does not come in, so a late file leaves
 * the one before held and never a hole. Nothing draws before C1 or once the last clip has gone dark.
 */
export function filmShows(t: number, ready: readonly boolean[]): readonly FilmShow[] {
  const end = filmsGone();
  const into = FILMS.map((_, i) => (!ready[i] || t < startOf(i) || t >= end ? 0 : io(fit(t, startOf(i), startOf(i) + IN))));
  const top = into.reduce((n, v, i) => (v > 0 ? i : n), -1);
  const under = top > 0 && into[top] < 1 ? into.findLastIndex((v, i) => i < top && v > 0) : -1;
  const last = FILMS.length - 1;
  const down = 1 - io(fit(t, end - OUT, end));
  return FILMS.map((_, i) => {
    const drawn = i === top || i === under;
    const opacity = drawn ? (i === under ? 1 : into[i]) : 0;
    const light = drawn ? (i === under ? 1 : into[i]) * (i === last ? down : 1) : 0;
    return { opacity, light, time: clipTime(i, t) };
  });
}

export type FilmRun = { ready: boolean[] };
export const newFilmRun = (): FilmRun => ({ ready: FILMS.map(() => false) });

// ---------- the screens ----------

/**
 * A clip's screens (make-clips.mjs). `frames[f]` lists the screens on frame f; each is
 * [image, rowTop, rowBottom, x0, y0, x1, y1, x2, y2, x3, y3]: the index into `images` (-1 for a screen that is still off,
 * drawn as dark glass), the screenshot's rows shown on the glass, and the corners TL, TR, BR, BL as fractions of the full
 * 1280 by 720 frame. A frame with no screens draws the video alone.
 */
export type FilmData = {
  fps: number;
  frames: number[][][];
  images: string[];
  /** The screenshot's size in pixels and its display corner radius as a share of its width. */
  ui: { width: number; height: number; radius: number };
};

export type Screen = { image: number; rows: readonly [number, number]; corners: readonly number[] };

export function screensAt(data: FilmData, frame: number): Screen[] {
  const f = data.frames[Math.min(data.frames.length - 1, Math.max(0, frame))] ?? [];
  return f.map((s) => ({ image: s[0], rows: [s[1], s[2]] as const, corners: s.slice(3, 11) }));
}

/**
 * The 3 by 3 matrix, row-major, that takes a point of the frame (x, y as fractions, y down) to the screenshot's unit square
 * (u right, v down, 0 to 1 over the glass), for corners TL, TR, BR, BL. The inverse of the square-to-quad map (Heckbert).
 */
export function frameToScreen(c: readonly number[]): number[] {
  const [x0, y0, x1, y1, x2, y2, x3, y3] = c;
  const dx1 = x1 - x2;
  const dx2 = x3 - x2;
  const dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2;
  const dy2 = y3 - y2;
  const dy3 = y0 - y1 + y2 - y3;
  let g = 0;
  let h = 0;
  if (Math.abs(dx3) > 1e-12 || Math.abs(dy3) > 1e-12) {
    const det = dx1 * dy2 - dx2 * dy1;
    g = (dx3 * dy2 - dx2 * dy3) / det;
    h = (dx1 * dy3 - dx3 * dy1) / det;
  }
  const a = x1 - x0 + g * x1;
  const b = x3 - x0 + h * x3;
  const d = y1 - y0 + g * y1;
  const e = y3 - y0 + h * y3;
  // Square to quad is [[a, b, x0], [d, e, y0], [g, h, 1]]; its inverse by the adjugate.
  const m = [a, b, x0, d, e, y0, g, h, 1];
  const inv = [
    m[4] * m[8] - m[5] * m[7],
    m[2] * m[7] - m[1] * m[8],
    m[1] * m[5] - m[2] * m[4],
    m[5] * m[6] - m[3] * m[8],
    m[0] * m[8] - m[2] * m[6],
    m[2] * m[3] - m[0] * m[5],
    m[3] * m[7] - m[4] * m[6],
    m[1] * m[6] - m[0] * m[7],
    m[0] * m[4] - m[1] * m[3],
  ];
  const det = m[0] * inv[0] + m[1] * inv[3] + m[2] * inv[6];
  return inv.map((v) => v / det);
}

/** Applies a row-major 3 by 3 projective matrix to a point. */
export function project(m: readonly number[], x: number, y: number): [number, number] {
  const w = m[6] * x + m[7] * y + m[8];
  return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
}

/** The part of the full frame the video holds, as offset and scale on x: all of it for the wide set, the middle crop for the phone set. */
export const frameCrop = (phone: boolean): readonly [number, number] => (phone ? [FILM_CROP.x / FILM_SIZE[0], FILM_CROP.width / FILM_SIZE[0]] : [0, 1]);
