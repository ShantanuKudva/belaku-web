'use client';
// The loader: the app's own unlit lantern on a dark screen, filling with warm light from the bottom as
// the 3D scene's files really arrive; the stage's first frame finishes it, the lantern turns into the
// smiling one, and its light opens out onto the page. It is rendered by the server, so it is there at
// the first paint; the head script puts data-loading on <html> in live mode, and the CSS shows it only
// then, so the stills fallback has no loader (and never fetches its pictures, which are CSS backgrounds).
// docs/adr/landing-and-waitlist.md section 11, "The loader and the landing intro (#1095)".
import { useEffect, useRef, useState } from 'react';
import { stageSettings } from '../lib/quality';
import {
  GIVE_UP_S,
  REVEAL_S,
  SMILE_S,
  arrivedBytes,
  figure,
  filesFor,
  happyPlacement,
  loadTarget,
  parseManifest,
  revealRadius,
  stepShown,
  totalBytes,
  type LoaderManifest,
} from '../lib/loader';

const root = () => document.documentElement;
const happy = happyPlacement();
/** The mask that is none while the paper is full; otherwise the light's level with a soft edge. */
const SOFT_EDGE_PCT = 7;

function setMask(el: HTMLElement, mask: string) {
  el.style.webkitMaskImage = mask;
  el.style.maskImage = mask;
}

export function Loader() {
  const [gone, setGone] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const lan = useRef<HTMLDivElement>(null);
  const glow = useRef<HTMLDivElement>(null);
  const unlit = useRef<HTMLDivElement>(null);
  const lit = useRef<HTMLDivElement>(null);
  const smile = useRef<HTMLDivElement>(null);
  const pct = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = box.current;
    if (!el || !lan.current || !glow.current || !unlit.current || !lit.current || !smile.current || !pct.current) return;
    const r = { lan: lan.current, glow: glow.current, unlit: unlit.current, lit: lit.current, smile: smile.current, pct: pct.current };
    // Not live: no loader (the stills fallback). The CSS already hides it.
    if (root().dataset.mode !== 'live' || !('loading' in root().dataset)) {
      delete root().dataset.loading;
      // eslint-disable-next-line react-hooks/set-state-in-effect -- unmounts the loader when it does not apply
      setGone(true);
      return;
    }
    let alive = true;
    let raf = 0;
    const raf0 = requestAnimationFrame(() => el.classList.add('on'));

    // The real figure: which of the listed files have arrived, by resource timing.
    let files: Record<string, number> | null = null;
    let total = 0;
    const arrived = new Set<string>();
    const observer = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) arrived.add(new URL(e.name, location.href).pathname);
    });
    observer.observe({ type: 'resource', buffered: true });
    const tier = root().dataset.tier === 'high' ? 'high' : 'standard';
    const images = stageSettings(tier, window.innerWidth)?.sceneImages ?? 'wide';
    fetch('/loader-files.json')
      .then((res) => (res.ok ? res.json() : null))
      .then((raw: unknown) => {
        const m: LoaderManifest | null = parseManifest(raw);
        if (m && alive) {
          files = filesFor(m, images);
          total = totalBytes(files);
        }
      })
      // No list (a dev server): the figure waits for the stage's first frame and never guesses.
      .catch(() => {});

    let shown = 0;
    let smileK = 0;
    let revealK = 0;
    let done = false;
    const t0 = performance.now();
    let last = t0;

    const finish = () => {
      if (done) return;
      done = true;
      delete root().dataset.loading;
      window.dispatchEvent(new Event('loader:done'));
      setGone(true);
    };

    const frame = (now: number) => {
      if (!alive) return;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const time = (now - t0) / 1000;
      // The stage fell back to stills: no scene is coming, so the page opens at once.
      if (root().dataset.mode !== 'live' || time > GIVE_UP_S) return finish();
      const ready = root().dataset.stage === 'ready';
      shown = stepShown(shown, loadTarget(files ? arrivedBytes(files, arrived) : 0, total, ready), dt);
      if (shown >= 0.999) smileK = Math.min(1, smileK + dt / SMILE_S);
      if (smileK >= 1) revealK = Math.min(1, revealK + dt / REVEAL_S);
      r.pct.textContent = figure(shown);

      // The light rises from the bottom of the paper with a soft edge, and breathes a little.
      const level = 100 * shown;
      setMask(r.lit, shown >= 0.999 ? 'none' : `linear-gradient(to top, #000 ${level - SOFT_EDGE_PCT}%, transparent ${level + SOFT_EDGE_PCT}%)`);
      const breathe = 0.93 + 0.07 * Math.sin(time * 2.3);
      r.lit.style.opacity = String(breathe * (1 - smileK));
      r.unlit.style.opacity = String(1 - smileK);
      r.smile.style.opacity = String(smileK);
      r.glow.style.opacity = String((0.15 + 0.55 * shown ** 1.5 + 0.3 * smileK) * breathe);

      // The reveal: the lantern's light opens a widening circle onto the page.
      if (revealK > 0) {
        el.classList.add('out');
        const c = r.lan.getBoundingClientRect();
        const cx = c.left + c.width / 2;
        const cy = c.top + c.height / 2;
        const far = Math.hypot(Math.max(cx, window.innerWidth - cx), Math.max(cy, window.innerHeight - cy));
        const radius = revealRadius(revealK, far);
        setMask(el, `radial-gradient(circle at ${cx}px ${cy}px, transparent ${Math.max(0, radius - 140)}px, #000 ${radius}px)`);
      }
      if (revealK >= 1) return finish();
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);

    return () => {
      alive = false;
      cancelAnimationFrame(raf0);
      cancelAnimationFrame(raf);
      observer.disconnect();
    };
  }, []);

  if (gone) return null;
  return (
    <div id="loader" ref={box} aria-hidden="true">
      <div className="lan" ref={lan}>
        <div className="glow" ref={glow} />
        <div className="unlit" ref={unlit} />
        <div className="lit" ref={lit} />
        <div className="happy" ref={smile} style={happy} />
      </div>
      <div className="cap">
        <div className="word">
          Belaku<sup>™</sup>
        </div>
        <div className="pct" ref={pct}>
          00
        </div>
      </div>
    </div>
  );
}
