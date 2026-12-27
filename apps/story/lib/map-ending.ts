// The map ending's timeline (#1390; docs/adr/landing-and-waitlist.md section 11, "The map ending"). Pure, like
// lib/film.ts: every value is a function of the scroll alone, in screens from the start of the map's beat, so scrolling
// back plays it backwards.
import { clamp, fit } from './ease';
import { globalTime } from './scene';

export const MAP_BEAT = 'map';
/** The start of the map's beat, in screens from the top. */
export const mapFrom = (): number => globalTime(MAP_BEAT, 0);

/** The ending comes in over the stage's own skyline while neither moves, so the change of canvas is not seen. */
export const COVER: readonly [number, number] = [0, 0.25];
/** The lights leave the skyline and land on the map. Two screens, so each one can be followed. */
export const LIGHTS: readonly [number, number] = [0.25, 2.25];
/** The pixel map sharpens. */
export const SHARP: readonly [number, number] = [2.45, 3.25];
/** From here the pins, the marker and the route show. */
export const LIVE = 3.35;
/** The trip home. */
export const TRIP: readonly [number, number] = [3.6, 10.1];
/** How far ahead the ending's code and data are fetched, in screens. */
export const LOAD_AHEAD = 3;
/** The 3D canvas stops once it is covered, with a little to spare. */
export const STAGE_RESTS = COVER[1] + 0.35;

export type MapState = {
  opacity: number;
  /** 0 the skyline, 1 the map in pixels. */
  lights: number;
  /** 0 pixels, 1 the map at the screen's resolution. */
  sharp: number;
  live: boolean;
  /** How far through the trip, 0 to 1. */
  trip: number;
};

/** The ending at `t` screens from the top of the page. */
export function mapAt(t: number): MapState {
  const m = t - mapFrom();
  return { opacity: fit(m, ...COVER), lights: fit(m, ...LIGHTS), sharp: fit(m, ...SHARP), live: m >= LIVE, trip: fit(m, ...TRIP) };
}

/** Reduce Motion and the stills layout: the finished map with the whole trip ridden. */
export const FINISHED: MapState = { opacity: 1, lights: 1, sharp: 1, live: true, trip: 1 };

export const mapWanted = (t: number): boolean => t >= mapFrom() - LOAD_AHEAD;
export const stageRests = (t: number): boolean => t >= mapFrom() + STAGE_RESTS;

/** The widths the map is drawn at as it sharpens, each well over the last; the last is the screen's own. */
export const SHARP_WIDTHS = [960, 1440, Infinity] as const;
/** Which of SHARP_WIDTHS shows, or -1 while the map is still pixels. */
export const sharpStep = (sharp: number): number => (sharp <= 0 ? -1 : Math.min(SHARP_WIDTHS.length - 1, Math.floor(sharp * SHARP_WIDTHS.length)));

/**
 * How far the picture slides sideways, in px, so that `x` (a share of the picture's width) is as near the middle of the
 * window as the picture's edges allow. A window that shows nearly all of the picture does not slide.
 */
export function slideTo(x: number, pictureWidth: number, windowWidth: number): number {
  if (windowWidth > pictureWidth * 0.88) return 0;
  const room = (pictureWidth - windowWidth) / 2;
  return clamp((0.5 - x) * pictureWidth, -room, room);
}

/** What Home's pin and its name need above the pin's point, in px (components/ending/ending.css, `.drop` and `.name`). */
const PIN_TALL = 104;
/**
 * How far the picture moves down, in px, so a pin at `y` (a share of the picture's height) is whole in a window shorter
 * than the picture, such as a phone on its side. Never past the picture's top edge.
 */
export function dropTo(y: number, pictureHeight: number, windowHeight: number): number {
  const room = Math.max(0, (pictureHeight - windowHeight) / 2);
  return clamp(PIN_TALL - (y * pictureHeight - room), 0, room);
}
