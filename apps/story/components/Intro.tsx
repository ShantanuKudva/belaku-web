'use client';
// The landing intro: the small wordmark writes in letter by letter, then the app's own entrance
// carries the lantern in on a hand and sets it down beside the wordmark. It runs once, as soon as the
// page has painted (after the loader, when there is one), only on arrival at the top, and a scroll, a
// tap or a key skips to the end. The head script sets data-intro on <html> before the first paint, and
// the CSS hides the header's wordmark and lantern while it is there, so neither shows in its place
// before its moment; finishing removes it and the 2D lantern hands over to the 3D one as in beats 1 to 3.
// docs/adr/landing-and-waitlist.md section 11, "The loader and the landing intro (#1095)".
import { useEffect, useRef, useState } from 'react';
import { resetIdle } from './idleClock';
import { MARK, START_WAIT, introAt, introWanted, letterAt, type Box } from '../lib/intro';

const root = () => document.documentElement;
/** Any of these is her taking the page, so the intro gives way. */
const SKIP_EVENTS = ['scroll', 'wheel', 'touchstart', 'keydown', 'pointerdown'] as const;
/** `?at=<seconds>` holds the intro at one moment, for checking a pose. */
const frozenAt = (): number | null => {
  const at = new URLSearchParams(window.location.search).get('at');
  return at === null || at === '' || Number.isNaN(Number(at)) ? null : Number(at);
};

export function Intro() {
  const [armed, setArmed] = useState(false);
  const letters = useRef<(HTMLSpanElement | null)[]>([]);
  const mark = useRef<HTMLSpanElement>(null);
  const hand = useRef<HTMLDivElement>(null);
  const holding = useRef<HTMLImageElement>(null);
  const open = useRef<HTMLImageElement>(null);

  // Armed by the head script; the hand's photographs are fetched from here, while the loader runs.
  useEffect(() => {
    if (!('intro' in root().dataset)) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the flag the head script set on <html>
    setArmed(true);
  }, []);

  useEffect(() => {
    if (!armed) return;
    let alive = true;
    let raf = 0;
    let started = false;
    const header = {
      mark: document.querySelector<HTMLElement>('#top .mark'),
      lantern: document.querySelector<HTMLElement>('#top .lantern'),
      lit: document.querySelector<HTMLElement>('#top .lantern .lit'),
    };

    const finish = () => {
      if (!alive) return;
      alive = false;
      cancelAnimationFrame(raf);
      for (const ev of SKIP_EVENTS) window.removeEventListener(ev, finish);
      if (header.lantern) {
        header.lantern.style.translate = '';
        header.lantern.style.visibility = '';
      }
      if (header.lit) header.lit.style.opacity = '';
      delete root().dataset.intro;
      // The nudge counts from here, not from the page's arrival.
      resetIdle();
      // The stage measured the header lantern's box on its own; it measures again on resize.
      window.dispatchEvent(new Event('resize'));
      setArmed(false);
    };

    const start = () => {
      if (!alive || started) return;
      started = true;
      // A reload part way down: the browser has put her back, and the page is hers.
      if (!introWanted({ mode: root().dataset.mode, scrollY: window.scrollY }) || !header.mark || !header.lantern || !header.lit || !mark.current || !hand.current) return finish();
      // The 3D lantern is waiting in the header's place, so when this ends the artwork may fade into it (globals.css).
      root().dataset.handover = '';
      const m = header.mark.getBoundingClientRect();
      const l = header.lantern.getBoundingClientRect();
      const box: Box = { cx: l.left + l.width / 2, cy: l.top + l.height / 2, w: l.width, h: l.height };
      Object.assign(mark.current.style, { left: `${m.left}px`, top: `${m.top}px` });
      const lantern = header.lantern;
      const lit = header.lit;
      for (const ev of SKIP_EVENTS) window.addEventListener(ev, finish, { passive: true });

      const frozen = frozenAt();
      const t0 = performance.now();
      const frame = (now: number) => {
        if (!alive) return;
        const t = frozen ?? (now - t0) / 1000 - START_WAIT;
        const f = introAt(t, box);
        lantern.style.visibility = f.lanternShown ? 'visible' : 'hidden';
        lantern.style.translate = `${f.carry.x}px ${f.carry.y}px`;
        lit.style.opacity = String(f.lit);
        letters.current.forEach((c, i) => {
          if (!c) return;
          const k = letterAt(t, i);
          c.style.opacity = String(k.opacity);
          c.style.transform = `translateY(${k.rise}em)`;
          c.style.filter = `blur(${k.blur}px)`;
        });
        if (hand.current && open.current && holding.current) {
          hand.current.style.width = hand.current.style.height = `${f.handSide}px`;
          hand.current.style.transform = `translate(${f.hand.x - f.handSide / 2}px, ${f.hand.y - f.handSide / 2}px)`;
          open.current.style.opacity = f.fingersOpen ? '1' : '0';
          holding.current.style.opacity = f.fingersOpen ? '0' : '1';
        }
        if (f.done && frozen === null) return finish();
        raf = requestAnimationFrame(frame);
      };
      raf = requestAnimationFrame(frame);
    };

    // After the loader, when there is one: the intro is the page's first move.
    const go = () => void document.fonts.ready.then(start);
    const onLoaderDone = () => go();
    if ('loading' in root().dataset) window.addEventListener('loader:done', onLoaderDone, { once: true });
    else go();
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      window.removeEventListener('loader:done', onLoaderDone);
      for (const ev of SKIP_EVENTS) window.removeEventListener(ev, finish);
    };
  }, [armed]);

  if (!armed) return null;
  return (
    <>
      <span className="intro-mark" ref={mark} aria-hidden="true">
        {[...MARK].map((ch, i) => (
          <span key={i} className="ch" ref={(e) => void (letters.current[i] = e)}>
            {ch}
          </span>
        ))}
      </span>
      <div className="intro-hand" ref={hand} aria-hidden="true">
        <img className="holding" ref={holding} src="/hand-holding.webp" alt="" width={300} height={300} />
        <img className="open" ref={open} src="/hand-letting-go.webp" alt="" width={300} height={300} />
      </div>
    </>
  );
}
