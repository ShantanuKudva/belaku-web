// The lantern paper's rib and seam map: a small greyscale picture, white where the light passes and
// darker where a rib or a panel seam blocks it. It is drawn from numbers, never copied by hand.
// Rows run top to bottom, so V (0 at the paper's bottom edge, 1 at its top) is row = (1 - v) * height.
// U runs round the globe, and the mesh's front (+Z) is at U 0.75.

export const RIBS_WIDTH = 1024;
export const RIBS_HEIGHT = 512;
/** U of the mesh's front. The seams sit half a panel either side of it, so none runs down the face's middle. */
export const FRONT_U = 0.75;
/** How dark, and how wide in pixels (the gaussian's sigma), a rib line and a seam line are. A seam is the softer of the two. */
export const RIB_LINE = { depth: 0.42, sigma: 1.2 };
export const SEAM_LINE = { depth: 0.2, sigma: 2.2 };

/** U of each seam, ascending: half a panel from the front, then every panel round. */
export function seamUs(/** @type {number} */ panels) {
  const out = [];
  for (let k = 0; k < panels; k++) out.push((((FRONT_U + (k + 0.5) / panels) % 1) + 1) % 1);
  return out.sort((a, b) => a - b);
}

/**
 * The map's brightness, one byte per pixel.
 * @param {{ ribV: number[], panels: number, width?: number, height?: number }} spec
 */
export function ribsMap({ ribV, panels, width = RIBS_WIDTH, height = RIBS_HEIGHT }) {
  const out = new Uint8Array(width * height).fill(255);
  const seams = seamUs(panels).map((u) => u * width);
  const rows = ribV.map((v) => (1 - v) * height);
  // A line is a gaussian of the distance to it. Seams wrap round the edge of the picture.
  const dip = (/** @type {number} */ d, /** @type {{ depth: number, sigma: number }} */ l) => l.depth * Math.exp(-(d * d) / (2 * l.sigma * l.sigma));
  for (let y = 0; y < height; y++) {
    let r = 0;
    for (const row of rows) r = Math.max(r, dip(y + 0.5 - row, RIB_LINE));
    for (let x = 0; x < width; x++) {
      let s = 0;
      for (const u of seams) {
        const d = Math.min(Math.abs(x + 0.5 - u), width - Math.abs(x + 0.5 - u));
        s = Math.max(s, dip(d, SEAM_LINE));
      }
      out[y * width + x] = Math.round(255 * (1 - Math.max(r, s)));
    }
  }
  return out;
}
