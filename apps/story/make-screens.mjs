// Rebuilds public/screens/*.webp from the iPhone captures in docs/wireframes/iphone (#919).
//
//   node apps/story/make-screens.mjs        run from the repository's root
//
// A screen with a capture is scaled to the phone model's 1179 by 2556 and written as WebP. A screen
// without one (not approved in docs/wireframes/LOCKED.md) is drawn as a plain outline with its name.
// The captures are 390 by 848, so a still is the capture enlarged about three times; recapture on the
// Mac at three times scale to sharpen them and point `capture` at the new files.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { HEIGHT, SCREENS, WIDTH } from './screens.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const CAPTURES = path.join(process.env.BELAKU_REPO ?? path.join(here, '..', '..', '..', 'belaku'), 'docs', 'wireframes', 'iphone');
const OUT = path.join(here, 'public', 'screens');

/** @param {string} s */
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/'/g, '&#39;');

/** A cream sheet with a rounded outline and the screen's name, the colours of the app's own panels. */
function outline(/** @type {string} */ name) {
  const m = 90;
  return Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">` +
      `<rect width="${WIDTH}" height="${HEIGHT}" fill="#f4f0ea"/>` +
      `<rect x="${m}" y="${m}" width="${WIDTH - 2 * m}" height="${HEIGHT - 2 * m}" rx="90" fill="none" stroke="#8a8378" stroke-width="9"/>` +
      `<text x="${WIDTH / 2}" y="${HEIGHT / 2}" text-anchor="middle" font-family="DejaVu Sans, Helvetica, Arial, sans-serif" font-size="110" font-weight="700" fill="#2a2622">${esc(name)}</text>` +
      `</svg>`,
  );
}

await fs.mkdir(OUT, { recursive: true });
for (const s of SCREENS) {
  const input = s.capture ? path.join(CAPTURES, s.capture) : outline(s.name);
  const img = s.capture ? sharp(input).resize(WIDTH, HEIGHT, { fit: 'cover', kernel: 'lanczos3' }) : sharp(input);
  const file = path.join(OUT, `${s.key}.webp`);
  await img.webp({ quality: 80, effort: 6 }).toFile(file);
  console.log(`${s.key}\t${s.capture ?? 'outline'}\t${(await fs.stat(file)).size}`);
}
