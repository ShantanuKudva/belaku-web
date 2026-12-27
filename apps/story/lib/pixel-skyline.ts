// The skyline (#1383): clip 3's last shot, the city's lights, turns into colour-cycled pixel art as the
// camera holds on it. docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-26: the skyline".
// The art and its cycles are the pixel table's format and rule (lib/pixel-table.ts); only the files and
// the timing are the skyline's own.
import { ease, fit } from './ease';
import { loadPixelArt, type PixelArt } from './pixel-table';

/** Per screen shape: 480 columns on a wide screen, 640 on a phone, made by pixel/make_skyline.py. */
export const skylineFiles = (shape: 'wide' | 'small') => {
  const dir = `/scene/pixel/skyline/${shape}`;
  return { art: `${dir}/art.png`, scene: `${dir}/scene.json`, first: `${dir}/first.png` };
};

/**
 * Clip 3's timing, in its own seconds (clip3-v2, 680 frames at 24 fps). The camera rises to the city by
 * about 25.6 s and keeps a slow push to the very last frame, which the art is made from. So the turn runs
 * over the clip's last two seconds and is all art exactly on that frame: nothing jumps. The rest of the
 * clip's pin, the art cycles.
 */
export const SKYLINE = { from: 26.3, to: 680 / 24, length: 680 / 24 };

/** Whether the art is drawn at this moment of the clip: from the hold on. Before it, the clip plays untouched. */
export const skylineShown = (clipTime: number) => clipTime >= SKYLINE.from;

/**
 * How far the photograph is left, on the pixel table's scale: levels + 0.75 is all photograph, 0 all
 * art. It is the table's reveal (revealAt) run backwards, eased the same way at both ends.
 */
export const skylineTurn = (clipTime: number, levels: number) => (1 - fit(clipTime, SKYLINE.from, SKYLINE.to, 0, 1, ease.io)) * (levels + 0.75);

/** One shape's art, or null if it does not arrive: the clip's own frame then stays. */
export const loadSkyline = (shape: 'wide' | 'small'): Promise<PixelArt | null> => loadPixelArt(shape, skylineFiles(shape));
