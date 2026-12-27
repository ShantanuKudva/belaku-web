// Writes out/loader-files.json after `next build`: the files the stage needs before its first frame,
// with their sizes on disk, so the loader can show the share that has really arrived (lib/loader.ts).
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
  for (const name of await fs.readdir(path.join(root, chunks))) {
    if (!name.endsWith('.js')) continue;
    const served = `${chunks}/${name}`;
    if (isStageChunk(await fs.readFile(path.join(root, served), 'utf8'))) common[served] = await sizeOf(root, served);
  }
  if (!Object.keys(common).some((p) => p.endsWith('.js'))) throw new Error('loader-files: no script chunk carries three.js, so the stage chunk was not found');
  return { common, wide: await group(WIDE), small: await group(SMALL) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = path.join(here, 'out');
  const manifest = await buildManifest(root);
  await fs.writeFile(path.join(root, 'loader-files.json'), JSON.stringify(manifest));
  console.log(`loader-files.json: ${Object.keys(manifest.common).length} common files, ${Object.values(manifest.common).reduce((a, b) => a + b, 0)} bytes`);
}
