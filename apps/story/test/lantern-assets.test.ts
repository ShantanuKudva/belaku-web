// The scene's lantern files (#1061): the page carries the committed mesh, never an older copy, and
// only the face sections it plays.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const story = join(__dirname, '..');
const scene = join(story, 'public', 'scene');

describe('the lantern mesh', () => {
  it('is the committed lantern.glb with the open-ring caps, byte for byte', () => {
    const committed = readFileSync(join(story, 'source', 'lantern', 'lantern.glb'));
    const page = readFileSync(join(scene, 'lantern.glb'));
    expect(page.equals(committed)).toBe(true);
  });
  it('is written from that file by make-assets.mjs', () => {
    const script = readFileSync(join(story, 'make-assets.mjs'), 'utf8');
    expect(script).toContain("'source/lantern/lantern.glb'");
  });
});

describe('the cap finish', () => {
  it('no longer ships the navy tile, since the caps are a satin material, not a texture', () => {
    expect(existsSync(join(scene, 'navy_lacquer_tile.webp'))).toBe(false);
    expect(readFileSync(join(story, 'components', 'stage', 'Lantern.tsx'), 'utf8')).not.toContain('navy_lacquer');
  });
});

describe('the face files', () => {
  it('ship trimmed: the mouth is 1.3 MB in the app and a few KB here', () => {
    // The page keeps calm, happy and curious and, for the two moments (lib/moments.ts), patient and searching:
    // still a small part of the app's 1.3 MB.
    expect(statSync(join(scene, 'face', 'guide-mouth.json')).size).toBeLessThan(60_000);
    expect(statSync(join(scene, 'face', 'guide-eyes.json')).size).toBeLessThan(60_000);
  });
});
