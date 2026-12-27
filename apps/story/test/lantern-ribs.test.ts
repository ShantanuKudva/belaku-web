// The paper's rib and seam map (#1061): drawn from the mesh's own numbers, with lines at rib_v_positions()
// and 8 seams, none across the face.
import { existsSync, statSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { FACE_HALF_WIDTH } from '../lib/lantern-face';
import { lanternNumbers } from '../lantern-numbers.mjs';
import { FRONT_U, RIBS_HEIGHT, RIBS_WIDTH, ribsMap, seamUs } from '../ribs-map.mjs';

const file = join(__dirname, '..', 'public', 'scene', 'paper_ribs.webp');
const nums = lanternNumbers();

/** The shipped map's brightness, one byte per pixel, rows top to bottom. */
async function shipped() {
  const { data, info } = await sharp(file).greyscale().raw().toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
}
const colMean = (m: { data: Buffer; w: number; h: number }, x: number) => {
  let s = 0;
  for (let y = 0; y < m.h; y++) s += m.data[y * m.w + x];
  return s / m.h;
};
const rowMean = (m: { data: Buffer; w: number; h: number }, y: number) => {
  let s = 0;
  for (let x = 0; x < m.w; x++) s += m.data[y * m.w + x];
  return s / m.w;
};

describe('the numbers', () => {
  it('are the mesh script\'s: 16 ribs, 8 panels, a rib centre per rib, bottom to top', () => {
    expect(nums.ribs).toBe(16);
    expect(nums.panels).toBe(8);
    expect(nums.ribV).toHaveLength(16);
    expect([...nums.ribV].sort((a, b) => a - b)).toEqual(nums.ribV);
    expect(nums.ribV[0]).toBeGreaterThan(0);
    expect(nums.ribV[15]).toBeLessThan(1);
  });
});

describe('the shipped map', () => {
  it('is small: 1024 by 512 at most', async () => {
    expect(existsSync(file)).toBe(true);
    const m = await shipped();
    expect(m.w).toBeLessThanOrEqual(1024);
    expect(m.h).toBeLessThanOrEqual(512);
    expect(statSync(file).size).toBeLessThan(40_000);
  });
  it('has a darker line at every rib, and white between', async () => {
    const m = await shipped();
    const white = rowMean(m, Math.round((1 - (nums.ribV[7] + nums.ribV[8]) / 2) * m.h));
    expect(white).toBeGreaterThan(250);
    for (const v of nums.ribV) {
      const row = Math.min(m.h - 1, Math.floor((1 - v) * m.h));
      expect(rowMean(m, row)).toBeLessThan(white - 40);
    }
  });
  it('has 8 seams, softer than the ribs, and white between them', async () => {
    const m = await shipped();
    const dark: number[] = [];
    for (let x = 1; x < m.w - 1; x++) {
      const c = colMean(m, x);
      if (c < colMean(m, x - 1) && c <= colMean(m, x + 1) && c < 235) dark.push(x);
    }
    // a seam is one dip; ribs cross every column equally so they do not add dips
    expect(dark).toHaveLength(8);
    dark.forEach((x, i) => expect(Math.abs((x + 0.5) / m.w - seamUs(8)[i])).toBeLessThan(2 / m.w));
  });
  it('is what the build step draws from those numbers', async () => {
    const m = await shipped();
    const drawn = ribsMap({ ribV: nums.ribV, panels: nums.panels });
    expect(m.w * m.h).toBe(drawn.length);
    let worst = 0;
    for (let i = 0; i < drawn.length; i++) worst = Math.max(worst, Math.abs(drawn[i] - m.data[i]));
    // webp is lossy, so a few levels of difference are allowed
    expect(worst).toBeLessThan(24);
  });
});

describe('the seams and the face', () => {
  it('leaves the face clear: no seam is within its reach of the front, on either side', () => {
    for (const u of seamUs(nums.panels)) {
      const angle = Math.abs(((u - FRONT_U + 1.5) % 1) - 0.5) * 2 * Math.PI;
      // the seam's distance across the front, in globe radii, is sin of its angle from the front
      expect(Math.sin(angle)).toBeGreaterThan(FACE_HALF_WIDTH);
    }
  });
  it('puts seams half a panel either side of the front, 22.5 degrees', () => {
    const near = seamUs(8).filter((u) => Math.abs(u - FRONT_U) < 0.1);
    expect(near).toHaveLength(2);
    expect(near[1] - near[0]).toBeCloseTo(0.125, 10);
    expect((near[0] + near[1]) / 2).toBeCloseTo(FRONT_U, 10);
  });
  it('covers the whole width of the picture', () => {
    expect(RIBS_WIDTH).toBe(1024);
    expect(RIBS_HEIGHT).toBe(512);
  });
});
