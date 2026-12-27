// The skyline on the stage (#1383): over clip 3's hold on the city, the clip's own frame breaks into round
// dots and settles into colour-cycled pixel art. docs/adr/landing-and-waitlist.md section 11, "Amended
// 2026-12-26: the skyline".
//
// The clip player (components/stage/Film.tsx) mounts <PixelSkyline> where it draws clip 3: a quad that
// fills the screen with the clip's own cover fit (`range`) and crop, drawn just over the clip, so it passes
// through the same post chain and its dots start from exactly the frame on the screen. It reads the clip's
// current time from `clipTime`; the player holds that before the turn while clip 3 is not drawn.
// The stills layout (Reduce Motion, no WebGL and the rest, lib/quality.ts) never mounts the stage, so it
// keeps clip 3's poster; if the art does not arrive, nothing is drawn and the clip's frame stays.
import { useFrame, useLoader } from '@react-three/fiber';
import { useEffect, useMemo, useRef, type RefObject } from 'react';
import { LinearFilter, LinearMipmapLinearFilter, Loader, ShaderMaterial, SRGBColorSpace, VideoTexture, type Mesh } from 'three';
import { paletteAt, splitLevels, type PixelArt } from '../../lib/pixel-table';
import { loadSkyline, skylineShown, skylineTurn } from '../../lib/pixel-skyline';
import { PIXEL_GLSL, usePixelTextures } from './pixel-table';

/**
 * Reads one shape's skyline art for `useLoader`, keyed `skyline-wide` or `skyline-small`. Resolves null if it does not
 * arrive. The key is its own: useLoader's cache is keyed by the input alone, so a bare 'wide' was handed the pixel
 * table's art, which is loaded first under that key.
 */
export const skylineKey = (shape: 'wide' | 'small') => `skyline-${shape}`;
export class SkylineArtLoader extends Loader<PixelArt | null, string> {
  load(key: string, onLoad: (art: PixelArt | null) => void, _progress?: unknown, onError?: (e: unknown) => void) {
    loadSkyline(key === skylineKey('small') ? 'small' : 'wide').then(onLoad, onError);
  }
}

/**
 * The skyline's colour: the pixel table's own cells and dots (PIXEL_GLSL), with the clip's frame as the
 * photograph. Its reveal runs backwards, from all photograph to all art, on skylineTurn.
 */
export const SKYLINE_GLSL = /* glsl */ `
vec3 pixelSkyline(vec2 uv) { return pixelTable(uv); }
`;

// Written straight in clip space, as the clip's own quad is (components/stage/veil.ts). vMapUv is the point of
// the full 1280 by 720 frame, where the art lies: the cover fit picks the part of the video on the screen and
// the crop places the phone set's middle columns on the full frame.
const VERTEX = /* glsl */ `
uniform vec2 uRange;
uniform vec2 uCrop;
varying vec2 vMapUv;
void main() {
  vec2 v = vec2(0.5) + (uv - 0.5) * uRange;
  vMapUv = vec2(uCrop.x + v.x * uCrop.y, v.y);
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const FRAGMENT = /* glsl */ `
uniform sampler2D map;
uniform float uLight;
varying vec2 vMapUv;
${PIXEL_GLSL}
${SKYLINE_GLSL}
void main() {
  gl_FragColor = vec4(pixelSkyline(vMapUv) * uLight, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

type Props = {
  /** Clip 3's video element, the one the player draws. */
  video: HTMLVideoElement;
  /** Clip 3's current time in seconds, written by the player each frame. */
  clipTime: RefObject<number>;
  shape: 'wide' | 'small';
  /** The share of the video seen on each axis (the clip's cover fit), written by the player each frame. */
  range: RefObject<readonly [number, number]>;
  /** The part of the full frame the video holds, as offset and scale on x: [0, 1] for the wide set, the middle columns for the phone set. */
  crop: readonly [number, number];
  /** Clip 3's brightness, 0 to 1, written by the player each frame, so the art goes down to dark with the clip. */
  light: RefObject<number>;
  /** Matches the clip quad's own setting, so the skyline and the footage meet the post chain alike. */
  toneMapped?: boolean;
  renderOrder?: number;
};

export function PixelSkyline({ video, clipTime, shape, range, crop, light, toneMapped = false, renderOrder = 1 }: Props) {
  const art = useLoader(SkylineArtLoader, skylineKey(shape));
  const textures = usePixelTextures(art);
  // Its own texture of the clip, mipmapped, so a coarse cell shows the frame averaged over its size.
  // The player's texture is left as it is.
  const photo = useMemo(() => {
    const t = new VideoTexture(video);
    t.colorSpace = SRGBColorSpace;
    t.generateMipmaps = true;
    t.minFilter = LinearMipmapLinearFilter;
    t.magFilter = LinearFilter;
    return t;
  }, [video]);
  // A scrubbed clip is paused and only seeked, and a paused video does not hand the texture new frames
  // in every browser, so each finished seek marks it for upload.
  useEffect(() => {
    const seeked = () => {
      photo.needsUpdate = true;
    };
    video.addEventListener('seeked', seeked);
    return () => {
      video.removeEventListener('seeked', seeked);
      photo.dispose();
    };
  }, [photo, video]);
  const material = useMemo(() => {
    if (!art || !textures) return null;
    // The photograph's width over the full frame, for the mip level a cell reads: the phone set holds only the middle columns.
    const photoWidth = (video.videoWidth || 1280) / crop[1];
    return new ShaderMaterial({
      uniforms: {
        map: { value: photo },
        uPixelIndex: { value: textures.index },
        uPixelPalette: { value: textures.palette },
        uPixelArt: { value: [art.width, art.height] },
        uPixelPhotoWidth: { value: photoWidth },
        uPixelLevels: { value: splitLevels(photoWidth, art.width) },
        uPixelReveal: { value: 0 },
        uPixelCrop: { value: [...crop] },
        uRange: { value: [1, 1] },
        uCrop: { value: [...crop] },
        uLight: { value: 1 },
      },
      defines: { PIXEL_DECODE_PHOTO: '', PIXEL_PHOTO_CROP: '' },
      vertexShader: VERTEX,
      fragmentShader: FRAGMENT,
      toneMapped,
      depthTest: false,
      depthWrite: false,
      // The clip's quad is transparent, and three draws every opaque object before any transparent one whatever its
      // render order, so an opaque skyline was painted over by the clip. Transparent, it sorts by render order, just
      // over the clip; it writes an alpha of 1, so nothing shows through it.
      transparent: true,
    });
  }, [art, textures, photo, video, toneMapped, crop]);
  useEffect(() => () => material?.dispose(), [material]);
  const mesh = useRef<Mesh>(null);
  useFrame((state) => {
    if (!material || !art || !textures || !mesh.current) return;
    const t = clipTime.current ?? 0;
    const shown = skylineShown(t);
    mesh.current.visible = shown;
    if (!shown) return;
    material.uniforms.uRange.value = [...range.current];
    material.uniforms.uLight.value = light.current ?? 1;
    material.uniforms.uPixelReveal.value = skylineTurn(t, material.uniforms.uPixelLevels.value as number);
    paletteAt(art, state.clock.elapsedTime, 0, textures.palette.image.data as Uint8Array);
    textures.palette.needsUpdate = true;
  });
  if (!material) return null;
  return (
    <mesh ref={mesh} material={material} renderOrder={renderOrder} visible={false} frustumCulled={false}>
      <planeGeometry args={[2, 2]} />
    </mesh>
  );
}
