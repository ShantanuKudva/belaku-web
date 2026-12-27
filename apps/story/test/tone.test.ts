import { describe, expect, it } from 'vitest';
import { neutral, undoNeutral } from '../lib/tone';

describe('undoing the neutral tone mapping on the still', () => {
  it('gives back the photograph after the tone mapping, across the colours it holds', () => {
    for (const r of [0.002, 0.03, 0.1, 0.3, 0.6, 0.85])
      for (const g of [0.004, 0.05, 0.2, 0.5, 0.8])
        for (const b of [0.001, 0.02, 0.15, 0.45, 0.7]) {
          const back = neutral(undoNeutral([r, g, b]));
          // Within a hair: one level of 255 in linear light near the top.
          back.forEach((v, i) => expect(Math.abs(v - [r, g, b][i])).toBeLessThan(0.012));
        }
  });
  it('matches three.js for the curve it undoes', () => {
    // NeutralToneMapping subtracts 0.04 once the darkest channel is past 0.08.
    expect(neutral([0.5, 0.4, 0.3])[0]).toBeCloseTo(0.46, 6);
  });
});
