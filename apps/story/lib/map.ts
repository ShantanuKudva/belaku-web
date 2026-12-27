// The map the page ends on: its data and its colours (docs/adr/landing-and-waitlist.md section 11, "The map ending"). The
// file was made for the night map of beat 5 (#992), which is gone (#1392).

/** A point on the map, in units of 100 m. */
export type Pt = readonly [number, number];

export type Mode = 'walk' | 'bus' | 'metro' | 'auto';
export const MODE_ORDER: readonly Mode[] = ['walk', 'bus', 'walk', 'metro', 'auto', 'walk'];

/** What map.json holds: coordinates are whole metres, the first point absolute, the rest steps. */
export type MapFile = {
  v: 1;
  scale: number;
  roads: Record<string, number[][]>;
  green: number[][];
  water: number[][];
  metro: number[][];
  stations: number[];
  stops: number[];
  police: number[];
  legs: { mode: Mode; path: number[] }[];
  cab: number[];
};

export type MapData = {
  roads: Record<string, Pt[][]>;
  green: Pt[][];
  water: Pt[][];
  metro: Pt[][];
  stations: Pt[];
  stops: Pt[];
  police: Pt[];
  legs: { mode: Mode; path: Pt[] }[];
  cab: Pt[];
};

/** Undoes the file's step coding. */
export function decodePath(flat: readonly number[], scale: number): Pt[] {
  const out: Pt[] = [];
  let x = 0;
  let y = 0;
  for (let i = 0; i + 1 < flat.length; i += 2) {
    x += flat[i];
    y += flat[i + 1];
    out.push([x / scale, y / scale]);
  }
  return out;
}

/** A list of places is one path whose steps are only a way of writing them small. */
export const decodePoints = decodePath;

export function decodeMap(f: MapFile): MapData {
  const d = (p: number[]) => decodePath(p, f.scale);
  return {
    roads: Object.fromEntries(Object.entries(f.roads).map(([k, v]) => [k, v.map(d)])),
    green: f.green.map(d),
    water: f.water.map(d),
    metro: f.metro.map(d),
    stations: d(f.stations),
    stops: d(f.stops),
    police: d(f.police),
    legs: f.legs.map((l) => ({ mode: l.mode, path: d(l.path) })),
    cab: d(f.cab),
  };
}

// ---------- colours ----------
// Every colour the map draws is a constant here, so one test can check that none is red.

export const MODE_COLOUR = { walk: '#f4efe4', bus: '#54c7b0', metro: '#a58bff', auto: '#ffc04d', cab: '#6fa8ff' } as const;

export const MAP_COLOURS = {
  ground: '#0a101d',
  green: '#0e2a22',
  water: '#0f2c46',
  roadMinor: '#1c263d',
  roadTertiary: '#27334f',
  roadSecondary: '#2d3a5c',
  roadPrimary: '#35446a',
  roadTrunk: '#3b4a6e',
  /** The metro line and its stations are the metro's colour, darker for the line itself. */
  metroLine: '#57489a',
  metroStation: MODE_COLOUR.metro,
  busStop: '#2f7f73',
  /** Police stations: a calm pale ring. Not red, and not blue and red together. */
  police: '#d9e4ee',
  /** A warm peach, so a report reads as a lit window and never as an alarm. */
  report: '#ffcf9e',
  ...MODE_COLOUR,
} as const;

/** Width in units and colour of each road class, for the major ones; the rest are the minor style. */
export const ROAD_STYLE: Record<string, { width: number; colour: string }> = {
  trunk: { width: 0.42, colour: MAP_COLOURS.roadTrunk },
  trunk_link: { width: 0.2, colour: MAP_COLOURS.roadTrunk },
  primary: { width: 0.36, colour: MAP_COLOURS.roadPrimary },
  primary_link: { width: 0.2, colour: MAP_COLOURS.roadPrimary },
  secondary: { width: 0.27, colour: MAP_COLOURS.roadSecondary },
  tertiary: { width: 0.2, colour: MAP_COLOURS.roadTertiary },
};
export const MINOR_STYLE = { width: 0.1, colour: MAP_COLOURS.roadMinor };

/** Hue in degrees, saturation and value of a #rrggbb colour. */
export function hsv(hex: string): { h: number; s: number; v: number } {
  const n = parseInt(hex.slice(1), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => c / 255);
  const max = Math.max(r, g, b);
  const d = max - Math.min(r, g, b);
  let h = 0;
  if (d > 0) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s: max === 0 ? 0 : d / max, v: max };
}

/** Red is a hue within 25 degrees of 0, with real saturation, bright enough to be seen as a colour. */
export function isRed(hex: string): boolean {
  const { h, s, v } = hsv(hex);
  return (h <= 25 || h >= 335) && s >= 0.35 && v >= 0.3;
}

// ---------- the credit ----------

export const CREDIT = '© OpenStreetMap contributors';
