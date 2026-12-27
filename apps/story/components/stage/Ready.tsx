// Tells the page the canvas has its first frame, so it can fade in over beat 1's still.
import { useEffect } from 'react';

export function Ready() {
  useEffect(() => {
    let alive = true;
    requestAnimationFrame(() =>
      requestAnimationFrame(() => {
        if (alive) document.documentElement.dataset.stage = 'ready';
      }),
    );
    return () => {
      alive = false;
    };
  }, []);
  return null;
}
