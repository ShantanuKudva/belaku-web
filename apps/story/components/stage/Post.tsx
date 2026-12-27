// The film look: bloom, then a grade (vignette and grain), then tone mapping. The composer draws the
// sets and then the lantern over them (LayeredRenderPass), so bloom grows from both.
import { useFrame } from '@react-three/fiber';
import { Bloom, EffectComposer, ToneMapping, createEffectComponent } from '@react-three/postprocessing';
import type { BloomEffect } from 'postprocessing';
import { ToneMappingMode } from 'postprocessing';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { Camera, PerspectiveCamera, Scene } from 'three';
import { lightAt } from '../../lib/demo';
import { multisamplingAt } from '../../lib/end';
import { NEUTRAL_GRADE } from '../../lib/grade';
import { MSAA_OFF_FROM } from '../../lib/second';
import type { StageSettings } from '../../lib/quality';
import { GradeEffect } from './GradeEffect';
import { LayeredRenderPass } from './LayeredRenderPass';
import { useScrub } from './scrub';

const Grade = createEffectComponent<typeof GradeEffect, object>(GradeEffect);

export function Post({ lanternScene, lens, settings }: { lanternScene: Scene; lens: PerspectiveCamera; settings: StageSettings }) {
  const scrub = useScrub();
  const bloom = useRef<BloomEffect>(null);
  const grade = useRef<GradeEffect>(null);
  const renderPass = useCallback((sets: Scene, camera: Camera) => new LayeredRenderPass(sets, lanternScene, camera, lens), [lanternScene, lens]);
  const bloomThreshold = useMemo(() => 0.92, []);
  // Off under the metro splat, switched in the dark before it (lib/second.ts), and kept off to the end of the page (lib/end.ts). Rendered state, so it changes rarely.
  const [samples, setSamples] = useState(() => multisamplingAt(settings.antialias, scrub.current.q, MSAA_OFF_FROM));
  const wanted = useRef(samples);

  useFrame(() => {
    const { p, q, now } = scrub.current;
    const want = multisamplingAt(settings.antialias, q, MSAA_OFF_FROM);
    if (want !== wanted.current) {
      wanted.current = want;
      setSamples(want);
    }
    const l = lightAt(p);
    if (bloom.current) bloom.current.intensity = l.bloom;
    if (grade.current) {
      grade.current.setTime(now / 1000);
      grade.current.setVignette(l.vignette);
      grade.current.setBlack(NEUTRAL_GRADE.black);
      grade.current.setContrast(NEUTRAL_GRADE.contrast);
    }
  });

  return (
    <EffectComposer renderPass={renderPass} multisampling={samples}>
      {settings.bloom ? <Bloom ref={bloom} mipmapBlur luminanceThreshold={bloomThreshold} luminanceSmoothing={0.2} radius={0.6} intensity={0.45} /> : <></>}
      <Grade ref={grade} />
      {/* Neutral keeps the photographs' colours close to the stills; ACES would grade them twice. */}
      <ToneMapping mode={ToneMappingMode.NEUTRAL} />
    </EffectComposer>
  );
}
