// Draws the picture a shared link shows (app/opengraph-image.jpg, 1200 by 630) from the page's own lantern and fonts.
// Next.js links it by its name. Its words are docs/page.md's. Kept under 300 KB, past which WhatsApp may leave it out.
// Run from the repository's root, with Chrome installed: node apps/story/make-card.mjs
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
/** @param {string} p @param {string} type */
const inline = async (p, type) => `data:${type};base64,${(await fs.readFile(path.join(here, 'public', p))).toString('base64')}`;

const html = `<!doctype html><meta charset="utf-8"><style>
@font-face { font-family: Mark; src: url(${await inline('fonts/InstrumentSerif.woff2', 'font/woff2')}); }
@font-face { font-family: Body; font-weight: 100 1000; src: url(${await inline('fonts/DMSans.woff2', 'font/woff2')}); }
body { margin: 0; width: 1200px; height: 630px; overflow: hidden; position: relative; background: radial-gradient(70% 110% at 77% 48%, #3a2c1c 0%, #151b2c 48%, #0b0f1a 100%); color: #fdf6e8; }
.words { position: absolute; left: 80px; top: 0; bottom: 0; width: 640px; display: flex; flex-direction: column; justify-content: center; }
b { font: 400 68px/1 Mark; margin-bottom: 34px; }
b sup { font: 500 20px/1 Body; vertical-align: 24px; margin-left: 3px; }
h1 { margin: 0; font: 800 92px/0.98 Body; letter-spacing: -0.045em; }
p { margin: 30px 0 0; font: 400 31px/1.35 Body; color: #d9d2c4; }
img { position: absolute; right: 30px; top: 50%; height: 560px; transform: translateY(-50%); }
</style><div class="words"><b>Belaku<sup>™</sup></b><h1>The whole way home.</h1><p>A commute safety app for Bengaluru.<br>Built for women. Open to everyone.</p></div>
<img src="${await inline('loader-happy.webp', 'image/webp')}">`;

const browser = await chromium.launch({ channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html);
await page.evaluate(() => document.fonts.ready);
await page.screenshot({ path: path.join(here, 'app', 'opengraph-image.jpg'), type: 'jpeg', quality: 88 });
await browser.close();
