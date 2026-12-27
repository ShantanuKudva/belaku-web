// Beat 2's lights, drawn as one set of points. Their places and their timeline are in lib/lights.ts.
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import { AdditiveBlending, BufferAttribute, BufferGeometry, ShaderMaterial, Vector2 } from 'three';
import { buildLights, lightsAt, quietAt } from '../../lib/lights';
import { streetLight } from '../../lib/second';
import { useScrub } from './scrub';

const vertexShader = /* glsl */ `
  attribute vec3 aRoad; attribute float aKeep; attribute float aPhase;
  uniform float uMove, uOpacity, uTime, uPx; uniform vec2 uQuiet; varying float vA;
  void main() {
    // Each sets off a little after the last.
    float m = smoothstep(0., 1., clamp(uMove * 1.4 - aPhase * 0.4, 0., 1.));
    // A slow drift, so they read as carried.
    vec3 drift = vec3(sin(uTime * .21 + aPhase * 30.), sin(uTime * .17 + aPhase * 50.) * .6, cos(uTime * .19 + aPhase * 70.)) * .35;
    vec4 mv = modelViewMatrix * vec4(mix(position + drift, aRoad, m), 1.);
    gl_Position = projectionMatrix * mv;
    float tw = .75 + .25 * sin(uTime * 1.7 + aPhase * 40.);
    gl_PointSize = clamp(uPx * mix(260., 160., m) * tw / -mv.z, mix(2., 3.5, m) * uPx, 70. * uPx);
    vec2 c = gl_Position.xy / gl_Position.w;
    // No letter sits on a light.
    float quiet = (1. - smoothstep(uQuiet.x, uQuiet.x + .12, c.x)) * (1. - smoothstep(uQuiet.y, uQuiet.y + .3, c.y));
    vA = uOpacity * mix(1., aKeep * 1.5, smoothstep(.55, 1., uMove)) * tw * mix(1., .12, quiet);
  }`;

const fragmentShader = /* glsl */ `
  varying float vA;
  void main() {
    float a = vA * smoothstep(.5, 0., length(gl_PointCoord - .5));
    gl_FragColor = vec4(vec3(1., .7, .36) * 2.2 * a, a);
  }`;

export function Lights() {
  const scrub = useScrub();
  const size = useThree((s) => s.size);
  const dpr = useThree((s) => s.viewport.dpr);
  const { geometry, material } = useMemo(() => {
    const l = buildLights();
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(l.home, 3));
    g.setAttribute('aRoad', new BufferAttribute(l.road, 3));
    g.setAttribute('aKeep', new BufferAttribute(l.keep, 1));
    g.setAttribute('aPhase', new BufferAttribute(l.phase, 1));
    const m = new ShaderMaterial({
      transparent: true,
      depthWrite: false,
      // They lie on the road, and its surface would slice the near ones flat.
      depthTest: false,
      blending: AdditiveBlending,
      uniforms: { uMove: { value: 0 }, uOpacity: { value: 0 }, uTime: { value: 0 }, uPx: { value: 1 }, uQuiet: { value: new Vector2() } },
      vertexShader,
      fragmentShader,
    });
    return { geometry: g, material: m };
  }, []);
  useEffect(
    () => () => {
      geometry.dispose();
      material.dispose();
    },
    [geometry, material],
  );
  useEffect(() => {
    const q = quietAt(size.width, size.height);
    material.uniforms.uQuiet.value.set(q.right, q.top);
    material.uniforms.uPx.value = (dpr * size.height) / 900;
  }, [material, size, dpr]);
  useFrame(() => {
    const { opacity: lit, move } = lightsAt(scrub.current.p);
    // They lie on the dark stretch, so they go with it as beat 4 begins.
    const opacity = lit * streetLight(scrub.current.q);
    material.visible = opacity > 0;
    material.uniforms.uOpacity.value = opacity;
    material.uniforms.uMove.value = move;
    material.uniforms.uTime.value = scrub.current.now / 1000;
  });
  // The points move away from the bounds of where they started, so they are never culled.
  return <points geometry={geometry} material={material} frustumCulled={false} />;
}
