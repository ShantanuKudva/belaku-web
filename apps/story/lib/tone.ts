// The page draws through three.js's neutral tone mapping, which subtracts a little light from every
// colour and rounds off the brightest. Beat 1's still sits under the canvas untouched, so on the first
// frame the table undoes that curve exactly and the canvas fades in over the still unseen. The curve is
// three.js's NeutralToneMapping (Khronos PBR Neutral); the inverse here is exact.

type RGB = readonly [number, number, number];

const START = 0.8 - 0.04;
const DESATURATION = 0.15;
const D = 1 - START;

/** three.js's NeutralToneMapping, at exposure 1, in linear light. */
export function neutral([r, g, b]: RGB): [number, number, number] {
  const x = Math.min(r, g, b);
  const offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
  let c = [r - offset, g - offset, b - offset];
  const peak = Math.max(...c);
  if (peak < START) return c as [number, number, number];
  const newPeak = 1 - (D * D) / (peak + D - START);
  c = c.map((v) => (v * newPeak) / peak);
  const k = 1 - 1 / (DESATURATION * (peak - newPeak) + 1);
  return c.map((v) => v + (newPeak - v) * k) as [number, number, number];
}

/** The colour that `neutral` turns into `y`. */
export function undoNeutral(y: RGB): [number, number, number] {
  let c = [...y];
  const newPeak = Math.min(Math.max(...c), 0.999);
  if (newPeak >= START) {
    // The brightest channel after the curve is the new peak, so the old peak and the mix follow from it.
    const peak = START - D + (D * D) / (1 - newPeak);
    const k = 1 - 1 / (DESATURATION * (peak - newPeak) + 1);
    c = c.map((v) => ((v - k * newPeak) / (1 - k)) * (peak / newPeak));
  }
  const m = Math.max(0, Math.min(...c));
  const offset = m >= 0.04 ? 0.04 : Math.sqrt(m / 6.25) - m;
  return c.map((v) => v + offset) as [number, number, number];
}

/** The same inverse in GLSL, for a material's fragment shader. */
export const UNDO_NEUTRAL_GLSL = /* glsl */ `
vec3 undoNeutral(vec3 c) {
  const float S = 0.8 - 0.04;
  const float D = 1.0 - S;
  float newPeak = min(max(c.r, max(c.g, c.b)), 0.999);
  if (newPeak >= S) {
    float peak = S - D + D * D / (1.0 - newPeak);
    float k = 1.0 - 1.0 / (0.15 * (peak - newPeak) + 1.0);
    c = (c - k * newPeak) / (1.0 - k) * (peak / newPeak);
  }
  float m = max(0.0, min(c.r, min(c.g, c.b)));
  float offset = m >= 0.04 ? 0.04 : sqrt(m / 6.25) - m;
  return c + offset;
}`;
