// The skyline's art as the stage shows it (#1390): through the grade's vignette (components/stage/GradeEffect.ts)
// and the neutral tone mapping (lib/tone.ts). The map ending draws its first picture with it, so the change from the 3D
// canvas to its own is not seen. The bloom and the moving grain are left out: neither shows on this picture.
import { clamp } from './ease';
import { lightAt } from './demo';
import { neutral } from './tone';

const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const display = (v: number) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

/** `seen` is the share of the picture inside the window on each axis: the vignette belongs to the window, not the picture. */
export function asOnStage(picture: Uint8ClampedArray, width: number, height: number, seen: readonly [number, number]): Uint8ClampedArray {
  const out = new Uint8ClampedArray(picture.length);
  const amount = lightAt(1).vignette;
  const table = Array.from({ length: 256 }, (_, v) => linear(v / 255));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const d = Math.hypot(((x + 0.5) / width - 0.5) / seen[0], ((y + 0.5) / height - 0.5) / seen[1]);
      const k = clamp((0.85 - d) / 0.65, 0, 1);
      const shade = 1 - amount + amount * k * k * (3 - 2 * k);
      const c = neutral([0, 1, 2].map((j) => table[picture[i + j]] * shade) as [number, number, number]);
      for (let j = 0; j < 3; j++) out[i + j] = 255 * display(clamp(c[j], 0, 1));
      out[i + 3] = 255;
    }
  return out;
}
