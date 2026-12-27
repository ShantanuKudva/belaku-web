// Writes the page's icons from the lantern pictures in public/: app/favicon.ico and app/icon.png for the browser tab,
// and app/apple-icon.png for a phone's home screen. Next.js links them by their names.
// Run from the repository's root: node apps/story/make-icons.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const here = path.dirname(fileURLToPath(import.meta.url));
/** @param {...string} p */
const file = (...p) => path.join(here, ...p);
const clear = { r: 0, g: 0, b: 0, alpha: 0 };

/** The lit lantern, trimmed to its edges so it fills a small square. */
const lantern = await sharp(file('public', 'loader-lit.webp')).trim().png().toBuffer();
/** @param {number} size */
const tab = (size) => sharp(lantern).resize(size, size, { fit: 'contain', background: clear }).png().toBuffer();

await fs.writeFile(file('app', 'icon.png'), await tab(192));

// An .ico file is a list of pictures: a 6 byte header, 16 bytes about each, then the PNGs themselves.
const sizes = [16, 32, 48];
const pngs = await Promise.all(sizes.map(tab));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(1, 2);
head.writeUInt16LE(sizes.length, 4);
let at = head.length;
sizes.forEach((s, i) => {
  const o = 6 + 16 * i;
  head.writeUInt8(s, o);
  head.writeUInt8(s, o + 1);
  head.writeUInt16LE(1, o + 4);
  head.writeUInt16LE(32, o + 6);
  head.writeUInt32LE(pngs[i].length, o + 8);
  head.writeUInt32LE(at, o + 12);
  at += pngs[i].length;
});
await fs.writeFile(file('app', 'favicon.ico'), Buffer.concat([head, ...pngs]));

// A home screen icon has no clear parts: the smiling lantern and its glow on the page's night blue. The phone rounds it.
const SIZE = 180;
const happy = await sharp(file('public', 'loader-happy.webp')).resize({ width: 236 }).png().toBuffer({ resolveWithObject: true });
const cut = await sharp(happy.data).extract({ left: (happy.info.width - SIZE) >> 1, top: (happy.info.height - SIZE) >> 1, width: SIZE, height: SIZE }).toBuffer();
await sharp({ create: { width: SIZE, height: SIZE, channels: 3, background: '#0b0f1a' } }).composite([{ input: cut }]).png().toFile(file('app', 'apple-icon.png'));
