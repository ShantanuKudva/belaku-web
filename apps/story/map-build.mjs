// Turns an Overpass dump into the map's data (public/scene/map.json). Pure: no network, no
// files, so make-map.mjs can feed it a cached dump. The sketch's make_map.py is the model.
//
// Licence: the geometry is OpenStreetMap data, (c) OpenStreetMap contributors, under the Open
// Database License (https://www.openstreetmap.org/copyright). The page shows the credit with the map.
//
// What the output keeps and drops, and why:
//  - It is mirrored left to right and turned 37 degrees, in units of 100 m, so no street can be
//    recognised by its shape on a map.
//  - It has no names and no tags at all. The reports drawn on the map are made up, and on streets a
//    person can recognise they would mark a real place as unsafe.
//  - Coordinates are whole metres, delta coded, and lines are simplified to 2 m, to keep it small.

/** Centre of the corridor, and the turn. */
const LAT = 12.978;
const LON = 77.64;
const TURN = (37 * Math.PI) / 180;
/** Metres per unit of the output. */
const UNIT_M = 100;
/** Output coordinates are whole metres: 1 / 100 of a unit. */
export const SCALE = 100;
/** Only what falls in this window of the turned plane is kept: about 5.5 km by 4.2 km. */
const WINDOW = { x0: -33, x1: 26, y0: -21, y1: 24 };

/** Route cost per road class: a bigger multiplier is a road a person would avoid. */
const COST = { trunk: 1, primary: 1, secondary: 1.1, tertiary: 1.25, residential: 2, living_street: 2.6, unclassified: 2, primary_link: 1.2, trunk_link: 1.2 };

/** Douglas-Peucker tolerances in units: 2 m for lines, 3 m for the edges of parks and water. */
const SIMPLIFY_LINE = 0.02;
const SIMPLIFY_AREA = 0.03;

/** @typedef {[number, number]} Pt */

/** @param {{ lat: number; lon: number }} p @returns {Pt} */
export function project(p) {
  // Mirrored: east is to the left.
  const x = (-(p.lon - LON) * 111320 * Math.cos((LAT * Math.PI) / 180)) / UNIT_M;
  const y = ((p.lat - LAT) * 110540) / UNIT_M;
  return [round3(x * Math.cos(TURN) - y * Math.sin(TURN)), round3(-(x * Math.sin(TURN) + y * Math.cos(TURN)))];
}
const round3 = (/** @type {number} */ v) => Math.round(v * 1000) / 1000;
const key = (/** @type {Pt} */ p) => `${p[0]},${p[1]}`;
const dist = (/** @type {Pt} */ a, /** @type {Pt} */ b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const length = (/** @type {Pt[]} */ p) => p.slice(1).reduce((s, q, i) => s + dist(p[i], q), 0);
const inWindow = (/** @type {Pt} */ p) => p[0] >= WINDOW.x0 && p[0] <= WINDOW.x1 && p[1] >= WINDOW.y0 && p[1] <= WINDOW.y1;

/** A minimal binary heap of [cost, node]. */
class Heap {
  /** @type {[number, Pt][]} */ a = [];
  get size() {
    return this.a.length;
  }
  push(/** @type {[number, Pt]} */ v) {
    const a = this.a;
    a.push(v);
    let i = a.length - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (a[p][0] <= a[i][0]) break;
      [a[p], a[i]] = [a[i], a[p]];
      i = p;
    }
  }
  pop() {
    const a = this.a;
    const top = a[0];
    const last = /** @type {[number, Pt]} */ (a.pop());
    if (a.length) {
      a[0] = last;
      let i = 0;
      for (;;) {
        const l = 2 * i + 1;
        const r = l + 1;
        let m = i;
        if (l < a.length && a[l][0] < a[m][0]) m = l;
        if (r < a.length && a[r][0] < a[m][0]) m = r;
        if (m === i) break;
        [a[m], a[i]] = [a[i], a[m]];
        i = m;
      }
    }
    return top;
  }
}

/** A graph is a Map from a node's key to its point and its edges. */
class Graph {
  /** @type {Map<string, { p: Pt; to: { p: Pt; w: number }[] }>} */ nodes = new Map();
  node(/** @type {Pt} */ p) {
    let n = this.nodes.get(key(p));
    if (!n) this.nodes.set(key(p), (n = { p, to: [] }));
    return n;
  }
  edge(/** @type {Pt} */ a, /** @type {Pt} */ b, cost = 1) {
    const w = dist(a, b) * cost;
    this.node(a).to.push({ p: b, w });
    this.node(b).to.push({ p: a, w });
  }
  /** The graph node closest to a point. */
  near(/** @type {Pt} */ p) {
    let best = null;
    let d = Infinity;
    for (const n of this.nodes.values()) {
      const e = dist(n.p, p);
      if (e < d) [d, best] = [e, n.p];
    }
    return /** @type {Pt} */ (best);
  }
  /** The cheapest path between two nodes, or null. */
  path(/** @type {Pt} */ a, /** @type {Pt} */ b) {
    const cost = new Map([[key(a), 0]]);
    /** @type {Map<string, Pt>} */ const prev = new Map();
    const q = new Heap();
    q.push([0, a]);
    while (q.size) {
      const [c, n] = q.pop();
      if (key(n) === key(b)) break;
      if (c > (cost.get(key(n)) ?? Infinity)) continue;
      for (const { p: m, w } of this.nodes.get(key(n))?.to ?? []) {
        if (c + w < (cost.get(key(m)) ?? Infinity)) {
          cost.set(key(m), c + w);
          prev.set(key(m), n);
          q.push([c + w, m]);
        }
      }
    }
    if (!cost.has(key(b))) return null;
    const out = [b];
    while (key(out[out.length - 1]) !== key(a)) out.push(/** @type {Pt} */ (prev.get(key(out[out.length - 1]))));
    return out.reverse();
  }
}

/** Douglas-Peucker, iterative so a long way cannot overflow the stack. */
export function simplify(/** @type {Pt[]} */ pts, /** @type {number} */ eps) {
  if (pts.length < 3) return pts;
  const keep = new Uint8Array(pts.length);
  keep[0] = keep[pts.length - 1] = 1;
  const stack = [[0, pts.length - 1]];
  while (stack.length) {
    const [i, j] = /** @type {number[]} */ (stack.pop());
    let far = -1;
    let fd = eps;
    const [ax, ay] = pts[i];
    const [bx, by] = pts[j];
    const len = Math.hypot(bx - ax, by - ay) || 1;
    for (let k = i + 1; k < j; k++) {
      const d = Math.abs((bx - ax) * (ay - pts[k][1]) - (ax - pts[k][0]) * (by - ay)) / len;
      if (d > fd) [fd, far] = [d, k];
    }
    if (far > 0) {
      keep[far] = 1;
      stack.push([i, far], [far, j]);
    }
  }
  return pts.filter((_, i) => keep[i]);
}

/** Whole metres, the first point absolute and the rest as steps from the one before. */
export function encode(/** @type {Pt[]} */ pts) {
  const out = [];
  let px = 0;
  let py = 0;
  for (const p of pts) {
    const x = Math.round(p[0] * SCALE);
    const y = Math.round(p[1] * SCALE);
    out.push(x - px, y - py);
    [px, py] = [x, y];
  }
  return out;
}

/**
 * A point on the way's own roads, far enough from `c` on the far side from `away`, whose route to `c`
 * is between lo and hi units long. The walk to a station starts at one.
 */
function pick(/** @type {Graph} */ g, /** @type {Pt} */ c, /** @type {number} */ lo, /** @type {number} */ hi, /** @type {Pt} */ away) {
  const cand = [...g.nodes.values()]
    .map((n) => n.p)
    .filter((n) => dist(n, c) > lo * 0.6 && dist(n, c) < hi)
    .sort((a, b) => dist(b, away) - dist(a, away));
  for (let i = 0; i < cand.length; i += 7) {
    const p = g.path(cand[i], c);
    if (p && length(p) > lo && length(p) < hi && p.length > 14) return p;
  }
  throw new Error('no quiet road to start a journey from');
}

/** The index at which a path has run `d` units. */
function cut(/** @type {Pt[]} */ p, /** @type {number} */ d) {
  let l = 0;
  for (let i = 1; i < p.length; i++) {
    l += dist(p[i - 1], p[i]);
    if (l >= d) return i;
  }
  return p.length - 1;
}

/** @param {{ elements: any[] }} dump */
export function buildMap(dump) {
  const geom = (/** @type {any} */ e) => /** @type {Pt[]} */ ((e.geometry ?? []).filter(Boolean).map(project));
  /** @type {Record<string, Pt[][]>} */ const roads = {};
  /** @type {Pt[][]} */ const green = [];
  /** @type {Pt[][]} */ const water = [];
  /** @type {Pt[][]} */ const rail = [];
  /** @type {Pt[]} */ const stops = [];
  /** @type {Pt[]} */ const stations = [];
  /** @type {Pt[]} */ const police = [];
  const road = new Graph();
  const metro = new Graph();

  for (const e of dump.elements) {
    const t = e.tags ?? {};
    if (e.type === 'node') {
      const p = project(e);
      if (!inWindow(p)) continue;
      if (t.station === 'subway') stations.push(p);
      else if (t.amenity === 'police') police.push(p);
      else stops.push(p);
      continue;
    }
    const p = geom(e);
    if (!p.some(inWindow)) continue;
    if (t.highway) {
      (roads[t.highway] ??= []).push(p);
      for (let i = 1; i < p.length; i++) road.edge(p[i - 1], p[i], COST[/** @type {keyof typeof COST} */ (t.highway)] ?? 2);
    } else if (t.railway) {
      rail.push(p);
      for (let i = 1; i < p.length; i++) metro.edge(p[i - 1], p[i]);
    } else if (t.natural === 'water') water.push(p);
    else green.push(p);
  }
  if (stations.length < 2) throw new Error('the dump has fewer than two metro stations');

  // The longest ride between two stations along the line is the journey's metro leg.
  /** @type {{ s1: Pt; s2: Pt; track: Pt[] } | null} */ let best = null;
  for (const s1 of stations) {
    for (const s2 of stations) {
      if (s1 === s2) continue;
      const track = metro.path(metro.near(s1), metro.near(s2));
      if (track && (!best || length(track) > length(best.track))) best = { s1, s2, track };
    }
  }
  if (!best) throw new Error('no two stations are joined by the line');
  const { s1, s2, track } = best;

  const start = pick(road, road.near(s1), 9, 12.5, s2);
  const end = pick(road, road.near(s2), 6, 10, s1).reverse();
  const i1 = cut(start, 1.9);
  const i2 = cut(start, length(start) - 0.8);
  const j = cut(end, length(end) - 1.8);
  // Each leg starts where the one before ends, exactly: the station is the joint of the walk, the
  // metro and the auto, so the drawn route has no gap.
  const legs = /** @type {[string, Pt[]][]} */ ([
    ['walk', start.slice(0, i1 + 1)],
    ['bus', start.slice(i1, i2 + 1)],
    ['walk', [...start.slice(i2), s1]],
    ['metro', [s1, ...track, s2]],
    ['auto', [s2, ...end.slice(0, j + 1)]],
    ['walk', end.slice(j)],
  ]);
  const cab = road.path(start[0], end[end.length - 1]);
  if (!cab) throw new Error('no car route between the journey ends');

  const line = (/** @type {Pt[]} */ p) => encode(simplify(p, SIMPLIFY_LINE));
  const area = (/** @type {Pt[]} */ p) => encode(simplify(p, SIMPLIFY_AREA));
  const points = (/** @type {Pt[]} */ p) => encode(p);
  return {
    v: 1,
    scale: SCALE,
    roads: Object.fromEntries(Object.entries(roads).map(([k, v]) => [k, v.map(line)])),
    green: green.filter((p) => p.length >= 4).map(area),
    water: water.filter((p) => p.length >= 4).map(area),
    metro: rail.map(line),
    stations: points(stations),
    stops: points(stops),
    police: points(police),
    legs: legs.map(([mode, p]) => ({ mode, path: line(p) })),
    cab: line(cab),
  };
}
