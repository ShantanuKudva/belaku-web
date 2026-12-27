// A real browser over the page's own markup and stylesheet, for the tests that must hold what a visitor sees and not what the CSS says
// (the computed style, the place a box lands). The page is rendered to static markup, so no script of the page runs: that is what a visitor
// with scripts off gets, and the tests set the attributes the head script and the driver would set on <html> themselves. It needs Google
// Chrome, which the budget script needs too; where there is none, the tests that use this are skipped.
import { existsSync, readFileSync } from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { chromium, type Page as BrowserPage } from 'playwright';
import { renderToStaticMarkup } from 'react-dom/server';
import { Page } from '../components/Page';

const root = path.join(__dirname, '..');
const CHROMES = ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'];
export const haveChrome = CHROMES.some((p) => existsSync(p));

const TYPES: Record<string, string> = { '.woff2': 'font/woff2', '.webp': 'image/webp', '.mp4': 'video/mp4' };

export type OpenOptions = { width: number; height: number; html?: Record<string, string>; reducedMotion?: boolean };

/** Opens the page in Chrome at a size, with these attributes on <html>, and hands the browser page to `fn`. */
export async function withPage<T>(opts: OpenOptions, fn: (page: BrowserPage) => Promise<T>): Promise<T> {
  const css = readFileSync(path.join(root, 'app', 'globals.css'), 'utf8');
  const attrs = Object.entries(opts.html ?? {}).map(([k, v]) => ` ${k}="${v}"`).join('');
  const doc = `<!doctype html><html lang="en"${attrs}><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style></head><body>${renderToStaticMarkup(<Page />)}</body></html>`;
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(new URL(req.url ?? '/', 'http://x').pathname);
    if (rel === '/') return void res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(doc);
    const file = path.join(root, 'public', path.normalize(rel));
    if (!file.startsWith(path.join(root, 'public') + path.sep) || !existsSync(file)) return void res.writeHead(404).end();
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] ?? 'application/octet-stream' }).end(readFileSync(file));
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const ctx = await browser.newContext({ viewport: { width: opts.width, height: opts.height }, reducedMotion: opts.reducedMotion ? 'reduce' : 'no-preference' });
    const page = await ctx.newPage();
    await page.goto(`http://127.0.0.1:${(server.address() as { port: number }).port}/`, { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    // Transitions are for the eye: the tests read where a style ends up.
    await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' });
    return await fn(page);
  } finally {
    await browser.close();
    server.close();
  }
}
