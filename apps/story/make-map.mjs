// Builds public/scene/map.json for the map ending from OpenStreetMap.
// Run from the repository's root:
//   node apps/story/make-map.mjs            uses the cached dump, fetching it first if there is none
//   node apps/story/make-map.mjs --refresh  fetches it again
//
// Licence: OpenStreetMap data, (c) OpenStreetMap contributors, Open Database License
// (https://www.openstreetmap.org/copyright). The page shows the credit while the map shows.
//
// The only thing sent to the Overpass API is a bounding box around a corridor and the kinds of
// thing wanted. No personal data leaves the machine, and the client name is generic. The raw dump is
// cached in .map-cache/, which git ignores, so the build can be repeated without asking again.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMap } from './map-build.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const cache = path.join(here, '.map-cache', 'overpass.json');
const out = path.join(here, 'public', 'scene', 'map.json');

/** About 6.6 km by 6.4 km around the corridor: south, west, north, east. The build keeps what falls in its own window. */
const BBOX = '12.948,77.608,13.008,77.672';
const QUERY = `[out:json][timeout:90];
(
  way["highway"~"^(trunk|primary|secondary|tertiary|residential|living_street|unclassified|primary_link|trunk_link)$"](${BBOX});
  way["railway"~"^(subway|light_rail)$"](${BBOX});
  way["leisure"~"^(park|garden)$"](${BBOX});
  way["natural"="water"](${BBOX});
  node["station"="subway"](${BBOX});
  node["highway"="bus_stop"](${BBOX});
  node["amenity"="police"](${BBOX});
);
out geom;`;

/** Public mirrors, tried in turn: any one of them is often busy. */
const SERVERS = ['https://overpass-api.de/api/interpreter', 'https://overpass.private.coffee/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

async function fetchDump() {
  for (let round = 0; round < 3; round++) {
    for (const url of SERVERS) {
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'content-type': 'application/x-www-form-urlencoded', 'user-agent': 'story-map-build/1.0' },
          body: new URLSearchParams({ data: QUERY }),
          signal: AbortSignal.timeout(150_000),
        });
        if (!res.ok) throw new Error(`${res.status}`);
        const dump = await res.json();
        if (!Array.isArray(dump.elements) || !dump.elements.length) throw new Error('empty');
        return dump;
      } catch (e) {
        console.error(`${url}: ${e instanceof Error ? e.message : e}`);
      }
    }
    await new Promise((r) => setTimeout(r, 10_000));
  }
  throw new Error('no Overpass server answered');
}

let dump;
try {
  if (process.argv.includes('--refresh')) throw new Error('refresh');
  dump = JSON.parse(await fs.readFile(cache, 'utf8'));
} catch {
  dump = await fetchDump();
  await fs.mkdir(path.dirname(cache), { recursive: true });
  await fs.writeFile(cache, JSON.stringify(dump));
}

const map = buildMap(dump);
await fs.mkdir(path.dirname(out), { recursive: true });
const text = JSON.stringify(map);
await fs.writeFile(out, text);
console.log(`${out}: ${(text.length / 1024).toFixed(1)} KB`);
