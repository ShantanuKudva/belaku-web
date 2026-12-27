'use client';
// The slot for the canvas. In live mode it loads the stage, which is its own chunk (three.js, React
// Three Fiber, drei, postprocessing, the lantern and the set stills), only after the first beat has
// painted and the browser is idle, so the first beat's transfer is the page, the fonts and one still.
// If WebGL fails after the early check passed, the page falls back to the stills layout.
import { Component, lazy, Suspense, useEffect, useState, type ReactNode } from 'react';
import { stageSettings, type StageSettings } from '../lib/quality';

const Stage = lazy(() => import('./Stage'));

const root = () => document.documentElement;

class Boundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    // The stills layout, with no canvas.
    root().dataset.mode = 'stills';
    root().dataset.reason = 'no-webgl';
    delete root().dataset.stage;
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export function StageHost() {
  const [settings, setSettings] = useState<StageSettings | null>(null);

  useEffect(() => {
    if (root().dataset.mode !== 'live') return;
    const tier = root().dataset.tier === 'high' ? 'high' : 'standard';
    const start = () => setSettings(stageSettings(tier, window.innerWidth));
    let timer = 0;
    let idle = 0;
    const afterPaint = () => {
      if (typeof window.requestIdleCallback === 'function') idle = window.requestIdleCallback(start, { timeout: 2000 });
      else timer = window.setTimeout(start, 200);
    };
    if (document.readyState === 'complete') afterPaint();
    else window.addEventListener('load', afterPaint, { once: true });
    return () => {
      window.removeEventListener('load', afterPaint);
      if (idle) window.cancelIdleCallback(idle);
      window.clearTimeout(timer);
    };
  }, []);

  return (
    <div id="stage" aria-hidden="true">
      {settings ? (
        <Boundary>
          <Suspense fallback={null}>
            <Stage settings={settings} />
          </Suspense>
        </Boundary>
      ) : null}
    </div>
  );
}
