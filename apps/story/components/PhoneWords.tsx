'use client';
// The words beside the phone, and those of the cream page after it (#1391). They change with the phone's screens, in time,
// where the other beats' words follow the scroll (ScrubWords). They need only the scroll, so they work without the phone.
import { useLayoutEffect, useRef } from 'react';
import { fit } from '../lib/ease';
import { wantsScrub } from '../lib/letters';
import { DISPLAY, END_BEAT, OPEN, PHONE_BEATS, captionAt, creamAt, isPage, lanternAt, open, poseAt } from '../lib/phone-show';
import { watchPhone } from './phoneClock';
import { ScrubWordsView } from './ScrubWords';
import { SignUp } from './SignUp';

const scrubbing = () => wantsScrub({ mode: document.documentElement.dataset.mode, reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches });

/** The words of one screen, or of the cream page. */
export function PhoneWords({ id }: { id: string }) {
  const root = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = root.current;
    if (!el || !scrubbing()) return;
    const i = (PHONE_BEATS as readonly string[]).indexOf(id);
    return watchPhone((t, change) => {
      // The cream page's words are whole before it has finished opening, so a scroll that stops there never leaves them pale.
      const { opacity, x } = i < 0 ? { opacity: fit(t, OPEN[1] - 0.3, OPEN[1] - 0.05), x: 0 } : captionAt(i, change, t);
      el.style.visibility = opacity > 0 ? 'visible' : 'hidden';
      el.style.opacity = String(opacity);
      el.style.transform = x ? `translateX(${x}px)` : '';
    });
  }, [id]);
  if (id === END_BEAT) return <div className="words" data-words={id} ref={root}><SignUp><Credits /></SignUp></div>;
  return <ScrubWordsView id={id} split={false} rootRef={root} />;
}

/** The phone model's licence asks for its maker, the licence and that it was changed. */
function Credits() {
  return (
    <p className="credits">
      The videos are AI-generated. All visuals are for illustration only.{' '}
      Phone model: <a href="https://sketchfab.com/3d-models/iphone-16-pro-max-41a071ae12794b668502f58d1e0fd1a3">MajdyModels</a>,{' '}
      <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>, simplified. Map: <a href="https://www.openstreetmap.org/copyright">© OpenStreetMap contributors</a>.
    </p>
  );
}

/** The cream page the last screen becomes, and the header's lantern, which comes out of the phone to sit beside the wordmark. */
export function CreamPage() {
  const page = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = page.current;
    const lantern = document.querySelector<HTMLElement>('#top .lantern');
    const mark = document.querySelector<HTMLElement>('#top .mark');
    if (!el || !lantern || !mark || !scrubbing()) return;
    const root = document.documentElement;
    const lit = lantern.querySelector<HTMLImageElement>('.lit');
    const stop = watchPhone((t) => {
      const o = open(t);
      // With no phone to open, the page fades in over the same scroll.
      const own = root.dataset.phone === 'ready' ? Number(isPage(t)) : creamAt(t);
      el.style.visibility = own > 0 ? 'visible' : 'hidden';
      el.style.opacity = String(own);
      if (o <= 0) {
        lantern.removeAttribute('style');
        delete root.dataset.paper;
        return;
      }
      // It is three times its header size as it leaves the phone, so it takes the loader's larger picture, already fetched.
      if (lit && !lit.src.endsWith('/loader-lit.webp')) lit.src = '/loader-lit.webp';
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const p = poseAt(t, vw, vh);
      const l = lanternAt(t);
      const away = 1 - l.along;
      const x = (vw / 2 + p.x - lantern.offsetWidth / 2 - lantern.offsetLeft) * away;
      const y = (vh / 2 + p.y - lantern.offsetHeight / 2 - lantern.offsetTop) * away + Math.sin(Math.PI * l.along) * vh * 0.1;
      Object.assign(lantern.style, { opacity: String(l.opacity), animation: 'none', transition: 'none', transform: `translate(${x}px, ${y}px) rotate(${l.tilt}deg) scale(${l.scale})` });
      // The wordmark turns dark once the cream is under it.
      const under = creamAt(t) > 0.6 && vw / 2 + p.x - (p.high * DISPLAY.w) / 2 < mark.offsetLeft && vh / 2 + p.y - (p.high * DISPLAY.h) / 2 < mark.offsetTop;
      if (under || isPage(t)) root.dataset.paper = '';
      else delete root.dataset.paper;
    });
    return () => {
      stop();
      lantern.removeAttribute('style');
      delete root.dataset.paper;
    };
  }, []);
  return <div ref={page} className="cream" />;
}

/** The stills layout's phone: the app's screen in a plain dark frame, with the trip open on the Home Screen. */
export function PhoneStill({ file, trip }: { file: string; trip: boolean }) {
  return (
    <div className="phone-still">
      <img src={`/scene/phone/${file}.webp`} alt="" loading="lazy" decoding="async" />
      {trip ? <img className="trip" src="/scene/phone/trip-open.webp" alt="" loading="lazy" decoding="async" /> : null}
    </div>
  );
}
