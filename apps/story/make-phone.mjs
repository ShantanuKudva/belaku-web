// Rebuilds public/scene/phone/*.webp, the pictures the phone after the map shows (#1391).
//
//   node apps/story/make-phone.mjs <folder>        run from the repository's root
//
// <folder> holds the PNGs: the four app screens captured on the simulator at three times scale, with ordinary names in
// place of the frames' brackets, the drawn Home Screen, and the trip outside the app in its two sizes. They are kept
// outside the repository, as the film's sources are (docs/adr/landing-and-waitlist.md section 11, "The phone (#1391)").
// phone.glb beside them is the reduced model, by MajdyModels, CC BY 4.0.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const from = process.argv[2];
if (!from) throw new Error('usage: node apps/story/make-phone.mjs <folder>');
const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public', 'scene', 'phone');
/** The display is at most about 720 device pixels wide on the page, so 900 leaves room for the turn. */
const WIDTH = 900;

for (const f of ['link', 'waiting', 'home-screen', 'friend', 'past-trips']) {
  const out = path.join(OUT, `${f}.webp`);
  await sharp(path.join(from, `${f}.png`)).resize({ width: WIDTH, kernel: 'lanczos3' }).webp({ quality: 84, effort: 6 }).toFile(out);
  console.log(f, (await fs.stat(out)).size);
}
for (const f of ['trip-short', 'trip-open']) {
  const out = path.join(OUT, `${f}.webp`);
  await sharp(path.join(from, `${f}.png`)).webp({ lossless: true, effort: 6 }).toFile(out);
  console.log(f, (await fs.stat(out)).size);
}
