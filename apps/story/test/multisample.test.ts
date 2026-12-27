import { describe, expect, it } from 'vitest';
import { MSAA_OFF_FROM, crossingLight, metroLight, multisampling } from '../lib/second';

describe('multisampling and the splat', () => {
  it('is on through the crossing on the high tier, and off where the splat draws', () => {
    for (const q of [0, 0.1, 0.3, 0.38]) expect(multisampling(true, q)).toBe(4);
    for (const q of [0.4, 0.5, 0.7, 1]) expect(multisampling(true, q)).toBe(0);
  });
  it('is never on where the tier has none', () => {
    for (const q of [0, 0.5, 1]) expect(multisampling(false, q)).toBe(0);
  });
  it('switches in the dark between the crossing and the metro, so rebuilding the buffers is never seen', () => {
    expect(crossingLight(MSAA_OFF_FROM)).toBe(0);
    expect(metroLight(MSAA_OFF_FROM)).toBe(0);
  });
});
