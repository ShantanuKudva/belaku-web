// The painted lantern, drawn in its own scene with its own key light so that light never falls on a
// set (LayeredRenderPass draws that scene over the sets). Its warm point light, the glow, lives in the
// sets' scene, where it throws the pool every set takes. The face is the app's own, played by
// lottie-web and drawn on the paper as soft ink (lib/lantern-face.ts, lib/lantern-paper.ts); it follows
// the story, and without it the paper draws bare. The halo is the glow in the air around the paper.
import { createPortal, useFrame } from '@react-three/fiber';
import { useGLTF, useTexture } from '@react-three/drei';
import { useEffect, useMemo, useRef } from 'react';
import {
  AdditiveBlending,
  CanvasTexture,
  Group,
  MeshStandardMaterial,
  Euler,
  Quaternion,
  SRGBColorSpace,
  Vector3,
  type Material,
  type Mesh,
  type PerspectiveCamera,
  type PointLight,
  type Scene,
  type Sprite,
  type Texture,
} from 'three';
import { expressionAt, lanternState, lightAt } from '../../lib/demo';
import { clamp, fit } from '../../lib/ease';
import { capMeshes, createCapMaterial, weighCap } from '../../lib/lantern-caps';
import { loadFace, type Face } from '../../lib/lantern-face';
import { aimLens } from '../../lib/lantern-lens';
import { createPaper } from '../../lib/lantern-paper';
import { lanternAt, lanternAtSecond, lanternDepth, type Place } from '../../lib/lantern-path';
import { lanternVisibility, momentNow } from '../../lib/end';
import { expressionAtSecond, lanternGlow, secondTurns } from '../../lib/second';
import { screenPoint, sizeFor } from '../../lib/screen-anchor';
import { nudgeAt } from '../../lib/idle';
import { idleMs } from '../idleClock';
import { MOMENT_SECONDS, momentAt, momentWanted } from '../../lib/moments';
import { thanksSeconds } from '../../lib/thanks';
import { useScrub } from './scrub';

/** The lantern mesh's own height, loop included, in mesh units. */
const LANTERN_H = 2.3;
/** The header's lantern box before it has been measured: near the top left. */
const HEADER: Place = { x: 0.09, y: 0.04, h: 0.045 };
/** Its height on the screen when its face starts to show and when it is fully there. */
const FACE_FROM = 0.08;
const FACE_BY = 0.16;

const Y = new Vector3(0, 1, 0);
const X = new Vector3(1, 0, 0);
const at = new Vector3();
const qTurn = new Quaternion();
const qMoment = new Quaternion();
const eMoment = new Euler();
const up = new Vector3();
/** A rest between replays of a moment in the preview, so each one starts from stillness. */
const MOMENT_REST_S = 1.2;
const qTilt = new Quaternion();

const asPhoto = (t: Texture | Texture[]) => {
  for (const x of Array.isArray(t) ? t : [t]) x.colorSpace = SRGBColorSpace;
};

/** The paper's texture: its tile twice across a 2048 by 1024 canvas, so it wraps without a seam. Drawn once. */
function paperTexture(tile: CanvasImageSource): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 1024;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  g.drawImage(tile, 0, 0, 1024, 1024);
  g.drawImage(tile, 1024, 0, 1024, 1024);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The glow around the paper: a soft radial gradient, drawn once. */
function haloTexture(): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d') as CanvasRenderingContext2D;
  const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  for (const [o, alpha] of [[0, 0.5], [0.12, 0.3], [0.3, 0.1], [0.55, 0.03], [1, 0]]) gr.addColorStop(o, `rgba(255,170,90,${alpha})`);
  g.fillStyle = gr;
  g.fillRect(0, 0, 256, 256);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  return t;
}

/** The box of the header's lantern, as a place on the screen. */
function headerPlace(): Place {
  const r = document.querySelector('#top .lantern')?.getBoundingClientRect();
  if (!r || !r.height) return HEADER;
  return { x: (r.left + r.width / 2) / window.innerWidth, y: (r.top + r.height / 2) / window.innerHeight, h: r.height / window.innerHeight };
}

export function Lantern({ lanternScene, lens }: { lanternScene: Scene; lens: PerspectiveCamera }) {
  const scrub = useScrub();
  const gltf = useGLTF('/scene/lantern.glb', false, false);
  const paperTile = useTexture('/scene/rice_paper_tile.webp', asPhoto);
  const ribs = useTexture('/scene/paper_ribs.webp');

  const group = useRef<Group>(null);
  const halo = useRef<Sprite>(null);
  const glow = useRef<PointLight>(null);

  // Everything the lantern owns that is not a JSX element, made once.
  const parts = useMemo(() => {
    const paperMap = paperTexture(paperTile.image as CanvasImageSource);
    const { material: paper, inputs } = createPaper(paperMap, ribs);
    const { material: cap, lit } = createCapMaterial();
    // Seen only while it is small in the header, where the navy is lost in the dark wood.
    cap.emissive.set(0x33446e);
    const mats: Record<string, Material> = { paper, cap, loop: new MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.4, metalness: 0.8 }) };
    const body = gltf.scene.clone(true);
    body.traverse((o) => {
      const m = o as Mesh;
      if (m.isMesh) m.material = mats[(m.material as Material).name] ?? paper;
    });
    // The clone shares the cached mesh's geometry, so a cap that is already weighed is left as it is.
    for (const m of capMeshes(body)) if (!m.geometry.attributes.color) weighCap(m.geometry);
    return { paper, paperMap, inputs, cap, lit, mats, body, halo: haloTexture() };
  }, [gltf, paperTile, ribs]);

  useEffect(
    () => () => {
      parts.paperMap.dispose();
      parts.halo.dispose();
      Object.values(parts.mats).forEach((m) => m.dispose());
    },
    [parts],
  );

  // The face comes after the first frame: lottie-web and the three trimmed files load with this chunk,
  // not before it, and if they fail the lantern simply has no face.
  const face = useRef<Face | null>(null);
  useEffect(() => {
    let alive = true;
    void loadFace().then((f) => {
      if (!f) return;
      if (!alive) {
        f.dispose();
        return;
      }
      face.current = f;
      parts.inputs.face.value = f.texture;
    });
    return () => {
      alive = false;
      face.current?.dispose();
      face.current = null;
    };
  }, [parts]);

  // Where the header keeps it, measured again whenever the page's size changes.
  const header = useRef<Place>(HEADER);
  useEffect(() => {
    const measure = () => {
      header.current = headerPlace();
    };
    measure();
    void document.fonts.ready.then(measure);
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  // `?moment=proud` or `?moment=shy` plays one over and over, for checking, until the end card's thank-you starts one.
  const moment = useMemo(() => (typeof window === 'undefined' ? null : momentWanted(window.location.search)), []);

  useFrame((state) => {
    const g = group.current;
    if (!g) return;
    const { t, p, q, now } = scrub.current;
    const { camera, size } = state;
    if (!('fov' in camera)) return;

    // The alarm rule: out of frame through the four filmed clips. Nothing of it is drawn then, its light and halo
    // included (lib/end.ts).
    const visible = lanternVisibility(t);
    g.visible = visible > 0;
    if (visible <= 0) {
      if (glow.current) glow.current.intensity = 0;
      if (halo.current) halo.current.visible = false;
      return;
    }
    if (halo.current) halo.current.visible = true;
    const { lift, turns } = lanternState(p);

    // Held to one smooth path on the screen, so the camera can circle behind it without throwing it about.
    // Beats 4 and 6 have a path of their own, which begins where beat 3's ends.
    const place = q > 0 ? lanternAtSecond(q, size.width, size.height) : lanternAt(p, size.width, size.height, header.current);
    // Leaving over the end of beat 6, it goes up out of the top of the screen.
    place.y -= (1 - visible) * (place.y + place.h / 2 + 0.02);
    // When the page sits still it bobs down, beckoning her on (lib/idle.ts): two percent of the screen.
    place.y += nudgeAt(idleMs(performance.now())) * 0.02;
    const depth = lanternDepth(p);
    const bob = Math.sin(now / 900) * 0.006 * lift * size.height;
    screenPoint(camera, size.width, size.height, place.x * size.width, place.y * size.height + bob, depth, at);
    g.position.copy(at);
    aimLens(lens, camera, at);
    // Straight ahead of its own lens it is farther than its depth on the screen, so it is drawn larger by as much.
    const h = sizeFor(camera.fov, size.height, place.h * size.height, depth) * (camera.position.distanceTo(at) / depth);
    g.scale.setScalar(h / LANTERN_H);

    // It shows its face to the camera, turning a full circle through each move, the way Oryzo's coaster flips
    // between scenes.
    qTurn.setFromAxisAngle(Y, (turns + secondTurns(q)) * Math.PI * 2 + Math.sin(now / 1300) * 0.08 * lift);
    g.quaternion.copy(lens.quaternion).multiply(qTurn).multiply(qTilt.setFromAxisAngle(X, 0.1 * lift));

    // A moment moves the whole lantern on top of its place: a hop, a squash that keeps its volume, a bow and a turn.
    // Otherwise they are the page's own: the bounce from the scroll, the thank-you from the hook the waitlist calls.
    const playing = moment ? null : momentNow(thanksSeconds(performance.now()));
    const pose = moment ? momentAt(moment, ((now / 1000) % (MOMENT_SECONDS[moment] + MOMENT_REST_S))) : playing ? momentAt(playing.moment, playing.seconds) : null;
    if (pose) {
      g.position.addScaledVector(up.set(0, 1, 0).applyQuaternion(lens.quaternion), (pose.lift / LANTERN_H) * h);
      const s = h / LANTERN_H;
      g.scale.set(s / Math.sqrt(pose.squash), s * pose.squash, s / Math.sqrt(pose.squash));
      g.quaternion.multiply(qMoment.setFromEuler(eMoment.set(pose.bow, pose.turn, pose.lean)));
    }

    // At the header's size the face is a smudge and the caps are lost in the dark wood.
    const grown = fit(place.h, FACE_FROM, FACE_BY);
    parts.inputs.ink.value = grown;
    parts.cap.emissiveIntensity = 1 - grown;

    // Light: the glow in the sets' scene at the lantern, the halo and the paper's own light.
    const flicker = 0.85 + 0.12 * Math.sin(now / 1100);
    const l = lightAt(p, flicker);
    if (glow.current) {
      glow.current.position.copy(g.position);
      // Lower once it leaves the dark stretch, so its pool never washes the crossing (lib/second.ts).
      glow.current.intensity = l.glow * lanternGlow(q);
      glow.current.distance = l.glowDistance;
    }
    if (halo.current) {
      halo.current.position.copy(g.position);
      halo.current.scale.setScalar(h * 2.8);
      halo.current.material.opacity = clamp(l.halo, 0, 1) * (0.35 + 0.65 * grown);
    }
    // Small and lit in the header, then as bright as each scene wants it.
    parts.paper.emissiveIntensity = Math.max(l.paper, 0.9 * (1 - grown)) * (pose ? pose.glow : 1);
    // The caps take the warmth of the lit paper at their edge, 0 when the paper is dark.
    parts.lit.value = clamp(l.paper / 0.62, 0, 1);

    // Expressions follow the story. The face redraws only when its Lottie frame changes.
    face.current?.update(pose ? pose.face : q > 0 ? expressionAtSecond(q) : expressionAt(p), now);
  });

  return (
    <>
      {/* The light inside the lantern: the one light every set shares. */}
      <pointLight ref={glow} color={0xffa860} intensity={0.08} distance={2} decay={2} />
      {createPortal(
        <>
          <group ref={group}>
            <primitive object={parts.body} />
          </group>
          <sprite ref={halo} renderOrder={-1}>
            <spriteMaterial map={parts.halo} blending={AdditiveBlending} depthWrite={false} transparent />
          </sprite>
          {/* A faint key so the lantern's own form reads. It lights nothing outside this scene. */}
          <directionalLight color={0xffe2c0} intensity={1.1} position={[-1, 2, 2]} />
          <ambientLight color={0xfff1e0} intensity={0.25} />
          {/* Two side lights, as in the approved sketch, give the caps their satin highlights: a cool one
              from the left and a warm one from the right. Low, so the paper reads as before. */}
          <directionalLight color={0xdfe8ff} intensity={0.9} position={[-3, 0.8, 0.8]} />
          <directionalLight color={0xffe0bd} intensity={0.6} position={[3, 1, 1.5]} />
        </>,
        lanternScene,
      )}
    </>
  );
}
