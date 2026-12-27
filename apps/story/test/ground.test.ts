// The ground colours are screen colours (sRGB), as the sketch's #070605 is. Read as raw light they come out
// as a visible grey, and the unlit street shows as black holes in it.
import { Color, SRGBColorSpace } from 'three';
import { describe, expect, it } from 'vitest';
import { BEATS } from '../lib/beats';
import { groundAt } from '../lib/ground';
import { globalTime } from '../lib/scene';

const hex = (id: string) => `#${groundAt(globalTime(id, 0.5), new Color()).getHexString(SRGBColorSpace)}`;

describe('the ground colour on the screen', () => {
  it('is almost black through beats 1 to 3', () => {
    for (const id of ['1', '2', '3']) expect(hex(id)).toBe('#070605');
  });
  it('is dark everywhere, the end included: the cream of beat 14 went with the home beats', () => {
    for (const b of BEATS) expect(parseInt(hex(b.id).slice(5, 7), 16)).toBeLessThan(40);
  });
});
