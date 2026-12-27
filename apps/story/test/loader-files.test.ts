// The build-time list of the files the stage needs before its first frame.
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { COMMON, SMALL, WIDE, buildManifest, isStageChunk } from '../loader-files.mjs';
import { parseManifest } from '../lib/loader';

const pub = path.join(__dirname, '..', 'public');

describe('the loader file list', () => {
  it('names only files that exist in public/, so the real sizes can be taken', async () => {
    for (const p of [...COMMON, ...WIDE, ...SMALL]) await expect(fs.stat(path.join(pub, p)), p).resolves.toBeTruthy();
  });
  it('lists the stage\'s needs: the mesh, the paper textures, the face, and both sizes of the table, the street and the pixel table', () => {
    expect(COMMON).toEqual(expect.arrayContaining(['/scene/lantern.glb', '/scene/rice_paper_tile.webp', '/scene/paper_ribs.webp']));
    expect(COMMON.filter((p) => p.startsWith('/scene/face/'))).toHaveLength(3);
    expect(WIDE).toEqual(['/stills/table.webp', '/scene/street.webp', '/scene/pixel/wide/art.png', '/scene/pixel/wide/scene.json']);
    expect(SMALL).toEqual(['/scene/table-s.webp', '/scene/street-s.webp', '/scene/pixel/small/art.png', '/scene/pixel/small/scene.json']);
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
    for (const p of [...COMMON, ...WIDE, ...SMALL]) {
      await fs.mkdir(path.dirname(path.join(root, p)), { recursive: true });
      await fs.copyFile(path.join(pub, p), path.join(root, p));
    }
    const chunks = path.join(root, '_next/static/chunks');
    await fs.mkdir(chunks, { recursive: true });
    await fs.writeFile(path.join(chunks, 'app.js'), 'page code');
    await fs.writeFile(path.join(chunks, 'stage.js'), 'x THREE.WebGLRenderer y'.repeat(10));
    const m = await buildManifest(root);
    expect(parseManifest(m)).not.toBeNull();
    expect(Object.keys(m.common)).toContain('/_next/static/chunks/stage.js');
    expect(Object.keys(m.common)).not.toContain('/_next/static/chunks/app.js');
    expect(m.common['/scene/lantern.glb']).toBe((await fs.stat(path.join(pub, 'scene/lantern.glb'))).size);
    expect(m.common['/_next/static/chunks/stage.js']).toBe('x THREE.WebGLRenderer y'.repeat(10).length);
  });
  it('fails the build when no chunk carries three.js, rather than writing a list that is too short', async () => {
    const root = await fs.mkdtemp(path.join(os.tmpdir(), 'loader-files-'));
    dirs.push(root);
    for (const p of [...COMMON, ...WIDE, ...SMALL]) {
      await fs.mkdir(path.dirname(path.join(root, p)), { recursive: true });
      await fs.copyFile(path.join(pub, p), path.join(root, p));
    }
    await fs.mkdir(path.join(root, '_next/static/chunks'), { recursive: true });
    await fs.writeFile(path.join(root, '_next/static/chunks/app.js'), 'page code');
    await expect(buildManifest(root)).rejects.toThrow(/stage chunk/);
  });
});
