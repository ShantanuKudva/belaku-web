// Writes out/loader-files.json after `next build`: the files the stage needs before its first frame, and every
// file the later scenes use, with their sizes on disk. The loader fetches the later ones itself (lib/preload.ts)
// and shows the share of all of them that has really arrived (lib/loader.ts).
// The stage's script chunk has a hashed name that only the build knows, so it is found by what is in it.
// Run from the repository's root, after the build: node apps/story/loader-files.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));

/** Served paths of the static files the first frame needs, whatever the screen. */
export const COMMON = ['/scene/lantern.glb', '/scene/rice_paper_tile.webp', '/scene/paper_ribs.webp', '/scene/face/guide-eyes.json', '/scene/face/guide-eye-lights.json', '/scene/face/guide-mouth.json'];
/** The scene's stills and the pixel table's files at the two sizes (Stage.tsx): a wide screen fetches the first set, a phone the second. */
export const WIDE = ['/stills/table.webp', '/scene/street.webp', '/scene/pixel/wide/art.png', '/scene/pixel/wide/scene.json'];
export const SMALL = ['/scene/table-s.webp', '/scene/street-s.webp', '/scene/pixel/small/art.png', '/scene/pixel/small/scene.json'];

/** The later scenes' files that every screen uses, in the order they come up. */
export const LATER = [
  '/scene/metro-path.json', '/scene/metro.spz', '/scene/map.json',
  ...['phone.glb', 'trip-open.webp', 'link.webp', 'waiting.webp', 'home-screen.webp', 'friend.webp', 'past-trips.webp', 'trip-short.webp'].map((f) => `/scene/phone/${f}`),
  '/scene/pixel/skyline/wide/first.png',
];
/** The later scenes' stills at the two sizes. */
export const LATER_WIDE = ['/scene/crossing.webp', '/scene/metro.webp'];
export const LATER_SMALL = ['/scene/crossing-s.webp', '/scene/metro-s.webp'];
/** The filmed clips in the order they play (FILMS in lib/film.ts). */
export const CLIPS = ['c1', 'c2', 'c4', 'c3'];
/** The clips' files for a wide screen and for a phone: the pictures first, then the videos, which are the bulk. */
export const CLIPS_WIDE = [...CLIPS.map((c) => `/scene/clips/${c}.webp`), '/scene/pixel/skyline/wide/art.png', '/scene/pixel/skyline/wide/scene.json', ...CLIPS.map((c) => `/scene/clips/${c}.mp4`)];
export const CLIPS_PHONE = [...CLIPS.map((c) => `/scene/clips/${c}-s.webp`), '/scene/pixel/skyline/small/art.png', '/scene/pixel/skyline/small/scene.json', ...CLIPS.map((c) => `/scene/clips/${c}-s.mp4`)];

/** The text only the stage's chunk holds: three.js names its renderer in its messages, and nothing on the first beat imports it. */
const STAGE_MARKER = 'WebGLRenderer';

/**
 * Whether a script chunk's source is the stage's, that is, carries three.js.
 * @param {string} source
 */
export const isStageChunk = (source) => source.includes(STAGE_MARKER);

/**
 * @param {string} root
 * @param {string} served
 */
const sizeOf = async (root, served) => (await fs.stat(path.join(root, served))).size;

/**
 * The manifest for a built site in `root` (the export folder): every path with its size, the stage's
 * chunks included. `chunks` is the folder of script chunks, under `root`.
 * @param {string} root
 * @param {string} [chunks]
 */
export async function buildManifest(root, chunks = '/_next/static/chunks') {
  /** @param {string[]} paths */
  const group = async (paths) => Object.fromEntries(await Promise.all(paths.map(async (p) => [p, await sizeOf(root, p)])));
  const common = await group(COMMON);
  /** The other scripts and stylesheets, which hold the metro's and the ending's code. @type {Record<string, number>} */
  const scripts = {};
  const page = await fs.readFile(path.join(root, 'index.html'), 'utf8');
  for (const name of await fs.readdir(path.join(root, chunks))) {
    // The one marked noModule is for browsers too old to run this page, and no other fetches it.
    if (!/\.(js|css)$/.test(name) || page.includes(`${name}" noModule`)) continue;
    const served = `${chunks}/${name}`;
    if (isStageChunk(await fs.readFile(path.join(root, served), 'utf8'))) common[served] = await sizeOf(root, served);
    else scripts[served] = await sizeOf(root, served);
  }
  if (!Object.keys(common).some((p) => p.endsWith('.js'))) throw new Error('loader-files: no script chunk carries three.js, so the stage chunk was not found');
  /** Each clip's own list of the app screens drawn on its phones. @type {string[]} */
  const screens = [];
  for (const c of CLIPS) {
    const data = `/scene/clips/${c}.json`;
    screens.push(data, ...JSON.parse(await fs.readFile(path.join(root, data), 'utf8')).images);
  }
  return {
    common,
    wide: await group(WIDE),
    small: await group(SMALL),
    later: { ...scripts, ...(await group([...LATER, ...screens])) },
    laterWide: await group(LATER_WIDE),
    laterSmall: await group(LATER_SMALL),
    clipsWide: await group(CLIPS_WIDE),
    clipsPhone: await group(CLIPS_PHONE),
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.join(here, 'out');
  const manifest = await buildManifest(root);
  await fs.writeFile(path.join(root, 'loader-files.json'), JSON.stringify(manifest));
  console.log(`loader-files.json: ${Object.keys(manifest.common).length} common files, ${Object.values(manifest.common).reduce((a, b) => a + b, 0)} bytes`);
}
