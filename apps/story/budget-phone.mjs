// Measures the exported story page the way the low-end phone test measured oryzo.ai
// (docs/adr/landing-and-waitlist.md section 11, "The player"): a budget Android phone, 360 by 800 at
// DPR 2, processor at a sixth of its speed, slow 4G.
//
//   npx next build apps/story         build the static export first (from the repository's root)
//   node apps/story/budget-phone.mjs                  budget phone
//   node apps/story/budget-phone.mjs --throttle off   same phone, no throttling
//   node apps/story/budget-phone.mjs --weak           also report 3g and 2 GB, as a real budget phone does
//   node apps/story/budget-phone.mjs --shots <dir>    also screenshot beats 1, 2, c1 and c2 at 1440x900 and 390x844
//   node apps/story/budget-phone.mjs --url <url>      measure a running page instead of out/
//
// Needs Google Chrome installed (Playwright channel "chrome"). Prints one JSON report.
import fs from 'node:fs/promises';
import http from 'node:http';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const here = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(here, 'out');
const args = process.argv.slice(2);
const flag = (/** @type {string} */ n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const throttled = flag('--throttle') !== 'off';

/** The budget phone. CPU rate 6 and slow 4G are the settings the Oryzo test used. */
const CPU_RATE = 6;
const SLOW_4G = { latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 };
const UA = 'Mozilla/5.0 (Linux; Android 13; Redmi 12) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
/** Ticket budgets (#981): under 1 MB to a usable first beat, 14 MB for the page. */
const FIRST_BEAT_BYTES = 1_000_000;
const PAGE_BYTES = 14_000_000;

const TYPES = /** @type {Record<string, string>} */ ({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.txt': 'text/plain', '.webp': 'image/webp', '.woff2': 'font/woff2', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.mp4': 'video/mp4', '.spz': 'application/octet-stream',
});

/** A static server over out/, with text gzipped as a real host would do. */
function serve() {
  const server = http.createServer(async (req, res) => {
    try {
      const rel = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
      let file = path.join(OUT, path.normalize(rel === '/' ? '/index.html' : rel));
      if (!file.startsWith(OUT + path.sep)) throw new Error('outside root');
      const ext = path.extname(file);
      let body = await fs.readFile(file);
      /** @type {Record<string, string | number>} */
      const headers = { 'content-type': TYPES[ext] ?? 'application/octet-stream', 'cache-control': 'no-store', 'accept-ranges': 'bytes' };
      // A video element asks for ranges, and a host answers them with 206; a server that always sent the whole file would
      // count bytes Chrome never takes and hide how a clip is really fetched.
      const range = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ''));
      if (range && (range[1] || range[2])) {
        const start = range[1] ? Number(range[1]) : Math.max(0, body.length - Number(range[2]));
        const end = range[1] && range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
        if (start > end || start >= body.length) {
          res.writeHead(416, { 'content-range': `bytes */${body.length}` }).end();
          return;
        }
        headers['content-range'] = `bytes ${start}-${end}/${body.length}`;
        headers['content-length'] = end - start + 1;
        res.writeHead(206, headers).end(body.subarray(start, end + 1));
        return;
      }
      if (/\.(html|js|css|json|txt|svg)$/.test(ext) && /gzip/.test(String(req.headers['accept-encoding']))) {
        body = zlib.gzipSync(body);
        headers['content-encoding'] = 'gzip';
      }
      res.writeHead(200, headers).end(body);
    } catch {
      res.writeHead(404).end('not found');
    }
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, url: `http://127.0.0.1:${/** @type {any} */ (server.address()).port}/` })));
}

const own = flag('--url') ? null : /** @type {{ server: http.Server, url: string }} */ (await serve());
const url = flag('--url') ?? /** @type {{ url: string }} */ (own).url;

// WebGL needs a GPU backend that exists on the machine: Metal on a Mac, Direct3D on Windows, and on Linux the software one,
// which is slow, so a Linux run measures bytes and the page's behaviour and not the frame rate.
const GPU_FLAGS = /** @type {Record<string, string[]>} */ ({
  darwin: ['--use-angle=metal', '--ignore-gpu-blocklist', '--enable-gpu'],
  win32: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--enable-gpu'],
  linux: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'],
});
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: GPU_FLAGS[process.platform] ?? GPU_FLAGS.linux });
const ctx = await browser.newContext({ viewport: { width: 360, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: UA });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
if (throttled) {
  await cdp.send('Network.emulateNetworkConditions', { offline: false, ...SLOW_4G });
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: CPU_RATE });
}

let bytes = 0;
/** Requests that have started and not finished, by id, so the run can wait for what is still coming. */
const inFlight = /** @type {Map<string, string>} */ (new Map());
/** What each file cost, by name, so the clips can be counted on their own. */
const fetched = /** @type {Record<string, number>} */ ({});
// Only what goes over the network: a blob: or data: address is made in the page and never reports that it finished.
cdp.on('Network.requestWillBeSent', (e) => { if (/^https?:/.test(e.request.url)) inFlight.set(e.requestId, e.request.url); });
cdp.on('Network.loadingFinished', (e) => {
  bytes += e.encodedDataLength;
  const name = (inFlight.get(e.requestId) ?? '').split('/').pop() ?? '';
  fetched[name] = (fetched[name] ?? 0) + e.encodedDataLength;
  inFlight.delete(e.requestId);
});
cdp.on('Network.loadingFailed', (e) => { inFlight.delete(e.requestId); });
/**
 * Waits until nothing is in flight for a second. A total taken while a clip is still arriving is too small, which is how this
 * script passed a page that was not within its budget. Returns what was still coming when the time ran out.
 * @param {number} ms
 */
async function drained(ms) {
  const until = Date.now() + ms;
  let quietSince = Date.now();
  while (Date.now() < until) {
    if (inFlight.size > 0) quietSince = Date.now();
    else if (Date.now() - quietSince >= 1000) return [];
    await page.waitForTimeout(250);
  }
  return [...inFlight.values()].map((u) => u.split('/').pop() ?? u);
}

if (args.includes('--weak')) {
  // Headless Chrome reports neither value, so say what a budget phone on slow 4G says.
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'deviceMemory', { value: 2 });
    Object.defineProperty(navigator, 'connection', { value: { effectiveType: '3g', saveData: false } });
  });
}

await page.addInitScript(() => {
  // Everything that could move her place: any scroll position we did not ask for.
  const w = /** @type {any} */ (window);
  w.__jumps = [];
  w.__expect = 0;
  addEventListener('scroll', () => {
    if (Math.abs(scrollY - w.__expect) > 1) w.__jumps.push({ at: Math.round(w.__expect), got: Math.round(scrollY) });
  }, { passive: true });
});

const t0 = Date.now();
await page.goto(url, { waitUntil: 'commit' });
// The first beat is usable when its headline is drawn and its still has arrived.
await page.waitForFunction(() => {
  const img = /** @type {HTMLImageElement | null} */ (document.getElementById('first-still'));
  const h = document.querySelector('h1');
  return !!img && img.complete && img.naturalWidth > 0 && !!h && h.getBoundingClientRect().height > 0;
}, undefined, { timeout: 180000, polling: 'raf' });
const tFirstBeat = Date.now() - t0;
const bytesFirstBeat = bytes;

const mode = await page.evaluate(() => document.documentElement.dataset.mode);
/** @type {{ stageReady_ms: number | null, bytes: number | null }} */
const stage = { stageReady_ms: null, bytes: null };
if (mode === 'live') {
  try {
    await page.waitForFunction(() => document.documentElement.dataset.stage === 'ready', undefined, { timeout: 60000, polling: 250 });
    stage.stageReady_ms = Date.now() - t0;
    stage.bytes = bytes;
  } catch { /* the stage never came up: reported as null */ }
}

// Scroll in steps, forward then back, sampling frames while each step settles.
const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
const STEP = 600;
const SETTLE_MS = 700;
/** @type {{ y: number, fps: number, worst: number, beat: string | undefined }[]} */
const samples = [];
async function walk(/** @type {number} */ from, /** @type {number} */ to) {
  const dir = Math.sign(to - from);
  for (let y = from; dir > 0 ? y < to : y > to; y += dir * STEP) {
    const ny = Math.min(H, Math.max(0, y + dir * STEP));
    const r = await page.evaluate(async ({ ny, settle }) => {
      const w = /** @type {any} */ (window);
      w.__expect = ny;
      let frames = 0, worst = 0, last = performance.now();
      const start = last;
      scrollTo(0, ny);
      await new Promise((res) => {
        const f = (/** @type {number} */ t) => { frames++; worst = Math.max(worst, t - last); last = t; if (t - start < settle) requestAnimationFrame(f); else res(undefined); };
        requestAnimationFrame(f);
      });
      return { y: Math.round(scrollY), fps: Math.round(frames / (settle / 1000)), worst: Math.round(worst), beat: document.documentElement.dataset.beat };
    }, { ny, settle: SETTLE_MS });
    samples.push(r);
  }
}
await walk(0, H);
// Every clip has been asked for by now; let them arrive before the total is read.
const stillComing = await drained(240000);
await walk(H, 0);
stillComing.push(...(await drained(60000)));

const bytesTotal = bytes;
const clips = Object.entries(fetched).filter(([n]) => n.endsWith('.mp4'));
const jumps = await page.evaluate(() => /** @type {any} */ (window).__jumps);
const fps = samples.map((s) => s.fps).sort((a, b) => a - b);
const report = {
  profile: (args.includes('--weak') ? 'weak values reported; ' : '') + (throttled ? `budget phone: 360x800 DPR2, CPU x${CPU_RATE}, slow 4G` : 'same phone, no throttling'),
  mode,
  reason: await page.evaluate(() => document.documentElement.dataset.reason ?? null),
  tier: await page.evaluate(() => document.documentElement.dataset.tier ?? null),
  firstBeat: { usableAfter_ms: tFirstBeat, bytes: bytesFirstBeat, withinBudget: bytesFirstBeat < FIRST_BEAT_BYTES },
  stage,
  total: { bytes: bytesTotal, withinBudget: bytesTotal < PAGE_BYTES && stillComing.length === 0 },
  film: { clips: clips.length, bytes: clips.reduce((n, [, b]) => n + b, 0), files: Object.fromEntries(clips) },
  stillComing,
  scroll: { steps: samples.length, medianFps: fps[Math.floor(fps.length / 2)], minFps: fps[0], worstFrame_ms: Math.max(...samples.map((s) => s.worst)) },
  placeJumped: jumps.length > 0,
  jumps,
};
console.log(JSON.stringify(report, null, 2));

// Screenshots of beats 1, 2, c1 and c2 at desktop and phone size, from a fresh unthrottled page.
const shots = flag('--shots');
if (shots) {
  await fs.mkdir(shots, { recursive: true });
  for (const [name, vp] of [['1440x900', { width: 1440, height: 900 }], ['390x844', { width: 390, height: 844 }]]) {
    const c = await browser.newContext({ viewport: /** @type {{ width: number, height: number }} */ (vp), deviceScaleFactor: 1 });
    const p = await c.newPage();
    await p.goto(url, { waitUntil: 'load' });
    await p.waitForFunction(() => document.documentElement.dataset.stage === 'ready' || document.documentElement.dataset.mode === 'stills', undefined, { timeout: 30000 });
    const unit = await p.evaluate(() => /** @type {HTMLElement} */ (document.getElementById('unit')).offsetHeight);
    // Each beat's start in screens is the sum of the lengths before it, read from the page itself.
    const starts = await p.evaluate(() => {
      let at = 0;
      /** @type {Record<string, number>} */ const out = {};
      for (const s of document.querySelectorAll('#story .beat')) { out[/** @type {HTMLElement} */ (s).dataset.beat ?? ''] = at; at += Number(/** @type {HTMLElement} */ (s).dataset.screens); }
      return out;
    });
    for (const beat of ['1', '2', 'c1', 'c2']) {
      const start = starts[beat];
      await p.evaluate((y) => scrollTo(0, y), (start + 0.6) * unit);
      await p.waitForTimeout(1500);
      await p.screenshot({ path: path.join(shots, `beat-${beat}-${name}.png`) });
    }
    await c.close();
  }
}
await browser.close();
own?.server.close();
// A run that did not see the whole page arrive, or that fetched no clips on a live page, measured nothing.
if (report.placeJumped || stillComing.length > 0 || (mode === 'live' && clips.length === 0)) process.exitCode = 1;
