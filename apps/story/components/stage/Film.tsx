// The four filmed clips of beats C1 to C4, drawn (#1385; docs/adr/landing-and-waitlist.md section 11, "The player
// (#1385)"). Each clip is one full-screen quad, cover-fitted, whose shader keys the flat green inside each tracked screen
// and draws the approved screen there through that frame's corners. Which clip shows, how far through it is and how it
// comes up out of the dark come from lib/film.ts; this keeps the video elements, seeks them and hands their frames to
// the GPU. Clip 3 carries the skyline (components/stage/pixel-skyline.tsx) on its last shot.
//
// A video here is never played, only sought, one seek in flight at a time (lib/clip-seek.ts). Each landed
// frame is copied into a canvas once the browser has presented it, so the
// picture never flashes back to the poster or shows a frame mid-decode, and the corners used are those of the frame
// that landed, never the one asked for, so a screen never swims off its glass while a seek is in flight.
import { useFrame, useThree } from '@react-three/fiber';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, Matrix3, SRGBColorSpace, TextureLoader, Vector2, type Mesh, type PlaneGeometry, type ShaderMaterial, type Texture } from 'three';
import { aspectOf } from '../../lib/aspect';
import { SeekQueue } from '../../lib/clip-seek';
import { CLIP_ASPECT, FILMS, FILM_PHONE_SIZE, FILM_SIZE, PHONE_ASPECT, coverRange, SKYLINE_CLIP, filmFrame, filmFrameTime, filmShows, filmWanted, frameCrop, skylineClock, frameToScreen, landedFrame, screensAt, type FilmClip, type FilmData } from '../../lib/film';
import { inMemory, local } from '../../lib/preload';
import { BLEED, FILM_KEY_GLSL } from '../../lib/film-key';
import { PixelSkyline } from './pixel-skyline';
import { useScrub } from './scrub';
import { createVeil } from './veil';

/** Under the home cluster's clips (600 and up), over the sets. */
const ORDER = 590;
/** At most two screens on one frame: the guardians' phones side by side in clip 3. */
const SCREENS = 2;

/**
 * The key and the screens. `uRange` is the share of the video seen on each axis (cover fit) and `uCrop` the part of the
 * full frame the video holds (offset and scale on x), so a point of the phone set is placed on the full frame, where the
 * corners are. For each screen, `uH` takes a point of the frame (y down) to the screenshot's unit square. In and just
 * round the rounded display the green comes out and the screen goes in (lib/film-key.ts), so a thumb the comp left in
 * front stays in front. A screen still off is the comp's dark glass.
 */
const FRAGMENT = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uMap;
uniform vec2 uRange;
uniform vec2 uCrop;
uniform float uOpacity;
uniform float uLight;
uniform float uRaw;
uniform mat3 uH[${SCREENS}];
uniform vec2 uRows[${SCREENS}];
uniform float uOn[${SCREENS}];
uniform sampler2D uUi0;
uniform sampler2D uUi1;
uniform vec3 uUiSize;
vec3 srgbToLinear(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
${FILM_KEY_GLSL}
// Signed distance to the display's rounded edge, in screenshot pixels: negative inside.
float display(vec2 p, vec2 rows) {
  float r = uUiSize.z;
  vec2 lo = vec2(0.0, rows.x) + r;
  vec2 hi = vec2(uUiSize.x, rows.y) - r;
  vec2 d = max(lo - p, p - hi);
  return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
}
vec3 screenAt(int i, vec2 frame, vec3 base) {
  if (uOn[i] < 0.5) return base;
  vec3 h = (i == 0 ? uH[0] : uH[1]) * vec3(frame, 1.0);
  vec2 uv = h.xy / h.z;
  vec2 rows = i == 0 ? uRows[0] : uRows[1];
  vec2 p = vec2(uv.x * uUiSize.x, rows.x + uv.y * (rows.y - rows.x));
  float outside = display(p, rows) / uUiSize.x;
  if (outside > ${BLEED[1].toFixed(4)}) return base;
  vec2 t = vec2(p.x / uUiSize.x, 1.0 - p.y / uUiSize.y);
  vec3 s = i == 0 ? texture2D(uUi0, t).rgb : texture2D(uUi1, t).rgb;
  // Off: the comp's dark glass (6 of 255). On: the screenshot at 0.85, as gcomp2.py drew the preview.
  s = uOn[i] < 1.5 ? vec3(6.0 / 255.0) : s * 0.85;
  return keyed(base, s, outside);
}
void main() {
  vec2 uv = vec2(0.5) + (vUv - 0.5) * uRange;
  vec3 c = texture2D(uMap, uv).rgb;
  vec3 col = c;
  if (uRaw > 0.5) {
    vec2 frame = vec2(uCrop.x + uv.x * uCrop.y, 1.0 - uv.y);
    col = screenAt(0, frame, col);
    col = screenAt(1, frame, col);
    col = srgbToLinear(clamp(col, 0.0, 1.0));
  }
  gl_FragColor = vec4(col * uLight, uOpacity);
}`;

type Built = {
  clip: FilmClip;
  veil: Mesh<PlaneGeometry, ShaderMaterial>;
  video: HTMLVideoElement | null;
  canvas: HTMLCanvasElement | null;
  texture: CanvasTexture | null;
  poster: Texture | null;
  data: FilmData | null;
  ui: Texture[];
  queue: SeekQueue | null;
  frame: number;
  /** The frame the canvas holds, whose corners are drawn. */
  shown: number;
  failed: boolean;
  drawn: boolean;
};

// ---------- phones: unlock the videos on the first touch ----------

const live = new Set<HTMLVideoElement>();
let unlocked = false;
const GESTURES = ['touchend', 'pointerup', 'keydown', 'click'] as const;

function poke(v: HTMLVideoElement) {
  const p = v.play();
  if (p) void p.then(() => v.pause()).catch(() => undefined);
  else v.pause();
}

function armUnlock() {
  if (unlocked || typeof window === 'undefined') return;
  const go = () => {
    unlocked = true;
    for (const g of GESTURES) window.removeEventListener(g, go);
    for (const v of live) if (v.readyState < 2) poke(v);
  };
  for (const g of GESTURES) window.addEventListener(g, go, { passive: true });
}

function makeVideo(src: string): HTMLVideoElement {
  const v = document.createElement('video');
  v.muted = true;
  v.playsInline = true;
  v.setAttribute('playsinline', '');
  v.setAttribute('webkit-playsinline', '');
  v.loop = false;
  v.preload = 'auto';
  v.src = local(src);
  live.add(v);
  armUnlock();
  if (unlocked) poke(v);
  v.load();
  return v;
}

function release(b: Built) {
  if (b.video) {
    live.delete(b.video);
    b.video.pause();
    b.video.removeAttribute('src');
    b.video.load();
  }
  b.texture?.dispose();
  for (const t of b.ui) t.dispose();
  b.ui = [];
  b.video = null;
  b.canvas = null;
  b.texture = null;
  b.queue = null;
  b.frame = -1;
  b.shown = -1;
  b.failed = false;
  b.drawn = false;
}

function loadUi(src: string): Texture {
  const t = new TextureLoader().load(src);
  // Mipmapped, so a screenshot shrunk onto a small glass is averaged and does not shimmer (gcomp2.py's area filter). Its
  // values stay as the file has them: the shader works in the video's sRGB values and decodes once at the end.
  t.generateMipmaps = true;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 4;
  return t;
}

export function Film({ phone }: { phone: boolean }) {
  const scrub = useScrub();
  const size = useThree((s) => s.size);
  const built = useMemo<Built[]>(
    () =>
      FILMS.map((clip, i) => ({
        clip,
        veil: createVeil(
          FRAGMENT,
          {
            uMap: { value: null },
            uRange: { value: [1, 1] },
            uCrop: { value: [0, 1] },
            uOpacity: { value: 0 },
            uLight: { value: 1 },
            uRaw: { value: 0 },
            uH: { value: [new Matrix3(), new Matrix3()] },
            uRows: { value: [new Vector2(0, 2556), new Vector2(0, 2556)] },
            uOn: { value: [0, 0] },
            uUi0: { value: null },
            uUi1: { value: null },
            uUiSize: { value: [1179, 2556, 1179 * 0.14] },
          },
          ORDER + i,
        ),
        video: null,
        canvas: null,
        texture: null,
        poster: null,
        data: null,
        ui: [],
        queue: null,
        frame: -1,
        shown: -1,
        failed: false,
        drawn: false,
      })),
    [],
  );
  // Clip 3's element and time for the skyline, and the fit it is drawn with.
  const [skylineVideo, setSkylineVideo] = useState<HTMLVideoElement | null>(null);
  const skylineTime = useRef(-1);
  const skylineRange = useRef<readonly [number, number]>([1, 1]);
  const skylineLight = useRef(1);
  const crop = useMemo(() => frameCrop(phone), [phone]);

  useEffect(
    () => () => {
      built.forEach((b) => {
        release(b);
        b.poster?.dispose();
        b.veil.geometry.dispose();
        b.veil.material.dispose();
      });
    },
    [built],
  );

  useFrame((state) => {
    const { t, film } = scrub.current;
    const now = performance.now();
    const aspect = aspectOf(state.size.width ? state.size : size, { width: window.innerWidth, height: window.innerHeight });
    const shows = filmShows(t, film.ready);
    const range = coverRange(aspect, phone ? PHONE_ASPECT : CLIP_ASPECT);
    skylineRange.current = range;
    built.forEach((b, i) => {
      const { clip, veil } = b;
      const want = filmWanted(i, t, film.ready);
      const src = phone ? clip.videoSmall : clip.video;
      // A video the network dropped, or that has shown nothing yet, is played from memory once its file is in.
      if (want && b.video && (b.failed || !b.drawn) && inMemory(src) && !b.video.src.startsWith('blob:')) {
        if (i === SKYLINE_CLIP) setSkylineVideo(null);
        release(b);
      }
      if (want && !b.video && !b.failed) {
        const video = makeVideo(src);
        const queue = new SeekQueue(video);
        const canvas = document.createElement('canvas');
        [canvas.width, canvas.height] = phone ? FILM_PHONE_SIZE : FILM_SIZE;
        const ctx = canvas.getContext('2d', { alpha: false });
        const texture = new CanvasTexture(canvas);
        texture.minFilter = texture.magFilter = LinearFilter;
        texture.generateMipmaps = false;
        const copy = () => {
          if (!ctx || video.readyState < 2 || video.seeking) return;
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          texture.needsUpdate = true;
          b.shown = landedFrame(i, video.currentTime);
          b.drawn = true;
        };
        const rvfc = (video as HTMLVideoElement & { requestVideoFrameCallback?: (cb: () => void) => number }).requestVideoFrameCallback?.bind(video);
        video.addEventListener('seeked', () => {
          queue.landed(performance.now());
          if (rvfc) {
            rvfc(copy);
            window.setTimeout(copy, 120);
          } else copy();
        });
        video.addEventListener('loadeddata', copy);
        video.addEventListener('error', () => {
          b.failed = true;
        });
        b.video = video;
        b.canvas = canvas;
        b.queue = queue;
        b.texture = texture;
        if (!b.poster) {
          b.poster = new TextureLoader().load(phone ? clip.posterSmall : clip.poster);
          b.poster.colorSpace = SRGBColorSpace;
        }
        if (!b.data)
          void fetch(local(clip.data))
            .then((r) => (r.ok ? (r.json() as Promise<FilmData>) : null))
            .then((d) => {
              b.data = d;
            })
            .catch(() => undefined);
        if (i === SKYLINE_CLIP) setSkylineVideo(video);
      } else if (!want && (b.video || b.failed)) {
        if (i === SKYLINE_CLIP) setSkylineVideo(null);
        release(b);
      }
      // The screenshots, once the screens file is in and while the clip is held.
      if (b.video && b.data && b.ui.length === 0) b.ui = b.data.images.map(loadUi);

      const video = b.video;
      const hasFrame = !!video && !b.failed && video.readyState >= 1;
      film.ready[i] = b.drawn || !!b.poster?.image;
      const show = shows[i];
      if (video && b.queue) {
        if (!video.paused) video.pause();
        b.queue.tick(now);
        const frame = filmFrame(i, show.time);
        if (hasFrame && frame !== b.frame && show.opacity > 0) {
          b.frame = frame;
          b.queue.request(filmFrameTime(frame), now);
        }
      }
      if (i === SKYLINE_CLIP) {
        skylineTime.current = show.opacity > 0 && b.drawn ? skylineClock(t) : -1;
        skylineLight.current = show.light;
      }
      const map = b.drawn && b.texture ? b.texture : b.poster?.image ? b.poster : null;
      veil.visible = show.opacity > 0 && map !== null;
      if (!veil.visible) return;
      const u = veil.material.uniforms;
      u.uMap.value = map;
      u.uRange.value = range;
      u.uCrop.value = crop;
      u.uOpacity.value = show.opacity;
      u.uLight.value = show.light;
      // The poster already has its screen drawn in; the video's frames are keyed and drawn here.
      const raw = map === b.texture;
      u.uRaw.value = raw ? 1 : 0;
      const on = u.uOn.value as number[];
      on[0] = on[1] = 0;
      if (!raw || !b.data) return;
      screensAt(b.data, b.shown)
        .slice(0, SCREENS)
        .forEach((s, k) => {
          // A screenshot still on its way draws as the dark glass, so the green never shows.
          const ui = s.image >= 0 ? b.ui[s.image] : undefined;
          const lit = !!ui?.image;
          const m = frameToScreen(s.corners);
          (u.uH.value as Matrix3[])[k].set(m[0], m[1], m[2], m[3], m[4], m[5], m[6], m[7], m[8]);
          (u.uRows.value as Vector2[])[k].set(s.rows[0], s.rows[1]);
          on[k] = lit ? 2 : 1;
          if (lit) u[k === 0 ? 'uUi0' : 'uUi1'].value = ui;
        });
    });
  });
  return (
    <>
      {built.map((b) => (
        <primitive key={b.clip.id} object={b.veil} />
      ))}
      {skylineVideo ? (
        <Suspense fallback={null}>
          <PixelSkyline video={skylineVideo} clipTime={skylineTime} shape={phone ? 'small' : 'wide'} range={skylineRange} crop={crop} light={skylineLight} renderOrder={ORDER + SKYLINE_CLIP + 0.5} />
        </Suspense>
      ) : null}
    </>
  );
}
