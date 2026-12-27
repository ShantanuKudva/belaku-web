// Builds the four filmed clips of beats C1 to C4 for the page (#1385; docs/adr/landing-and-waitlist.md section 11,
// "The player (#1385)"). The film cuts stay outside the repository, in the film folder (FILM_DIR, by default
// ~/Desktop/development/personal/belaku-film-work/ending). For each clip this writes, into public/scene/clips/:
//   c<n>.mp4, c<n>-s.mp4          the green plate, wide and the phone set (the middle 448 columns, 336 by 540), 24 fps, a keyframe every 6 frames
//   c<n>.webp, c<n>-s.webp        frame 0 of the preview, with its screen drawn in, shown until a frame of the video lands
//   c<n>-still.webp, -still-s     the stills layout's poster: one chosen shot with its screen drawn in
//   c<n>.json                     per frame, each screen's picture, rows and corners (lib/film.ts FilmData)
//   ui/<name>.webp                the screens, at half the screenshot's size
// ffmpeg must be on the path. Run with `node apps/story/make-clips.mjs` from the repository's root, or name the clips to build: `... c4`.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { fillReflections, overScreen } from './film-mend.mjs';
import { MARGIN, keyed } from './lib/film-key.ts';

const here = path.dirname(fileURLToPath(import.meta.url));
const FILM = process.env.FILM_DIR ?? path.join(os.homedir(), 'Desktop/development/personal/belaku-film-work/ending');
const OUT = path.join(here, 'public/scene/clips');

/** Kept in step with FILM_CROP and FILM_PHONE_SIZE in lib/film.ts (test/film.test.ts reads the files these make). */
const PHONE_X = 416;
const PHONE_W = 448;
const PHONE_OUT = [336, 540];
/** A keyframe every 6 frames: a seek decodes at most five before the one asked for, at less than half the weight of one on every frame. */
const KEYINT = 6;
/** The green must survive compression for the page's key, so the wide set is a little finer than the phone set. */
const CRF_WIDE = 26;
const CRF_PHONE = 30;
/** The screens at half the 1179 by 2556 screenshot: still sharper than any glass in the clips, which is at most about 200 px wide. */
const UI_WIDTH = 590;

/** The current cuts. `ui` is the folder the shot configs read their screens from; `still` is the shot whose poster the stills layout shows. `mend` names the shots with a finger reflected in the glass (film-mend.mjs). */
const CLIPS = [
  { id: 'c1', dir: 'clip13-lane/cut1', name: 'clip1-v1', ui: 'clip13-lane/cut1/ui', still: 'c1-2' },
  { id: 'c2', dir: 'clip2-lane/cut/v3.6', name: 'clip2-v3.6', ui: 'clip2-lane/cut/ui', still: 'shot4' },
  { id: 'c3', dir: 'clip13-lane/cut34', name: 'clip3-v3', ui: 'clip13-lane/cut34/ui', still: 'c3-2' },
  { id: 'c4', dir: 'clip13-lane/cut34', name: 'clip4-v2', ui: 'clip13-lane/cut34/ui', still: 'c4-2', mend: ['c4-1'] },
];

/** @param {string[]} args */
const ff = (args) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...args], { maxBuffer: 256 * 1024 * 1024 });
/** @param {string} src @param {string} dst @param {string | null} vf @param {number} crf */
const encode = (src, dst, vf, crf) =>
  ff(['-i', src, ...(vf ? ['-vf', vf] : []), '-r', '24', '-c:v', 'libx264', '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-crf', String(crf), '-x264-params', `keyint=${KEYINT}:min-keyint=${KEYINT}:scenecut=0`, '-an', '-movflags', '+faststart', dst]);
/** @param {string} src */
const frame0 = (src) => ff(['-i', src, '-vf', 'select=eq(n\\,0)', '-vframes', '1', '-f', 'image2pipe', '-vcodec', 'png', '-']);
/** @param {string | Buffer} img */
const phoneCut = (img) => sharp(img).extract({ left: PHONE_X, top: 0, width: PHONE_W, height: 720 }).resize(PHONE_OUT[0], PHONE_OUT[1], { kernel: 'lanczos3' });
const UI = { width: 1179, height: 2556, radius: 0.14 };
const [W, H] = [1280, 720];
/**
 * Writes a copy of the green plate with the reflections of some of its frames filled.
 * @param {string} src @param {string} dst @param {number[][][]} frames @param {(f: number) => boolean} mends
 */
async function mendPlate(src, dst, frames, mends) {
  const raw = ['-f', 'rawvideo', '-pix_fmt', 'rgb24'];
  const from = spawn('ffmpeg', ['-v', 'error', '-i', src, ...raw, '-'], { stdio: ['ignore', 'pipe', 'inherit'] });
  const to = spawn('ffmpeg', ['-v', 'error', '-y', ...raw, '-s', `${W}x${H}`, '-r', '24', '-i', '-', '-c:v', 'libx264', '-crf', '6', '-preset', 'fast', '-pix_fmt', 'yuv420p', dst], { stdio: ['pipe', 'inherit', 'inherit'] });
  const size = W * H * 3;
  let rest = Buffer.alloc(0);
  let f = 0;
  for await (const chunk of from.stdout) {
    rest = Buffer.concat([rest, chunk]);
    while (rest.length >= size) {
      const frame = Buffer.from(rest.subarray(0, size));
      rest = rest.subarray(size);
      if (mends(f)) for (const s of frames[f]) fillReflections(frame, W, H, s, UI);
      if (!to.stdin.write(frame)) await once(to.stdin, 'drain');
      f++;
    }
  }
  to.stdin.end();
  await once(to, 'close');
  if (f !== frames.length) throw new Error(`${src}: ${f} frames, the cut has ${frames.length}`);
}
/**
 * Frame 0 of a plate with its screens drawn as the page draws them.
 * @param {string} plate @param {number[][]} screens @param {string[]} images
 */
async function drawFrame0(plate, screens, images) {
  const rgb = await sharp(frame0(plate)).removeAlpha().raw().toBuffer();
  for (const s of screens) {
    if (s[0] < 0) continue;
    const glass = Math.hypot((s[5] - s[3]) * W, (s[6] - s[4]) * H);
    // Shrunk first, as the page's mipmaps do.
    const w = Math.min(UI_WIDTH, Math.round(glass * 1.5));
    const ui = await sharp(path.join(here, 'public', images[s[0]])).resize(w).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    overScreen(W, H, s, UI, (i, x, y, out) => {
      if (out > UI.width * MARGIN) return;
      const u = Math.min(ui.info.width - 1, Math.max(0, Math.floor((x / UI.width) * ui.info.width)));
      const v = Math.min(ui.info.height - 1, Math.max(0, Math.floor((y / UI.height) * ui.info.height)));
      const at = (v * ui.info.width + u) * 3;
      /** @param {Uint8Array} d @param {number} p @param {number} k @returns {[number, number, number]} */
      const read = (d, p, k) => [(d[p] / 255) * k, (d[p + 1] / 255) * k, (d[p + 2] / 255) * k];
      keyed(read(rgb, i * 3, 1), read(ui.data, at, 0.85)).forEach((c, j) => { rgb[i * 3 + j] = Math.round(Math.min(1, c) * 255); });
    });
  }
  return sharp(rgb, { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
}
/** @param {number} v */
const r5 = (v) => Math.round(v * 1e5) / 1e5;

fs.mkdirSync(path.join(OUT, 'ui'), { recursive: true });

const asked = process.argv.slice(2);
for (const c of CLIPS) {
  if (asked.length && !asked.includes(c.id)) continue;
  const base = path.join(FILM, c.dir);
  const manifest = JSON.parse(fs.readFileSync(path.join(base, `${c.name}.json`), 'utf8'));
  let green = path.join(base, `${c.name}-green.mp4`);
  const preview = path.join(base, `${c.name}-preview.mp4`);
  /** @type {{ shot: string, start_s: number, frames: number, screen?: string | null, screens?: string[], poster?: string }[]} */
  const shots = manifest.shots;
  const total = shots.reduce((n, s) => n + s.frames, 0);

  // The screens, frame by frame, from each shot's corner files.
  /** @type {string[]} */
  const images = [];
  /** @param {string} name */
  const imageOf = async (name) => {
    const at = images.indexOf(`/scene/clips/ui/${name.replace(/\.png$/, '.webp')}`);
    if (at >= 0) return at;
    const dst = path.join(OUT, 'ui', name.replace(/\.png$/, '.webp'));
    await sharp(path.join(FILM, c.ui, name)).resize(UI_WIDTH).webp({ quality: 88 }).toFile(dst);
    images.push(`/scene/clips/ui/${path.basename(dst)}`);
    return images.length - 1;
  };
  /** @type {number[][][]} */
  const frames = Array.from({ length: total }, () => []);
  for (const shot of shots) {
    const first = Math.round(shot.start_s * 24);
    const files = shot.screens ?? (shot.screen ? [shot.screen] : []);
    for (const file of files) {
      /** @type {{ corners: (number[] | null)[], ui_rows_shown?: number[], lit_from_s?: number | null, ui: { from_s: number, image: string }[] }} */
      const s = JSON.parse(fs.readFileSync(path.join(base, file), 'utf8'));
      if (s.corners.length !== shot.frames) throw new Error(`${file}: ${s.corners.length} frames, the cut has ${shot.frames}`);
      const rows = s.ui_rows_shown ?? [0, 2556];
      /** @type {[number, number][]} */
      const ui = [];
      for (const u of s.ui) ui.push([u.from_s, await imageOf(u.image)]);
      s.corners.forEach((q, f) => {
        if (!q) return;
        const sec = f / 24;
        const lit = s.lit_from_s === undefined || s.lit_from_s === null || sec >= s.lit_from_s;
        const pick = ui.filter(([from]) => from <= sec + 1e-6).at(-1);
        frames[first + f].push([lit && pick ? pick[1] : -1, rows[0], rows[1], ...q.map(r5)]);
      });
    }
  }
  fs.writeFileSync(path.join(OUT, `${c.id}.json`), JSON.stringify({ fps: 24, frames, images, ui: UI }));

  /** @type {string | null} */
  let mended = null;
  if (c.mend) {
    const spans = shots.filter((s) => c.mend?.includes(s.shot)).map((s) => [Math.round(s.start_s * 24), Math.round(s.start_s * 24) + s.frames]);
    mended = path.join(os.tmpdir(), `${c.name}-mended.mp4`);
    await mendPlate(green, mended, frames, (f) => spans.some(([a, b]) => f >= a && f < b));
    green = mended;
  }

  encode(green, path.join(OUT, `${c.id}.mp4`), null, CRF_WIDE);
  encode(green, path.join(OUT, `${c.id}-s.mp4`), `crop=${PHONE_W}:720:${PHONE_X}:0,scale=${PHONE_OUT[0]}:${PHONE_OUT[1]}:flags=lanczos`, CRF_PHONE);

  const p0 = mended ? await drawFrame0(green, frames[0], images) : frame0(preview);
  await sharp(p0).webp({ quality: 80 }).toFile(path.join(OUT, `${c.id}.webp`));
  await phoneCut(p0).webp({ quality: 80 }).toFile(path.join(OUT, `${c.id}-s.webp`));
  const still = shots.find((s) => s.shot === c.still);
  if (!still?.poster) throw new Error(`${c.id}: no poster for ${c.still}`);
  const poster = path.join(base, still.poster);
  await sharp(poster).webp({ quality: 82 }).toFile(path.join(OUT, `${c.id}-still.webp`));
  await phoneCut(poster).webp({ quality: 82 }).toFile(path.join(OUT, `${c.id}-still-s.webp`));
  if (mended) fs.rmSync(mended);
  console.log(c.id, total, 'frames', images.length, 'screens');
}
