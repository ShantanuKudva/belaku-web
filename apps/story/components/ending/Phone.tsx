'use client';
// The phone after the map (#1391): the canvas it is drawn on, over the map and beside the words. The scene draws only when the
// scroll or a change has moved something. What it shows comes from lib/phone-show.ts.
import { useEffect, useRef } from 'react';
import { DISPLAY, faceAt, phoneShows, poseAt } from '../../lib/phone-show';
import { watchPhone } from '../phoneClock';
import { makePhoneScene, type PhoneScene } from './phone-scene';

export default function Phone() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let scene: PhoneScene | null = null;
    let stop = () => {};
    let alive = true;
    // Without the phone the words and the cream page still work, so a failure is left there.
    makePhoneScene(canvas).then((s) => {
      if (!alive) {
        s.dispose();
        return;
      }
      scene = s;
      Object.assign(DISPLAY, s.display);
      document.documentElement.dataset.phone = 'ready';
      stop = watchPhone((t, change) => {
        const shows = phoneShows(t);
        canvas.style.visibility = shows ? 'visible' : 'hidden';
        if (shows) s.draw(poseAt(t, window.innerWidth, window.innerHeight), faceAt(change, t), t, window.innerWidth, window.innerHeight);
      });
    }, () => undefined);
    return () => {
      alive = false;
      stop();
      scene?.dispose();
      delete document.documentElement.dataset.phone;
    };
  }, []);
  return <canvas ref={ref} className="phone" style={{ visibility: 'hidden' }} />;
}
