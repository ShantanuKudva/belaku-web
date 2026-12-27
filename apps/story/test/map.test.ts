import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CREDIT, MAP_COLOURS, MINOR_STYLE, MODE_ORDER, ROAD_STYLE, decodeMap, isRed, type MapFile } from '../lib/map';

const file = readFileSync(new URL('../public/scene/map.json', import.meta.url), 'utf8');
const raw = JSON.parse(file) as MapFile;
const map = decodeMap(raw);

describe('the layer set', () => {
  it('has roads, green, water, the metro line, stations, bus stops, police, legs and the car', () => {
    expect(Object.keys(map.roads).length).toBeGreaterThan(3);
    for (const layer of [map.green, map.water, map.metro, map.stations, map.stops, map.police, map.legs, map.cab]) {
      expect(layer.length).toBeGreaterThan(0);
    }
  });
  it('draws every road class the data has in a style', () => {
    for (const cls of Object.keys(map.roads)) expect(ROAD_STYLE[cls] ?? MINOR_STYLE).toBeDefined();
  });
});

describe('the colours', () => {
  it('knows red when it sees it', () => {
    expect(isRed('#ff0000')).toBe(true);
    expect(isRed('#d63a3a')).toBe(true);
    expect(isRed('#e0245e')).toBe(true);
    expect(isRed('#ffc04d')).toBe(false);
  });
  it('has no red anywhere on the map', () => {
    for (const [name, hex] of Object.entries(MAP_COLOURS)) expect(isRed(hex), `${name} ${hex}`).toBe(false);
    for (const [name, s] of Object.entries(ROAD_STYLE)) expect(isRed(s.colour), name).toBe(false);
    expect(isRed(MINOR_STYLE.colour)).toBe(false);
  });
  it('keeps the police stations apart from the mode colours', () => {
    for (const hex of ['walk', 'bus', 'metro', 'auto', 'cab'] as const) expect(MAP_COLOURS.police).not.toBe(MAP_COLOURS[hex]);
  });
});

describe('the journey', () => {
  it('goes walk, bus, walk, metro, auto, walk', () => {
    expect(map.legs.map((l) => l.mode)).toEqual([...MODE_ORDER]);
    expect(MODE_ORDER).toEqual(['walk', 'bus', 'walk', 'metro', 'auto', 'walk']);
  });
  it('joins end to end, with no gap', () => {
    map.legs.slice(1).forEach((leg, i) => expect(leg.path[0]).toEqual(map.legs[i].path.at(-1)));
  });
  it('starts the car where the journey starts and ends it where the journey ends', () => {
    expect(map.cab[0]).toEqual(map.legs[0].path[0]);
    expect(map.cab.at(-1)).toEqual(map.legs.at(-1)?.path.at(-1));
  });
  it('rides the metro between two stations', () => {
    const metro = map.legs[3].path;
    for (const end of [metro[0], metro.at(-1)!]) expect(map.stations.some((s) => s[0] === end[0] && s[1] === end[1])).toBe(true);
  });
});

describe('the data', () => {
  it('carries no names, tags or text of any kind', () => {
    expect(file).not.toMatch(/"name|name:|"tags"|"ref"|"operator"|"brand"/);
    const strings: string[] = [];
    JSON.stringify(raw, (_, v) => {
      if (typeof v === 'string') strings.push(v);
      return v;
    });
    // The only strings are the road classes and the modes.
    const allowed = new Set([...Object.keys(ROAD_STYLE), 'residential', 'living_street', 'unclassified', ...MODE_ORDER]);
    for (const s of strings) expect(allowed.has(s), s).toBe(true);
  });
  it('is mirrored and turned in whole metres, small enough to send', () => {
    for (const leg of raw.legs) for (const n of leg.path) expect(Number.isInteger(n)).toBe(true);
    expect(raw.scale).toBe(100);
    expect(file.length).toBeLessThan(150 * 1024);
  });
  it('keeps every point inside the plane the camera and the ground cover', () => {
    for (const road of Object.values(map.roads).flat()) for (const p of road) expect(Math.hypot(p[0], p[1])).toBeLessThan(80);
  });
});

describe('the credit', () => {
  it('is the words the licence asks for', () => {
    expect(CREDIT).toBe('© OpenStreetMap contributors');
  });
});

