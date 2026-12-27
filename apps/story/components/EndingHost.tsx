'use client';
// The slots for the map ending (#1390) and the phone after it (#1391), inside their beats' plates. Their code and data
// load only when she is near: three screens before the map in live mode, one screen before in the stills layout, which
// has no 3D phone. If the map fails, clip 3 fades to dark and the beat's words stay (lib/film.ts).
import { Component, lazy, Suspense, useEffect, useRef, useState, type ReactNode } from 'react';
import { mapWanted } from '../lib/map-ending';
import { addBlock } from './wordsClock';

const Ending = lazy(() => import('./ending/Ending'));
const Phone = lazy(() => import('./ending/Phone'));

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function EndingHost() {
  const slot = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'live' | 'still' | null>(null);
  useEffect(() => {
    if (document.documentElement.dataset.mode === 'live') {
      return addBlock({
        apply: (t) => {
          if (mapWanted(t)) setMode('live');
        },
      });
    }
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setMode('still');
    }, { rootMargin: '100% 0px' });
    if (slot.current) io.observe(slot.current);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={slot} className="ending-slot">
      {mode ? (
        <Boundary>
          <Suspense fallback={null}>
            <Ending still={mode === 'still'} />
          </Suspense>
        </Boundary>
      ) : null}
    </div>
  );
}

export function PhoneHost() {
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (document.documentElement.dataset.mode !== 'live') return;
    return addBlock({
      apply: (t) => {
        if (mapWanted(t)) setNear(true);
      },
    });
  }, []);
  return near ? (
    <Boundary>
      <Suspense fallback={null}>
        <Phone />
      </Suspense>
    </Boundary>
  ) : null;
}
