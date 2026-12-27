// The face on the globe (#1061): where it sits, which section of the app's files each expression
// plays, and what happens when the files do not load.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Texture } from 'three';
import { FACE_RISE, FACE_SCALE, FRAME, faceUv, frameAt, loadFace, markersOf, sectionFor } from '../lib/lantern-face';
import { createPaper, patchPaperShader } from '../lib/lantern-paper';

const face = (part: string) => markersOf(JSON.parse(readFileSync(join(__dirname, '..', 'public', 'scene', 'face', `guide-${part}.json`), 'utf8')).markers);
const eyes = face('eyes');
const mouth = face('mouth');

describe('the face on the globe', () => {
  it('is centred on the globe at (220, 246) with a radius of 99.7 in the app frame', () => {
    expect([FRAME.cx, FRAME.cy, FRAME.r]).toEqual([220, 246, 99.7]);
  });
  it('is drawn 1.28 times the app size, with a small rise', () => {
    expect(FACE_SCALE).toBe(1.28);
    expect(FACE_RISE).toBe(0.015);
  });
  it('puts the front centre at the middle of the face canvas, a little up', () => {
    expect(faceUv(0, 0)).toEqual([0.5, 0.5 + FACE_RISE]);
  });
  it('reads the canvas edge at 1.28 globe radii', () => {
    expect(faceUv(1.28, 0)[0]).toBeCloseTo(1, 10);
    expect(faceUv(0, -1.28)[1] - FACE_RISE).toBeCloseTo(0, 10);
  });
  it('is read by the shader with the same sum, on the front (+Z) only, as soft ink', () => {
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <map_fragment>\n#include <emissivemap_fragment>' };
    const inputs = { face: { value: new Texture() }, ribs: { value: new Texture() }, ink: { value: 1 } };
    patchPaperShader(shader, inputs);
    expect(shader.uniforms).toHaveProperty('uFace', inputs.face);
    expect(shader.fragmentShader).toContain('step(0.0, vObj.z)');
    expect(shader.fragmentShader).toContain('p * 0.5 / FACE_SCALE + vec2(0.5, 0.5 + FACE_RISE)');
    expect(shader.fragmentShader).toContain('#define FACE_SCALE 1.28');
    expect(shader.fragmentShader).toContain('#define FACE_RISE 0.015');
    // Soft: the ink is also read a hair to each side.
    expect(shader.fragmentShader.match(/faceInk\(vObj\.xy/g)?.length).toBe(5);
    // The ink darkens the paper's glow as well as its colour.
    expect(shader.fragmentShader).toContain('(1.0 - ink * 0.93)');
  });
  it('starts as clear ink, so a face that has not loaded draws nothing', () => {
    const { inputs } = createPaper(new Texture(), new Texture());
    expect((inputs.face.value as { isDataTexture?: boolean }).isDataTexture).toBe(true);
  });
});

describe('the sections the page plays', () => {
  it('uses the body-still section where the file has one, else the section itself', () => {
    expect(sectionFor(eyes, 'happy')).toBe('happy.still');
    expect(sectionFor(mouth, 'happy')).toBe('happy.still');
    expect(sectionFor(eyes, 'calm')).toBe('calm');
    expect(sectionFor(mouth, 'curious')).toBe('curious');
  });
  it('plays the run, then its loop', () => {
    const [tm, dr] = eyes['calm'];
    const [lm, ld] = eyes['calm.loop'];
    expect(frameAt(eyes, 'calm', 0)).toBe(tm);
    expect(frameAt(eyes, 'calm', 1000)).toBe(tm + 60);
    expect(frameAt(eyes, 'calm', (dr / 60) * 1000)).toBe(lm);
    expect(frameAt(eyes, 'calm', ((dr + ld) / 60) * 1000)).toBe(lm);
  });
  it('only asks for whole frames, so two reads in one frame are one face', () => {
    expect(Number.isInteger(frameAt(eyes, 'curious', 123.4))).toBe(true);
    expect(frameAt(eyes, 'curious', 100)).toBe(frameAt(eyes, 'curious', 101));
  });
});

describe('when the face does not load', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('gives no face, and does not throw, so the lantern still draws', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
    vi.stubGlobal('document', { createElement: () => ({ style: {}, querySelector: () => null }), body: { append: () => {} } });
    await expect(loadFace()).resolves.toBeNull();
  });
  it('gives no face when the network fails', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('offline'); }));
    await expect(loadFace()).resolves.toBeNull();
  });
});

describe('the stage chunk loads the face, nothing earlier does', () => {
  const read = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');
  it('imports lottie-web only with a dynamic import in lib/lantern-face.ts', () => {
    expect(read('lib', 'lantern-face.ts')).toMatch(/await import\('lottie-web\//);
    expect(read('lib', 'lantern-face.ts')).not.toMatch(/^import .*lottie-web/m);
  });
  it('is imported by nothing the first beat loads', () => {
    for (const f of ['components/Page.tsx', 'components/StageHost.tsx', 'components/Header.tsx', 'components/Driver.tsx', 'app/page.tsx', 'app/layout.tsx']) {
      expect(read(...f.split('/'))).not.toMatch(/lantern-face|lottie/);
    }
  });
});

describe('the face sections the page keeps', () => {
  it('keeps the patient and searching faces the two moments wear, still versions', async () => {
    const { KEPT_SECTIONS } = await import('../face-trim.mjs');
    for (const s of ['patient.still', 'searching.still']) expect(KEPT_SECTIONS).toContain(s);
  });
});
