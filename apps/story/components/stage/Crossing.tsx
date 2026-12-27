// Beat 4: the crossing. The projected still with its walkers painted out, on two cards, with one warm light for
// each trip that passes the spot, a faint pool under each, the spot's own soft glow, and headlights smeared past
// as if on a slow shutter. Their places and timing are in lib/crossing.ts; nothing here draws a number.
import { useTexture } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import { useEffect, useMemo } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  CircleGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  ShaderMaterial,
  Sprite,
  SpriteMaterial,
  SRGBColorSpace,
  Color,
  type BufferGeometry,
} from 'three';
import { CROSSING, buildCards } from '../../lib/cards';
import { SPOT, SPOT_RADIUS, STREAKS, TRIPS, nearSpot, spotGlow, streakAt, streaks, tripAt, type TripState } from '../../lib/crossing';
import { CROSSING_AT, crossingLight, streaksShow, tripsShow } from '../../lib/second';
import { GAIN, asPhoto } from './Sets';
import { useScrub } from './scrub';

/** The still's emissive strength at full light: just under the photograph's own, as in the sketch. */
const PHOTO_LIGHT = 0.95;
/** A trip light's size, and how much of its glow its pool on the ground keeps. */
const TRIP_SIZE = 0.26;
const POOL_SHARE = 0.22;

/** A soft warm dot, drawn once. */
function softTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  r.addColorStop(0, 'rgba(255,240,215,1)');
  r.addColorStop(0.18, 'rgba(255,205,140,0.8)');
  r.addColorStop(1, 'rgba(255,170,90,0)');
  g.fillStyle = r;
  g.fillRect(0, 0, 128, 128);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/**
 * A headlight's smear: a warm bar that fades at both ends, softened by drawing it a few times at a falling
 * strength, since a canvas blur filter is not in every browser.
 */
function streakTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 32;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const l = g.createLinearGradient(0, 0, 512, 0);
  l.addColorStop(0, 'rgba(255,190,110,0)');
  l.addColorStop(0.7, 'rgba(255,200,130,0.55)');
  l.addColorStop(1, 'rgba(255,235,205,0)');
  g.fillStyle = l;
  for (const [pad, alpha] of [[8, 0.18], [5, 0.3], [2, 0.5], [0, 1]]) {
    g.globalAlpha = alpha;
    g.fillRect(0, 12 - pad, 512, 7 + pad * 2);
  }
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

const SPOT_VERTEX = 'varying vec2 q; void main(){ q = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }';
const SPOT_FRAGMENT = `varying vec2 q; uniform float a; void main(){ float d = length(q) / ${SPOT_RADIUS.toFixed(1)}; gl_FragColor = vec4(vec3(1., .66, .32) * exp(-3. * d * d) * smoothstep(1., .5, d) * a * 1.3, a); }`;

export function CrossingSet({ src }: { src: string }) {
  const scrub = useScrub();
  const map = useTexture(src, asPhoto);

  const built = useMemo(() => {
    const owned: { dispose(): void }[] = [];
    const group = new Group();
    group.position.copy(CROSSING_AT);

    const material = new MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0, color: new Color(GAIN, GAIN, GAIN), roughness: 1, metalness: 0, side: DoubleSide });
    owned.push(material);
    const cards = buildCards(CROSSING);
    for (const g of [cards.ground, cards.backdrop, ...cards.cards] as BufferGeometry[]) {
      owned.push(g);
      group.add(new Mesh(g, material));
    }

    const soft = softTexture();
    const additive = { map: soft, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 };
    owned.push(soft);
    const poolGeometry = new PlaneGeometry(1.6, 0.9).rotateX(-Math.PI / 2);
    owned.push(poolGeometry);
    const lights = Array.from({ length: TRIPS }, () => {
      const sprite = new Sprite(new SpriteMaterial(additive));
      const pool = new Mesh(poolGeometry, new MeshBasicMaterial(additive));
      sprite.renderOrder = 4;
      pool.renderOrder = 3;
      owned.push(sprite.material, pool.material);
      group.add(sprite, pool);
      return { sprite, pool };
    });

    const spotMaterial = new ShaderMaterial({ transparent: true, depthWrite: false, blending: AdditiveBlending, uniforms: { a: { value: 0 } }, vertexShader: SPOT_VERTEX, fragmentShader: SPOT_FRAGMENT });
    const spotGeometry = new CircleGeometry(SPOT_RADIUS, 56).rotateX(-Math.PI / 2);
    const spot = new Mesh(spotGeometry, spotMaterial);
    spot.position.set(SPOT.x, SPOT.y, SPOT.z);
    spot.renderOrder = 2;
    owned.push(spotMaterial, spotGeometry);
    group.add(spot);

    const smear = streakTexture();
    owned.push(smear);
    const bars = streaks.map((s) => {
      const geometry = new PlaneGeometry(s.length, 0.16);
      const material2 = new MeshBasicMaterial({ map: smear, transparent: true, depthWrite: false, blending: AdditiveBlending, opacity: 0 });
      owned.push(geometry, material2);
      const bar = new Mesh(geometry, material2);
      bar.renderOrder = 3;
      group.add(bar);
      return bar;
    });

    return { group, material, lights, spotMaterial, bars, owned };
  }, [map]);

  useEffect(
    () => () => {
      for (const o of built.owned) o.dispose();
    },
    [built],
  );

  const states: TripState[] = useMemo(() => Array.from({ length: TRIPS }, () => ({ x: 0, y: 0, z: 0, glow: 0 })), []);

  useFrame(() => {
    const { q, now } = scrub.current;
    const seconds = now / 1000;
    const { group, material, lights, spotMaterial, bars } = built;
    const light = crossingLight(q);
    const streak = streaksShow(q);
    const trips = tripsShow(q);
    // Only drawn while any of it shows, so the whole set costs nothing in the other beats.
    group.visible = light > 0 || streak > 0;
    if (!group.visible) return;
    material.emissiveIntensity = light * PHOTO_LIGHT;
    for (let i = 0; i < TRIPS; i++) {
      const s = Object.assign(states[i], tripAt(i, seconds, q));
      const { sprite, pool } = lights[i];
      sprite.position.set(s.x, s.y, s.z);
      sprite.scale.setScalar(TRIP_SIZE);
      sprite.material.opacity = s.glow * trips;
      pool.position.set(s.x, 0.03, s.z);
      (pool.material as MeshBasicMaterial).opacity = s.glow * trips * POOL_SHARE;
    }
    spotMaterial.uniforms.a.value = spotGlow(nearSpot(states), trips);
    for (let i = 0; i < STREAKS; i++) {
      const bar = bars[i];
      bar.position.set(streakAt(i, seconds, q), streaks[i].y, streaks[i].z);
      // The sign turns the smear to trail behind the way it goes.
      bar.scale.x = Math.sign(streaks[i].speed);
      (bar.material as MeshBasicMaterial).opacity = streak;
    }
  });

  return <primitive object={built.group} />;
}
