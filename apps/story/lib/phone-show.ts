// The phone after the map (#1391; docs/adr/landing-and-waitlist.md section 11, "The phone"). Pure: what the scroll asks for
// at each moment, and how a change plays once it has been asked for. Times are in screens from the top of the page.
import { clamp, fit, lerp } from './ease';
import { dropTo, slideTo } from './map-ending';
import { globalTime } from './scene';

/** One beat for each screen the phone shows, in order. */
export const PHONE_BEATS = ['p1', 'p2', 'p3', 'p4', 'p5'] as const;
export const END_BEAT = 'end';
/** Whether a beat's words change with the phone, and not by the scroll's own windows (lib/letters.ts). */
export const phoneWords = (id: string): boolean => id === END_BEAT || (PHONE_BEATS as readonly string[]).includes(id);
/** The files in public/scene/phone, by beat, and the approved frame each comes from (docs/wireframes/LOCKED.md). */
export const PHONE_SCREENS = [
  { file: 'link', locked: 'W-31' },
  { file: 'waiting', locked: 'W-04' },
  { file: 'home-screen', locked: 'W-29' },
  { file: 'friend', locked: 'W-02' },
  { file: 'past-trips', locked: 'W-25' },
] as const;
/** The Home Screen, where the trip shows outside the app. */
export const HOME_SCREEN = 2;

const start = (id: string) => globalTime(id, 0);
/** The phone grows out of the Home pin. */
export const GROW: readonly [number, number] = [start('p1'), start('p1') + 0.8];
/** Where in the scroll each screen's change is asked for. */
export const SHOW_AT: readonly number[] = PHONE_BEATS.map((id, i) => (i === 0 ? GROW[1] : start(id)));
/** The last screen opens until it is the page. */
export const OPEN: readonly [number, number] = [start(END_BEAT) - 1, start(END_BEAT)];
/** The trip outside the app, in screens after the Home Screen's place: its short form grows, then it opens. */
export const SHORT: readonly [number, number] = [0.22, 0.5];
export const LONG: readonly [number, number] = [0.72, 1.25];

/** The trip outside the app, in points on a 390 point screen. The open form's corner less its padding is its buttons' corner. */
export const ISLAND = { shut: [114, 37], short: [240, 37], long: [371, 146], radius: 41, padding: 16, button: { height: 50, radius: 25 } } as const;

const soft = (k: number) => k * k * (3 - 2 * k);

/** Which screen the scroll asks for. */
export const wanted = (t: number): number => Math.max(0, SHOW_AT.findLastIndex((a) => t >= a - 1e-4));

/** How far the phone has come out of the pin, and how far its last screen has opened, 0 to 1. */
export const come = (t: number): number => soft(fit(t, ...GROW));
export const open = (t: number): number => soft(fit(t, ...OPEN));

/** A change takes this long, in seconds. */
export const CHANGE_S = 0.62;
/** The system's spring with no bounce, `s` seconds after the change was asked for. */
export const spring = (s: number): number => (s >= CHANGE_S ? 1 : s <= 0 ? 0 : 1 - (1 + 14 * s) * Math.exp(-14 * s));

/** A change from one screen to another, and how long ago it was asked for, in seconds. */
export type Change = { from: number; to: number; s: number };

export type Face = {
  /** The screen underneath and the one over it. */
  low: number;
  high: number;
  /** 0 only `low`, 1 only `high`. */
  k: number;
  /** The app closing to or opening from the Home Screen, in place of a push. */
  zoom: boolean;
  /** The trip outside the app: its size in points, 0 wide when it is not there, and how open it is. */
  island: { width: number; height: number; open: number };
};

/** What the display shows during `change`, with the scroll at `t`. The same change backwards shows the same pictures. */
export function faceAt(change: Change, t: number): Face {
  const p = spring(change.s);
  const { from, to } = change;
  const zoom = from !== to && (from === HOME_SCREEN || to === HOME_SCREEN);
  const forward = to > from;
  const low = zoom ? HOME_SCREEN : Math.min(from, to);
  const high = zoom ? (from === HOME_SCREEN ? to : from) : Math.max(from, to);
  const k = from === to ? 0 : zoom ? (to === HOME_SCREEN ? 1 - p : p) : forward ? p : 1 - p;
  return { low, high, k, zoom, island: islandAt(change, t, p) };
}

function islandAt({ from, to, s }: Change, t: number, p: number): Face['island'] {
  // It shows only over the Home Screen. It comes with the app's closing, and folds away as an app opens over it.
  const there = to === HOME_SCREEN ? (from === to ? 1 : p) : from === HOME_SCREEN ? Math.max(0, 1 - s / 0.24) : 0;
  const q = t - SHOW_AT[HOME_SCREEN];
  const reach = (w: readonly [number, number]) => (to > HOME_SCREEN ? 1 : soft(fit(q, ...w)));
  const short = there * reach(SHORT);
  const long = there * reach(LONG);
  if (short <= 0) return { width: 0, height: ISLAND.shut[1], open: 0 };
  return { width: lerp(lerp(ISLAND.shut[0], ISLAND.short[0], short), ISLAND.long[0], long), height: lerp(ISLAND.short[1], ISLAND.long[1], long), open: long };
}

/** A caption during a change: shown for the screen that came, leaving for the one that went. `x` is in px. */
export function captionAt(i: number, change: Change, t: number): { opacity: number; x: number } {
  const p = spring(change.s);
  const { from, to } = change;
  const way = to >= from ? 1 : -1;
  const v = i === to ? (from === to ? 1 : fit(p, 0.35, 1)) : i === from ? 1 - fit(p, 0, 0.45) : 0;
  const x = from === to ? 0 : way * 28 * (i === to ? 1 - p : -p);
  return { opacity: v * fit(come(t), 0.75, 1) * (1 - fit(open(t), 0, 0.12)), x };
}

/** Where the trip's Home is in the map's picture, as shares of its width and height. test/phone-show.test.ts holds it to the map. */
export const HOME_PLACE = [0.9194, 0.2079] as const;

/** Where the Home pin's head is in a window, in px from its middle, once the trip has ended. */
export function pinAt(vw: number, vh: number): [number, number] {
  const width = Math.max(vw, (vh * 16) / 9);
  return [(HOME_PLACE[0] - 0.5) * width + slideTo(HOME_PLACE[0], width, vw), (HOME_PLACE[1] - 0.5) * ((width * 9) / 16) + dropTo(HOME_PLACE[1], (width * 9) / 16, vh) - 44];
}

export type Layout = { /** The phone's height in px. */ high: number; /** Its middle, in px from the window's. */ x: number; y: number; turn: number; lean: number };
/** Where the phone stands: left of the words on a wide window, under them on a narrow one. */
export function standsAt(vw: number, vh: number): Layout {
  return vw >= 600 && vw > vh ? { high: Math.min(vh * 0.78, 760), x: -vw * 0.17, y: 0, turn: 14, lean: -1.5 } : { high: vh * 0.62, x: 0, y: vh * 0.14, turn: 0, lean: 0 };
}

/** The display's own size, as shares of the phone's height, read from the model. */
export const DISPLAY = { w: 0.45, h: 0.95 };

/** The phone at `t`: its middle in px from the window's, its height in px, and its turn and lean in degrees. */
export function poseAt(t: number, vw: number, vh: number, display = DISPLAY): Layout {
  const c = come(t);
  const o = open(t);
  const at = standsAt(vw, vh);
  const pin = pinAt(vw, vh);
  const high = at.high * lerp(0.05, 1, c);
  // Past the edges of the window by a quarter, so its rounded corners are gone.
  const big = Math.max(vw / (at.high * display.w), vh / (at.high * display.h)) * 1.24;
  return { high: high * Math.pow(big, o), x: lerp(lerp(pin[0], at.x, c), 0, o), y: lerp(lerp(pin[1], at.y, c), 0, o), turn: at.turn * c * (1 - o) + 0, lean: at.lean * c * (1 - o) + 0 };
}

/** How cream the display has gone as it opens. */
export const creamAt = (t: number): number => fit(open(t), 0.05, 0.4);

/** The lantern on its way from the phone to its place beside the wordmark: how far along, how clear, how big, how tilted. */
export function lanternAt(t: number): { along: number; opacity: number; scale: number; tilt: number } {
  const o = open(t);
  const e = soft(fit(o, 0.12, 0.96));
  return { along: e, opacity: fit(o, 0.06, 0.2), scale: lerp(3, 1, e), tilt: Math.sin(e * 9) * 8 * (1 - e) };
}

/** From here the page is the cream page, and the phone is not drawn. */
export const isPage = (t: number): boolean => t >= OPEN[1] - 1e-4;
/** Whether the phone is anywhere on the screen. */
export const phoneShows = (t: number): boolean => clamp(t, ...GROW) !== GROW[0] && !isPage(t);
