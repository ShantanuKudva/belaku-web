'use client';
// The small "Scroll" label that shows when the page has sat still for a while, beside the lantern's
// nudge (Lantern reads the same clock). Not on the last beat, where there is nowhere further to go.
import { useEffect } from 'react';
import { BEATS } from '../lib/beats';
import { hintShown } from '../lib/idle';
import { idleMs, watchIdle } from './idleClock';

export function IdleHint() {
  useEffect(() => {
    watchIdle();
    const root = document.documentElement;
    let raf = 0;
    const tick = () => {
      const show = hintShown(idleMs(performance.now())) && root.dataset.beat !== BEATS[BEATS.length - 1].id && !('loading' in root.dataset);
      if (show !== 'idle' in root.dataset) {
        if (show) root.dataset.idle = '';
        else delete root.dataset.idle;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, []);
  return (
    <p className="scroll-hint" aria-hidden="true">
      Scroll
    </p>
  );
}
