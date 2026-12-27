// Draws the city's map flat, from above, at any size (#1390): once in the skyline's pixels, for its lights to land on, and
// once at the screen's own resolution. The colours are in lib/map.ts, none of them red.
import { MAP_COLOURS, MINOR_STYLE, ROAD_STYLE, type MapData, type Pt } from './map';
import { GRID, PER_UNIT, metroTracks, toGrid } from './trip-home';
import { seeded } from './city-lights';

type Ctx = CanvasRenderingContext2D;

const METRO_TRACK = '#7a63d6';
/** The warm grain of the street lights. */
const LAMP = [230, 180, 110] as const;

function path(g: Ctx, points: readonly Pt[], scale: number) {
  g.beginPath();
  points.forEach((p, i) => {
    const [x, y] = toGrid(p);
    if (i) g.lineTo(x * scale, y * scale);
    else g.moveTo(x * scale, y * scale);
  });
}

function drawGround(g: Ctx, map: MapData, scale: number) {
  g.fillStyle = MAP_COLOURS.ground;
  g.fillRect(0, 0, GRID.width * scale, GRID.height * scale);
  for (const [areas, colour] of [[map.green, MAP_COLOURS.green], [map.water, MAP_COLOURS.water]] as const) {
    g.fillStyle = colour;
    for (const a of areas) {
      path(g, a, scale);
      g.closePath();
      g.fill();
    }
  }
  g.lineCap = g.lineJoin = 'round';
  for (const [kind, roads] of Object.entries(map.roads)) {
    const style = ROAD_STYLE[kind] ?? MINOR_STYLE;
    g.lineWidth = Math.max(0.7, style.width * PER_UNIT) * scale;
    g.strokeStyle = style.colour;
    for (const r of roads) {
      path(g, r, scale);
      g.stroke();
    }
  }
}

/** `thin` takes a fifth off the lines at full resolution, where nothing is lost to the pixels. */
function drawMetro(g: Ctx, map: MapData, scale: number, thin: number) {
  g.lineCap = g.lineJoin = 'round';
  g.strokeStyle = METRO_TRACK;
  g.lineWidth = 1.3 * scale * thin;
  for (const t of metroTracks(map)) {
    path(g, t, scale);
    g.stroke();
  }
  g.strokeStyle = MAP_COLOURS.metroStation;
  g.lineWidth = 1.2 * scale * thin;
  for (const s of map.stations) {
    const [x, y] = toGrid(s);
    g.beginPath();
    g.arc(x * scale, y * scale, 2.4 * scale, 0, Math.PI * 2);
    g.stroke();
  }
}

function canvas(width: number, height: number): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  return [c, c.getContext('2d', { willReadFrequently: width <= GRID.width }) as Ctx];
}

/** The pixel map, and which of its pixels are street lights: about one in seven of the main roads' pixels. */
export function drawPixelMap(map: MapData): { pixels: Uint8ClampedArray; lamps: Uint8Array } {
  const { width, height } = GRID;
  const [, g] = canvas(width, height);
  drawGround(g, map, 1);
  const pixels = g.getImageData(0, 0, width, height).data;
  const lamps = new Uint8Array(width * height);
  const random = seeded(5);
  for (let i = 0; i < lamps.length; i++) {
    if (pixels[i * 4] + pixels[i * 4 + 1] + pixels[i * 4 + 2] <= 120 || random() >= 0.15) continue;
    pixels.set(LAMP, i * 4);
    lamps[i] = 1;
  }
  // The metro goes over the street lights, and any it covers is taken off, so no light sits on the line.
  const [, m] = canvas(width, height);
  drawMetro(m, map, 1, 1);
  const line = m.getImageData(0, 0, width, height).data;
  for (let i = 0; i < lamps.length; i++) {
    const a = line[i * 4 + 3] / 255;
    if (a <= 0.05) continue;
    for (let c = i * 4; c < i * 4 + 3; c++) pixels[c] = pixels[c] * (1 - a) + line[c] * a;
    if (a > 0.3) lamps[i] = 0;
  }
  return { pixels, lamps };
}

/** The same map at `width` pixels across, with a round dot where each street light was. */
export function drawSharpMap(map: MapData, lamps: Uint8Array, width: number): HTMLCanvasElement {
  const scale = width / GRID.width;
  const [c, g] = canvas(width, Math.round(GRID.height * scale));
  drawGround(g, map, scale);
  g.fillStyle = `rgb(${LAMP.join()})`;
  lamps.forEach((on, i) => {
    if (!on) return;
    g.beginPath();
    g.arc(((i % GRID.width) + 0.5) * scale, (Math.floor(i / GRID.width) + 0.5) * scale, 0.42 * scale, 0, Math.PI * 2);
    g.fill();
  });
  drawMetro(g, map, scale, 0.8);
  return c;
}
