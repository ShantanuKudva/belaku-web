// The second cluster, beats 4 and 6, mounted: the crossing, then the metro's splat with its stand-in (lib/second.ts).
// Each part loads as she nears it, in a boundary of its own, so none of it holds up the stage's first frame.
import { useFrame } from '@react-three/fiber';
import { Suspense, useRef, useState } from 'react';
import type { StageSettings } from '../../lib/quality';
import { setsShouldLoad, splatShouldLoad } from '../../lib/second';
import { CrossingSet } from './Crossing';
import { MetroSplat, MetroStandIn } from './MetroSet';
import { useScrub } from './scrub';

type Load = { sets: boolean; splat: boolean };

export function Second({ settings }: { settings: StageSettings }) {
  const scrub = useScrub();
  const [load, setLoad] = useState<Load>({ sets: false, splat: false });
  const wanted = useRef<Load>(load);
  const small = settings.sceneImages === 'small';

  // Each part is wanted from a time and never before, and once wanted it stays mounted when she scrolls back, so
  // the state changes at most twice and nothing re-renders each frame.
  useFrame(() => {
    const { t } = scrub.current;
    const sets = wanted.current.sets || setsShouldLoad(t);
    const splat = wanted.current.splat || splatShouldLoad(t);
    if (sets === wanted.current.sets && splat === wanted.current.splat) return;
    wanted.current = { sets, splat };
    setLoad(wanted.current);
  });

  return (
    <>
      {load.sets ? (
        <Suspense fallback={null}>
          <CrossingSet src={small ? '/scene/crossing-s.webp' : '/scene/crossing.webp'} />
        </Suspense>
      ) : null}
      {load.splat ? (
        <Suspense fallback={null}>
          <MetroStandIn src={small ? '/scene/metro-s.webp' : '/scene/metro.webp'} />
        </Suspense>
      ) : null}
      <MetroSplat load={load.splat} />
    </>
  );
}
