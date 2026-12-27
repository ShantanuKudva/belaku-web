// The sets of the first cluster. Each material keeps its photograph as its own light (emissive,
// scaled by the cluster's light for that set) and takes the lantern's warm pool on top through the
// diffuse term, so lowering the set's own light leaves only what the lantern reaches.
import { useFrame, useLoader } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import { useEffect, useMemo } from 'react';
import { Color, MeshStandardMaterial, SRGBColorSpace, type Texture } from 'three';
import { lanternState, lightAt } from '../../lib/demo';
import { tableHidden } from '../../lib/end';
import { paletteAt, revealAt, splitLevels, stirStep, type PixelArt } from '../../lib/pixel-table';
import { streetLight } from '../../lib/second';
import { streetReach } from '../../lib/lights';
import { UNDO_NEUTRAL_GLSL } from '../../lib/tone';
import { buildStreet, streetProjector } from '../../lib/street';
import { useScrub } from './scrub';
import { PIXEL_GLSL, PixelArtLoader, usePixelTextures, useStir } from './pixel-table';

/** Diffuse gain, so the lantern's pool shows on a photograph that is mostly dark. */
export const GAIN = 2.2;

export const asPhoto = (t: Texture | Texture[]) => {
  for (const x of Array.isArray(t) ? t : [t]) x.colorSpace = SRGBColorSpace;
};

/** Past this point of the cluster the table is gone into the dark (lanternState's world), so its palette is left still. */
const TABLE_GONE = 0.45;

/**
 * One material per photograph, shared by every plane of its set, and its light each frame. The table
 * may bring its pixel art (#1381): its colour then comes from the art's palette until it takes shape.
 */
function usePhotoMaterial(src: string, own: 'table' | 'street', art: PixelArt | null = null) {
  const map = useTexture(src, asPhoto);
  const undo = useMemo(() => ({ value: 0 }), []);
  const textures = usePixelTextures(art);
  const pixel = useMemo(
    () =>
      art && textures
        ? {
            uPixelIndex: { value: textures.index },
            uPixelPalette: { value: textures.palette },
            uPixelArt: { value: [art.width, art.height] },
            uPixelPhotoWidth: { value: (map.image as { width: number }).width },
            uPixelLevels: { value: splitLevels((map.image as { width: number }).width, art.width) },
            uPixelReveal: { value: 0 },
          }
        : null,
    [art, textures, map],
  );
  const scrub = useScrub();
  const stir = useStir(own === 'table' && !!art, scrub, TABLE_GONE);
  const material = useMemo(() => {
    const m = new MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 1, color: new Color(GAIN, GAIN, GAIN), roughness: 1, metalness: 0 });
    if (own === 'table') {
      // On the first frame the table gives back the photograph through the tone mapping, so it matches
      // beat 1's still under the canvas (lib/tone.ts).
      m.onBeforeCompile = (shader) => {
        shader.uniforms.uUndo = undo;
        if (pixel) Object.assign(shader.uniforms, pixel);
        let fs = shader.fragmentShader.replace('#include <common>', `#include <common>\nuniform float uUndo;\n${UNDO_NEUTRAL_GLSL}`);
        // After the map's own declaration, since the pixel code reads the photograph as `map`.
        if (pixel) fs = fs.replace('#include <map_pars_fragment>', `#include <map_pars_fragment>\n${PIXEL_GLSL}`);
        // With pixel art, the art (or, as it takes shape, the photograph) is both the diffuse colour and the table's own light.
        if (pixel)
          fs = fs
            .replace('#include <map_fragment>', 'vec3 pixelColour = pixelTable(vMapUv);\ndiffuseColor.rgb *= pixelColour;')
            .replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance *= pixelColour;');
        shader.fragmentShader = fs.replace(/(totalEmissiveRadiance \*= pixelColour;|#include <emissivemap_fragment>)/, '$1\ntotalEmissiveRadiance = mix(totalEmissiveRadiance, undoNeutral(totalEmissiveRadiance), uUndo);');
      };
      m.customProgramCacheKey = () => (pixel ? 'table-pixel' : 'table-undo-tone');
    }
    return m;
  }, [map, own, undo, pixel]);
  useEffect(() => () => material.dispose(), [material]);
  useFrame((state, delta) => {
    const { p, q, t } = scrub.current;
    if (pixel && art && textures) {
      stir.current = stirStep(stir.current, Math.min(0.05, delta));
      pixel.uPixelReveal.value = revealAt(lanternState(p).lift, pixel.uPixelLevels.value);
      if (p < TABLE_GONE) {
        paletteAt(art, state.clock.elapsedTime, stir.current.angle, textures.palette.image.data as Uint8Array);
        textures.palette.needsUpdate = true;
      }
    }
    const l = lightAt(p);
    // The dark stretch's light falls to black as the camera reaches its far end (beat 4 begins).
    const fade = own === 'street' ? streetLight(q) : 1;
    material.emissiveIntensity = own === 'table' ? l.table : l[own] * fade;
    // The table is not drawn once the filmed clips begin (lib/end.ts).
    if (own === 'table') material.visible = !tableHidden(t);
    undo.value = own === 'table' ? l.undoTone : 0;
    if (own === 'street') {
      // Not drawn at all until its moment, so no shape of it shows in beat 2, then lit up to its full gain.
      const reach = streetReach(p);
      material.visible = reach > 0 && fade > 0;
      material.color.setScalar(GAIN * reach * fade);
    }
  });
  return material;
}

/**
 * Set 1: the table, top down. A top-down still is a flat plane at y = 0, and exact. Its pixel art is the
 * shape that matches the still's size; if the art does not arrive the table is the photograph.
 */
export function TableSet({ src, pixel }: { src: string; pixel: 'wide' | 'small' }) {
  const art = useLoader(PixelArtLoader, pixel);
  const material = usePhotoMaterial(src, 'table', art);
  return (
    <mesh rotation-x={-Math.PI / 2} material={material}>
      {/* 2.4 by 1.848 matches the still's proportions. */}
      <planeGeometry args={[2.4, 1.848]} />
    </mesh>
  );
}

/** Set 2: the dark stretch, a photograph projected onto the road, the wall, the fence and the far end. */
export function StreetSet({ src }: { src: string }) {
  const material = usePhotoMaterial(src, 'street');
  const street = useMemo(() => buildStreet(streetProjector()), []);
  useEffect(() => () => Object.values(street).forEach((g) => g.dispose()), [street]);
  return (
    <group>
      {Object.entries(street).map(([name, geometry]) => (
        <mesh key={name} geometry={geometry} material={material} />
      ))}
    </group>
  );
}
