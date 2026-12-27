// The colour behind the sets, as three.js needs it.
import { SRGBColorSpace, type Color } from 'three';
import { sampleScene } from './scene';

/** Writes the ground colour at time `t` into `out`. The track's numbers are screen colours, so they are read as sRGB. */
export function groundAt(t: number, out: Color): Color {
  return out.setRGB(...sampleScene(t).bg, SRGBColorSpace);
}
