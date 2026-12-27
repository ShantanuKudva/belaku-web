'use client';
// The one canvas, built with React Three Fiber, drei and postprocessing on three.js. This file and
// everything under components/stage are the only code that imports them, and StageHost loads this
// file with a dynamic import() after the first beat has painted, so all of it is a separate chunk.
import { Canvas } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { DefaultLoadingManager, PerspectiveCamera, Scene } from 'three';
import { BEATS } from '../lib/beats';
import { createPlayhead } from '../lib/playhead';
import { local } from '../lib/preload';
import type { StageSettings } from '../lib/quality';
import { stageRests } from '../lib/map-ending';
import { Film } from './stage/Film';
import { Lantern } from './stage/Lantern';
import { Lights } from './stage/Lights';
import { Post } from './stage/Post';
import { Ready } from './stage/Ready';
import { Rig } from './stage/Rig';
import { Second } from './stage/Second';
import { StreetSet, TableSet } from './stage/Sets';
import { ScrubContext, newScrub, type Scrub } from './stage/scrub';
import { addBlock } from './wordsClock';

// Every picture and model three.js loads comes from memory once the loader has it there (lib/preload.ts).
DefaultLoadingManager.setURLModifier(local);

/** How long the canvas takes to catch up with her finger: a time constant of 1/7 s, in ms. */
const EASE_MS = 1000 / 7;

/** The height of one screen in pixels, from the 100svh element, so a phone's address bar never changes it. */
const unit = { px: 0 };

export default function Stage({ settings }: { settings: StageSettings }) {
  const scrub = useRef<Scrub>(newScrub());
  const lanternScene = useMemo(() => new Scene(), []);
  const lens = useMemo(() => new PerspectiveCamera(), []);
  // The playhead starts on her place, so a reload halfway down does not ease in from the top.
  const playhead = useMemo(() => {
    unit.px = measure();
    const head = createPlayhead({ win: window, screenPx: () => unit.px, beats: BEATS, tauMs: EASE_MS });
    head.snap();
    return head;
  }, []);
  useEffect(() => {
    const onResize = () => {
      unit.px = measure();
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  // Nothing of the stage shows under the map ending, so it stops drawing there, but only once the ending is really in.
  const [resting, setResting] = useState(false);
  useEffect(() => addBlock({ apply: (t) => setResting(stageRests(t) && document.documentElement.dataset.ending === 'ready') }), []);

  const images = settings.sceneImages === 'wide' ? { table: '/stills/table.webp', street: '/scene/street.webp' } : { table: '/scene/table-s.webp', street: '/scene/street-s.webp' };

  return (
    <Canvas
      frameloop={resting ? 'never' : 'always'}
      dpr={[1, settings.pixelRatioCap]}
      gl={{ antialias: false, alpha: false, stencil: false, powerPreference: 'low-power' }}
      camera={{ fov: 45, near: 0.02, far: 200, position: [0, 1.85, 0.06] }}
      // Scroll never resizes a fixed canvas, so it is not watched.
      resize={{ scroll: false }}
      style={{ width: '100%', height: '100%' }}
    >
      <ScrubContext value={scrub}>
        <Rig playhead={playhead} />
        <Suspense fallback={null}>
          <TableSet src={images.table} pixel={settings.sceneImages} />
          <StreetSet src={images.street} />
          <Second settings={settings} />
          <Film phone={settings.clipSet === 'phone'} />
          <Lights />
          <Lantern lanternScene={lanternScene} lens={lens} />
          <Post lanternScene={lanternScene} lens={lens} settings={settings} />
          <Ready />
        </Suspense>
      </ScrubContext>
    </Canvas>
  );
}

function measure(): number {
  return document.getElementById('unit')?.offsetHeight || window.innerHeight;
}
