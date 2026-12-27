// The map ending (#1390; docs/adr/landing-and-waitlist.md section 11, "The map ending (#1390)").
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { lightAt, makeCityLights, paintLights } from '../lib/city-lights';
import { filmShows, filmsEnd } from '../lib/film';
import { blockProgress, windowsFor } from '../lib/letters';
import { MODE_ORDER, decodeMap, type MapFile } from '../lib/map';
import { COVER, LIGHTS, LIVE, SHARP, TRIP, mapAt, mapFrom, mapWanted, sharpStep, dropTo, slideTo, stageRests } from '../lib/map-ending';
import { GRID, WAIT_MS, makeTrip, metroTracks, otherReports, pointAt, toGrid, tripAt } from '../lib/trip-home';

const map = decodeMap(JSON.parse(readFileSync(new URL('../public/scene/map.json', import.meta.url), 'utf8')) as MapFile);
const trip = makeTrip(map);
const screens = BEATS.find((b) => b.id === 'map')!.screens;

describe('the timeline', () => {
  it('follows clip 3 straight', () => {
    expect(BEATS[BEATS.findIndex((b) => b.id === 'c3') + 1].id).toBe('map');
    expect(filmsEnd()).toBe(mapFrom());
  });
  it('covers the skyline, sends the lights, sharpens, then rides, each after the last', () => {
    const order = [...COVER, ...LIGHTS, ...SHARP, LIVE, ...TRIP, screens];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(LIGHTS[1] - LIGHTS[0]).toBe(2);
    expect(SHARP[1] - SHARP[0]).toBeCloseTo(0.8);
    expect(TRIP[1] - TRIP[0]).toBeCloseTo(6.5);
  });
  it('does not move while it covers, and keeps clip 3 whole under it until it has', () => {
    const covered = mapFrom() + COVER[1];
    expect(mapAt(covered)).toMatchObject({ opacity: 1, lights: 0, sharp: 0, live: false, trip: 0 });
    expect(filmShows(covered, [true, true, true, true])[3]).toMatchObject({ opacity: 1, light: 1 });
  });
  it('fetches three screens ahead and rests the 3D canvas only once covered', () => {
    expect(mapWanted(mapFrom() - 3.1)).toBe(false);
    expect(mapWanted(mapFrom() - 3)).toBe(true);
    expect(stageRests(mapFrom() + COVER[1])).toBe(false);
    expect(stageRests(mapFrom() + LIGHTS[1])).toBe(true);
  });
  it('sharpens in three steps', () => {
    expect([0, 0.01, 0.5, 0.99, 1].map(sharpStep)).toEqual([-1, 0, 1, 2, 2]);
  });
  it('brings its words in once the map is live; they are gone before the phone grows, and on a phone before the first card', () => {
    const i = BEATS.findIndex((b) => b.id === 'map');
    const at = (m: number, tall: boolean) => blockProgress(m / screens, windowsFor(i, BEATS, tall));
    expect(at(SHARP[0], false).pin).toBe(0);
    expect(at(TRIP[0], false).pin).toBeCloseTo(1);
    expect(at(TRIP[1], false).pout).toBe(0);
    expect(at(screens, false).pout).toBe(1);
    const firstStop = [...Array(1000).keys()].find((k) => tripAt(trip, k / 1000).stop)! / 1000;
    expect(at(TRIP[0] + firstStop * (TRIP[1] - TRIP[0]), true).pout).toBe(1);
  });
  it('slides a narrow window to her, never past the edge, and leaves a wide one alone', () => {
    expect(slideTo(0.1, 1600, 1440)).toBe(0);
    expect(slideTo(0.5, 1500, 390)).toBe(0);
    expect(slideTo(0, 1500, 390)).toBe(555);
    expect(slideTo(1, 1500, 390)).toBe(-555);
  });
  it('moves a short window down until Home\'s pin is whole, never past the top, and leaves a tall one alone', () => {
    const home = trip.points[trip.points.length - 1].y / GRID.height;
    expect(dropTo(home, 810, 860)).toBe(0);
    expect(dropTo(home, 475, 390)).toBeGreaterThan(0);
    for (const h of [390, 360, 320]) expect(dropTo(home, 475, h)).toBeLessThanOrEqual((475 - h) / 2);
  });
});

describe('the trip', () => {
  it('is every way of travelling, in the order of the journey', () => {
    expect(trip.legs.map((l) => l.mode)).toEqual(MODE_ORDER);
  });
  it('starts at Start, ends at Home, and only goes forward', () => {
    expect(tripAt(trip, 0)).toMatchObject({ at: 0, leg: 0 });
    expect(tripAt(trip, 1).at).toBeCloseTo(trip.length);
    let last = 0;
    for (let k = 0; k <= 2000; k++) {
      const { at } = tripAt(trip, k / 2000);
      expect(at).toBeGreaterThanOrEqual(last - 1e-9);
      // No jump: less than a fiftieth of the trip in a two-thousandth of the scroll.
      expect(at - last).toBeLessThan(trip.length / 50);
      last = at;
    }
  });
  it('waits at one report on each leg', () => {
    expect(trip.stops.map((s) => s.leg)).toEqual([0, 1, 2, 3, 4, 5]);
    const waits = new Map<string, number>();
    for (let k = 0; k < 5000; k++) {
      const { stop } = tripAt(trip, k / 5000);
      if (stop) waits.set(stop.kind, (waits.get(stop.kind) ?? 0) + trip.ms / 5000);
    }
    expect(waits.size).toBe(6);
    for (const ms of waits.values()) expect(Math.abs(ms - WAIT_MS)).toBeLessThan(20);
  });
  it('keeps both ends and every report inside a 16:10 window, which crops the sides', () => {
    const crop = (GRID.width - GRID.height * 1.6) / 2;
    for (const p of [trip.points[0], trip.points[trip.points.length - 1], ...trip.stops]) {
      expect(p.x).toBeGreaterThan(crop + 8);
      expect(p.x).toBeLessThan(GRID.width - crop - 8);
      expect(p.y).toBeGreaterThan(20);
      expect(p.y).toBeLessThan(GRID.height - 20);
    }
  });
  it('puts the reports by the pins under the road, clear of them', () => {
    for (const i of [0, 4, 5]) expect(trip.stops[i].below, trip.stops[i].kind).toBe(true);
  });
  it('rides on a drawn metro track the whole way, and draws no loose siding', () => {
    const tracks = metroTracks(map);
    expect(tracks).toContain(map.legs.find((l) => l.mode === 'metro')!.path);
    expect(tracks.length).toBeLessThan(map.metro.length / 2);
  });
  it('scatters the other reports on the roads, the same every visit', () => {
    const roads = Object.values(map.roads).flat();
    expect(otherReports(roads)).toEqual(otherReports(roads));
    const net = new Set(roads.flat().map((p) => toGrid(p).join()));
    for (const r of otherReports(roads)) expect(net.has([r.x, r.y].join())).toBe(true);
  });
  it('reads a point between two others', () => {
    const points = [{ x: 0, y: 0, at: 0, leg: 0 }, { x: 10, y: 0, at: 10, leg: 0 }];
    expect(pointAt(points, 4)).toMatchObject({ x: 4, y: 0 });
  });
});

describe('the lights', () => {
  const W = 80;
  const H = 48;
  const blank = (v: number) => new Uint8ClampedArray(W * H * 4).map((_, i) => (i % 4 === 3 ? 255 : v));
  const city = blank(10);
  const plan = blank(20);
  const lamps = new Uint8Array(W * H);
  for (let i = 0; i < W * H; i += 37) city.set([240, 220, 180], i * 4);
  for (let i = 5; i < W * H; i += 53) {
    lamps[i] = 1;
    plan.set([230, 180, 110], i * 4);
  }
  const lights = makeCityLights(city, plan, lamps, W, H);
  const painted = (t: number) => {
    const out = new Uint8ClampedArray(W * H * 4);
    paintLights(lights, t, out);
    return out;
  };

  it('start as the skyline and end as the map, exactly', () => {
    expect(painted(0)).toEqual(city);
    expect(painted(1)).toEqual(plan);
  });
  it('each leave a lit window and land on a street light, and every street light is reached', () => {
    const reached = new Set<number>();
    for (const f of lights.flights) {
      expect(lights.lit[f.fy * W + f.fx]).toBe(1);
      expect(lamps[f.ty * W + f.tx]).toBe(1);
      reached.add(f.ty * W + f.tx);
      expect(lightAt(f, 0)).toMatchObject({ x: f.fx, y: f.fy });
      expect(lightAt(f, 1)).toMatchObject({ x: f.tx, y: f.ty });
    }
    expect(reached.size).toBe(lamps.reduce((a, b) => a + b, 0));
  });
  it('do not tangle: in a strip, a light above another lands above it or level', () => {
    const strip = new Map<number, typeof lights.flights>();
    for (const f of lights.flights) {
      const s = Math.floor((f.fx / W) * 40);
      if (Math.floor((f.tx / W) * 40) === s) strip.set(s, [...(strip.get(s) ?? []), f]);
    }
    for (const fs of strip.values()) for (let i = 1; i < fs.length; i++) if (fs[i].fy > fs[i - 1].fy) expect(fs[i].ty).toBeGreaterThanOrEqual(fs[i - 1].ty);
  });
  it('give every pixel of the map a time to come up, before the turn ends', () => {
    for (const v of lights.rises) {
      expect(v).toBeGreaterThan(0.3);
      expect(v + 0.14).toBeLessThan(1);
    }
  });
});
