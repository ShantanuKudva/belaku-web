// The pixel table on the stage (#1381): the table set's colour comes from the pixel art's palette, and the
// art takes shape into the photograph, in round dots, as the lantern lifts.
// docs/adr/landing-and-waitlist.md section 11, "Amended 2026-12-26: the pixel table".
import { useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import {
  DataTexture,
  Loader,
  NearestFilter,
  RedIntegerFormat,
  RGBAFormat,
  SRGBColorSpace,
  UnsignedByteType,
  Vector3,
  type Camera,
} from 'three';
import { TABLE } from '../../lib/demo';
import { CUP, loadPixelArt, stirPush, type PixelArt, type Stir } from '../../lib/pixel-table';

/** Reads one shape's art for `useLoader`, so the stage's first frame waits for it. Resolves null if it does not arrive. */
export class PixelArtLoader extends Loader<PixelArt | null, string> {
  load(shape: string, onLoad: (art: PixelArt | null) => void, _progress?: unknown, onError?: (e: unknown) => void) {
    loadPixelArt(shape === 'small' ? 'small' : 'wide').then(onLoad, onError);
  }
}

/** The GPU side of the art: its indices (8-bit integers, read texel by texel) and a 256 by 1 palette rewritten each frame. */
export function usePixelTextures(art: PixelArt | null) {
  const textures = useMemo(() => {
    if (!art) return null;
    const index = new DataTexture(art.index, art.width, art.height, RedIntegerFormat, UnsignedByteType);
    index.internalFormat = 'R8UI';
    index.magFilter = index.minFilter = NearestFilter;
    index.generateMipmaps = false;
    index.needsUpdate = true;
    const palette = new DataTexture(new Uint8Array(256 * 4), 256, 1, RGBAFormat, UnsignedByteType);
    palette.colorSpace = SRGBColorSpace;
    palette.magFilter = palette.minFilter = NearestFilter;
    palette.generateMipmaps = false;
    palette.needsUpdate = true;
    return { index, palette };
  }, [art]);
  useEffect(
    () => () => {
      textures?.index.dispose();
      textures?.palette.dispose();
    },
    [textures],
  );
  return textures;
}

/**
 * The shader code, put in place of the material's own map and emissive map reads. `map` is the
 * photograph, mipmapped; vMapUv runs 0 to 1 with v up, so the art's rows (top first) are read upside down.
 */
export const PIXEL_GLSL = /* glsl */ `
uniform highp usampler2D uPixelIndex;
uniform sampler2D uPixelPalette;
uniform vec2 uPixelArt;
uniform float uPixelPhotoWidth;
uniform float uPixelLevels;
uniform float uPixelReveal;
float pixelHash(vec2 v) { return fract(sin(dot(v, vec2(12.9898, 78.233))) * 43758.5453); }
// The photograph. Three decodes an sRGB video in its own materials' shaders, not in the texture, so a
// host drawing a video defines PIXEL_DECODE_PHOTO and the decode happens here (the skyline, #1383).
// A host whose video holds only part of the art's frame (the skyline on the phone set, which is the
// middle columns) defines PIXEL_PHOTO_CROP and gives that part as offset and scale on x.
#ifdef PIXEL_PHOTO_CROP
uniform vec2 uPixelCrop;
#endif
vec3 pixelPhoto(vec2 uv, float lod) {
#ifdef PIXEL_PHOTO_CROP
  uv.x = (uv.x - uPixelCrop.x) / uPixelCrop.y;
#endif
  vec3 c = textureLod(map, uv, lod).rgb;
#ifdef PIXEL_DECODE_PHOTO
  c = mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
#endif
  return c;
}
vec3 pixelArtAt(vec2 cell) {
  ivec2 a = ivec2(clamp(cell, vec2(0.0), uPixelArt - 1.0));
  a.y = int(uPixelArt.y) - 1 - a.y;
  uint i = texelFetch(uPixelIndex, a, 0).r;
  return texelFetch(uPixelPalette, ivec2(int(i), 0), 0).rgb;
}
vec3 pixelTable(vec2 uv) {
  vec2 g = uv * uPixelArt;
  vec3 col = pixelArtAt(floor(g));
  // Each cell splits in four at its own moment, a hash of its place; its children show the photograph
  // averaged over their size, until the cells are the photograph's own pixels.
  float cs = 1.0;
  float k = 0.0;
  for (int i = 0; i < 6; i++) {
    if (k >= uPixelLevels) break;
    vec2 parent = floor(g / cs);
    float local = clamp((uPixelReveal - k - pixelHash(parent + k * 17.0) * 0.75) / 0.25, 0.0, 1.0);
    if (local <= 0.0) break;
    cs *= 0.5;
    k += 1.0;
    vec2 centre = (floor(g / cs) + 0.5) * cs / uPixelArt;
    col = pixelPhoto(centre, log2(max(1.0, cs * uPixelPhotoWidth / uPixelArt.x)));
  }
  // Round dots through the whole of it: the squares round into dots as the lantern starts to lift, split
  // finer with the cells, then swell until they touch and the photograph is left. The gap is the cell's
  // colour at 0.18. At rest a dot of 1.5 half-cells covers its whole square, so the art shows plain.
  if (k < uPixelLevels) {
    float rd = smoothstep(0.0, 0.35, uPixelReveal);
    float grow = smoothstep(uPixelLevels - 1.2, uPixelLevels + 0.6, uPixelReveal);
    float R = mix(1.5, mix(0.78, 1.42, grow), rd);
    vec2 cc = (floor(g / cs) + 0.5) * cs;
    float dd = length(g - cc) / (cs * 0.5);
    float edge = max(fwidth(dd), 1e-3);
    col = mix(col, col * 0.18, smoothstep(R - edge, R + edge, dd));
  }
  return col;
}
`;

/** Where the cup is on the screen now, in CSS px, and the coffee's radius there. */
function cupOnScreen(camera: Camera, width: number, height: number) {
  const centre = new Vector3((CUP.u - 0.5) * TABLE.w, 0, (CUP.v - 0.5) * TABLE.d).project(camera);
  const rim = new Vector3((CUP.u - 0.5 + CUP.r) * TABLE.w, 0, (CUP.v - 0.5) * TABLE.d).project(camera);
  const x = ((centre.x + 1) / 2) * width;
  const y = ((1 - centre.y) / 2) * height;
  const r = Math.hypot(((rim.x + 1) / 2) * width - x, ((1 - rim.y) / 2) * height - y);
  return { x, y, r };
}

/**
 * The stir from the pointer or a finger: each move near the cup pushes the crema's speed (lib/pixel-table.ts).
 * The page never stops her scroll for it. It listens only while `enabled`, and stirs only while the
 * cluster's progress is under `goneAt`, where the table is still on the screen.
 */
export function useStir(enabled: boolean, scrub: RefObject<{ p: number }>, goneAt: number) {
  const stir = useRef<Stir>({ angle: 0, speed: 0 });
  const camera = useThree((s) => s.camera);
  const size = useThree((s) => s.size);
  useEffect(() => {
    if (!enabled) return;
    let last: { x: number; y: number; t: number } | null = null;
    const onMove = (e: PointerEvent) => {
      const now = e.timeStamp;
      if (last && scrub.current.p < goneAt) {
        const cup = cupOnScreen(camera, size.width, size.height);
        const dt = Math.max(8, now - last.t) / 1000;
        if (cup.r > 1)
          stir.current = stirPush(stir.current, {
            dx: (e.clientX - cup.x) / cup.r,
            dy: (e.clientY - cup.y) / cup.r,
            vx: (e.clientX - last.x) / cup.r / dt,
            vy: (e.clientY - last.y) / cup.r / dt,
          });
      }
      last = { x: e.clientX, y: e.clientY, t: now };
    };
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => window.removeEventListener('pointermove', onMove);
  }, [camera, size, enabled, scrub, goneAt]);
  return stir;
}
