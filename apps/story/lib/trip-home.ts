// The trip home on the map ending (#1390): where the map's points fall in the picture, the six legs of the journey in
// map.json, and where she is at each moment of the trip. docs/adr/landing-and-waitlist.md section 11, "The map ending".
import type { MapData, Mode, Pt } from './map';

/** The pixel picture, the size of the skyline's wide art. Every place below is in its pixels. */
export const GRID = { width: 480, height: 270 } as const;

/** The part of the map shown, in units of 100 m: wide enough that both ends of the trip stay in a 16:10 window, which crops the sides. */
const X0 = -35.6;
const X1 = 31.4;
const MIDDLE_Y = -6.2;
/** Grid pixels to one unit of the map. */
export const PER_UNIT = GRID.width / (X1 - X0);
const Y0 = MIDDLE_Y - GRID.height / PER_UNIT / 2;
export const toGrid = ([x, y]: Pt): Pt => [(x - X0) * PER_UNIT, (y - Y0) * PER_UNIT];

export type TripPoint = { x: number; y: number; /** Distance from the start. */ at: number; leg: number };
export type Leg = { mode: Mode; from: number; to: number; ms: number };

/** The kinds of report the trip meets, in the app's words (services/ios Kit). */
export const REPORT_NAMES = {
  followed: 'Followed', catcalling: 'Catcalling', groping: 'Groping', driver: 'Driver behaviour', other: 'Other',
  light_out: 'Light out', empty: 'Empty stretch', no_footpath: 'No footpath', blocked: 'Blocked view',
} as const;
export type ReportKind = keyof typeof REPORT_NAMES;

export type MapReport = { kind: ReportKind; x: number; y: number; several: boolean; age: string };
/** A report the marker waits at. */
export type TripStop = MapReport & { at: number; leg: number; /** On the lower side of the road, so its card goes under it. */ below: boolean };

export type Trip = { points: TripPoint[]; legs: Leg[]; stops: TripStop[]; length: number; ms: number };

/** One report on each leg, each a kind that fits the way of travelling: [kind, how far along the leg, confirmed by several]. */
const ON_THE_WAY: readonly (readonly [ReportKind, number, boolean])[] = [
  ['no_footpath', 0.5, false], ['catcalling', 0.15, true], ['light_out', 0.5, true], ['groping', 0.45, false], ['driver', 0.5, true], ['followed', 0.6, false],
];
const AGES = ['today', '2 days ago', '5 days ago', '1 week ago'] as const;
/** How far a report stands off the road, in grid pixels. */
const OFF_ROAD = 10;
/** The trip's own clock, which the scroll runs: the whole ride, the least a leg may take so a short walk is seen, and the wait at a report. */
const RIDE_MS = 11000;
const LEG_MIN_MS = 1400;
export const WAIT_MS = 1900;

export function pointAt(points: readonly TripPoint[], at: number): { x: number; y: number; dx: number; dy: number } {
  const found = points.findIndex((p) => p.at >= at);
  const i = found < 0 ? points.length - 1 : Math.max(1, found);
  const a = points[i - 1];
  const b = points[i];
  const k = b.at > a.at ? Math.min(1, (at - a.at) / (b.at - a.at)) : 0;
  return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, dx: b.x - a.x, dy: b.y - a.y };
}

export function makeTrip(map: Pick<MapData, 'legs'>): Trip {
  const points: TripPoint[] = [];
  const legs: Leg[] = [];
  let length = 0;
  map.legs.forEach((l, leg) => {
    const from = length;
    l.path.map(toGrid).forEach(([x, y], i) => {
      const last = points[points.length - 1];
      if (last && i > 0) length += Math.hypot(x - last.x, y - last.y);
      points.push({ x, y, at: length, leg });
    });
    legs.push({ mode: l.mode, from, to: length, ms: 0 });
  });
  for (const l of legs) l.ms = Math.max(LEG_MIN_MS, ((l.to - l.from) * RIDE_MS) / length);
  const stops = ON_THE_WAY.map(([kind, share, several], leg): TripStop => {
    const l = legs[leg];
    const at = l.from + (l.to - l.from) * share;
    const p = pointAt(points, at);
    const len = Math.hypot(p.dx, p.dy) || 1;
    let side = leg % 2 ? OFF_ROAD : -OFF_ROAD;
    // On the first leg and the last two it goes under the road, clear of the Start and Home pins, which stand above it.
    if ((leg === 0 || leg >= 4) && p.dx * side < 0) side = -side;
    const y = p.y + (p.dx / len) * side;
    return { kind, several, age: AGES[leg % AGES.length], x: p.x - (p.dy / len) * side, y, at, leg, below: y > p.y };
  });
  return { points, legs, stops, length, ms: legs.reduce((a, l) => a + l.ms, 0) + stops.length * WAIT_MS };
}

export type Whereabouts = { at: number; leg: number; /** The report she is stopped at. */ stop: TripStop | null };

/** Where she is, `share` of the way through the trip's clock: riding, or waiting at a report. */
export function tripAt(trip: Trip, share: number): Whereabouts {
  let t = share * trip.ms;
  for (let leg = 0; leg < trip.legs.length; leg++) {
    const l = trip.legs[leg];
    const pace = (l.to - l.from) / l.ms;
    let from = l.from;
    for (const stop of trip.stops) {
      if (stop.leg !== leg) continue;
      const ride = (stop.at - from) / pace;
      if (t < ride) return { at: from + t * pace, leg, stop: null };
      t -= ride;
      if (t < WAIT_MS) return { at: stop.at, leg, stop };
      t -= WAIT_MS;
      from = stop.at;
    }
    const ride = (l.to - from) / pace;
    if (t < ride) return { at: from + t * pace, leg, stop: null };
    t -= ride;
  }
  return { at: trip.length, leg: trip.legs.length - 1, stop: null };
}

/** The other reports round the city: made up, on the road net away from the picture's edges, the same on every visit. */
export function otherReports(roads: readonly (readonly Pt[])[], count = 16): MapReport[] {
  const places = roads.flat().map(toGrid).filter(([x, y]) => x > 40 && x < GRID.width - 40 && y > 40 && y < GRID.height - 60);
  const kinds = Object.keys(REPORT_NAMES) as ReportKind[];
  const ages = ['today', '3 days ago', '2 weeks ago'];
  if (!places.length) return [];
  return Array.from({ length: count }, (_, i) => {
    const [x, y] = places[(i * 7919 + 13) % places.length];
    return { kind: kinds[i % kinds.length], x, y, several: i % 3 === 0, age: ages[i % 3] };
  });
}

const METRO_LONG = 8;
const METRO_NEAR = 0.3;
const gap = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/**
 * The metro tracks to draw: those her metro leg runs on, and long ones that run on from them. The depot's and the
 * sidings' short tracks (under 800 m) are left out: at this size they merge into a blot beside the line. Her own leg is
 * always among them, so there is no gap where she rides.
 */
export function metroTracks(map: Pick<MapData, 'metro' | 'legs'>): Pt[][] {
  const ride = map.legs.find((l) => l.mode === 'metro')?.path ?? [];
  const length = (p: readonly Pt[]) => p.reduce((a, q, i) => (i ? a + gap(q, p[i - 1]) : 0), 0);
  const along = (p: readonly Pt[]) => p.filter((q) => ride.some((r) => gap(q, r) < METRO_NEAR)).length / p.length;
  const ends = (p: readonly Pt[]) => [p[0], p[p.length - 1]];
  const kept = new Set(map.metro.filter((p) => length(p) >= 1 && along(p) > 0.6));
  for (let grew = true; grew; ) {
    grew = false;
    for (const p of map.metro) {
      if (kept.has(p) || length(p) < METRO_LONG) continue;
      if ([...kept].some((k) => ends(p).some((a) => ends(k).some((b) => gap(a, b) < METRO_NEAR)))) {
        kept.add(p);
        grew = true;
      }
    }
  }
  return [...kept, ride];
}
