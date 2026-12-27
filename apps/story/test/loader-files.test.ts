// The build-time list of the files the stage needs before its first frame.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { CLIPS, CLIPS_PHONE, CLIPS_WIDE, COMMON, LATER, LATER_SMALL, LATER_WIDE, SMALL, WIDE, buildManifest, isStageChunk } from '../loader-files.mjs';
import { FILMS } from '../lib/film';
import { parseManifest } from '../lib/loader';

const pub = path.join(__dirname, '..', 'public');
const LISTED = [...COMMON, ...WIDE, ...SMALL, ...LATER, ...LATER_WIDE, ...LATER_SMALL, ...CLIPS_WIDE, ...CLIPS_PHONE];
const site = async (root: string) => {
  await fs.cp(path.join(pub, 'scene'), path.join(root, 'scene'), { recursive: true });
  await fs.writeFile(path.join(root, 'index.html'), '<script src="/_next/static/chunks/old.js" noModule=""></script>');
  await fs.cp(path.join(pub, 'stills'), path.join(root, 'stills'), { recursive: true });
};

describe('the loader file list', () => {
  it('names only files that exist in public/, so the real sizes can be taken', async () => {
    for (const p of LISTED) await expect(fs.stat(path.join(pub, p)), p).resolves.toBeTruthy();
  });
  it('lists the stage\'s needs: the mesh, the paper textures, the face, and both sizes of the table, the street and the pixel table', () => {
    expect(COMMON).toEqual(expect.arrayContaining(['/scene/lantern.glb', '/scene/rice_paper_tile.webp', '/scene/paper_ribs.webp']));
    expect(COMMON.filter((p) => p.startsWith('/scene/face/'))).toHaveLength(3);
    expect(WIDE).toEqual(['/stills/table.webp', '/scene/street.webp', '/scene/pixel/wide/art.png', '/scene/pixel/wide/scene.json']);
    expect(SMALL).toEqual(['/scene/table-s.webp', '/scene/street-s.webp', '/scene/pixel/small/art.png', '/scene/pixel/small/scene.json']);
  });
  it('lists every clip in the order it plays, with each file the clip names', () => {
    expect(CLIPS).toEqual(FILMS.map((f) => f.id));
    for (const f of FILMS) {
      expect(CLIPS_WIDE).toEqual(expect.arrayContaining([f.video, f.poster]));
      expect(CLIPS_PHONE).toEqual(expect.arrayContaining([f.videoSmall, f.posterSmall]));
    }
  });
  it('leaves out no file in the scene folder that the live page uses', async () => {
    const all = (await fs.readdir(path.join(pub, 'scene'), { recursive: true, withFileTypes: true })).filter((e) => e.isFile()).map((e) => path.join('/', path.relative(pub, path.join(e.parentPath, e.name))));
    const screens = (await Promise.all(CLIPS.map(async (c) => (JSON.parse(await fs.readFile(path.join(pub, `scene/clips/${c}.json`), 'utf8')) as { images: string[] }).images))).flat();
    const known = new Set([...LISTED, ...screens, ...CLIPS.map((c) => `/scene/clips/${c}.json`)]);
    // The loader's own first picture of the table, the fallback layout's stills and the credits' notes are not the scenes'.
    expect(all.filter((p) => !known.has(p) && !/-still(-s)?\.webp$|\/first\.png$|\.(md|txt)$/.test(p))).toEqual([]);
  });
  it('finds the stage chunk by what is in it', () => {
    expect(isStageChunk('..."THREE.WebGLRenderer: Error creating WebGL context."...')).toBe(true);
    expect(isStageChunk('function app(){return 1}')).toBe(false);
  });

  const dirs: string[] = [];
  afterAll(async () => {
    for (const d of dirs) await fs.rm(d, { recursive: true, force: true });
  });
  it('writes real sizes for a built site, with the stage chunk in the common list', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'loader-files-'));
    dirs.push(root);
    await site(root);
    const chunks = path.join(root, '_next/static/chunks');
    await fs.mkdir(chunks, { recursive: true });
    await fs.writeFile(path.join(chunks, 'app.js'), 'page code');
    await fs.writeFile(path.join(chunks, 'old.js'), 'for old browsers');
    await fs.writeFile(path.join(chunks, 'stage.js'), 'x THREE.WebGLRenderer y'.repeat(10));
    const m = await buildManifest(root);
    expect(parseManifest(m)).not.toBeNull();
    expect(Object.keys(m.common)).toContain('/_next/static/chunks/stage.js');
    expect(Object.keys(m.common)).not.toContain('/_next/static/chunks/app.js');
    expect(m.common['/scene/lantern.glb']).toBe((await fs.stat(path.join(pub, 'scene/lantern.glb'))).size);
    expect(Object.keys(m.later)).toContain('/_next/static/chunks/app.js');
    expect(Object.keys(m.later)).not.toContain('/_next/static/chunks/old.js');
    expect(Object.keys(m.later)).toContain('/scene/clips/ui/c4-w16-PLACEHOLDER.webp');
    expect(m.common['/_next/static/chunks/stage.js']).toBe('x THREE.WebGLRenderer y'.repeat(10).length);
  });
  it('fails the build when no chunk carries three.js, rather than writing a list that is too short', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'loader-files-'));
    dirs.push(root);
    await site(root);
    await fs.mkdir(path.join(root, '_next/static/chunks'), { recursive: true });
    await fs.writeFile(path.join(root, '_next/static/chunks/app.js'), 'page code');
    await expect(buildManifest(root)).rejects.toThrow(/stage chunk/);
  });
});
