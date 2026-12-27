// The lantern's paper, the softer one the founder chose on 2026-12-02: ivory, lit from inside so it is
// brightest round the bulb a little below the middle and dimmer and warmer toward the edge, with thin
// darker lines where the ribs and panel seams block the light, and the app's face on its front as soft
// brushed ink with the paper's glow darkened under it.
import { Color, DataTexture, DoubleSide, MeshStandardMaterial, type Texture } from 'three';
import { FACE_RISE, FACE_SCALE } from './lantern-face';

type Shader = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string };
/** `ink` is how much of the face shows, 0 to 1: at the header's size it is off. */
export type PaperInputs = { face: { value: Texture }; ribs: { value: Texture }; ink: { value: number } };

/** The shader patch, apart from the material so a test can run it on text. */
export function patchPaperShader(shader: Shader, inputs: PaperInputs): void {
  shader.uniforms.uFace = inputs.face;
  shader.uniforms.uRibs = inputs.ribs;
  shader.uniforms.uInk = inputs.ink;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 vObj; varying vec2 vPuv;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vPuv = uv;');
  shader.fragmentShader = shader.fragmentShader
    .replace(
      '#include <common>',
      `#include <common>
      varying vec3 vObj; varying vec2 vPuv; uniform sampler2D uFace, uRibs; uniform float uInk;
      #define FACE_SCALE ${FACE_SCALE.toFixed(2)}
      #define FACE_RISE ${FACE_RISE.toFixed(3)}
      float faceInk(vec2 p) { return texture2D(uFace, p * 0.5 / FACE_SCALE + vec2(0.5, 0.5 + FACE_RISE)).a; }`,
    )
    .replace(
      '#include <map_fragment>',
      `#include <map_fragment>
      float rib = texture2D(uRibs, vPuv).r;
      // The front is +Z. The ink is read four more times a hair to each side, so it is soft, as if brushed.
      float front = step(0.0, vObj.z);
      float ink = uInk * front * (faceInk(vObj.xy) * 0.5 + 0.125 * (faceInk(vObj.xy + vec2(0.006, 0.0)) + faceInk(vObj.xy - vec2(0.006, 0.0)) + faceInk(vObj.xy + vec2(0.0, 0.006)) + faceInk(vObj.xy - vec2(0.0, 0.006))));
      diffuseColor.rgb *= mix(0.8, 1.0, rib);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.085, 0.04, 0.02), ink * 0.93);`,
    )
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      // Brightest round the bulb, a little below the middle; dimmer and warmer toward the edge.
      vec2 toBulb = vObj.xy - vec2(0.0, -0.12);
      float bulb = exp(-1.5 * dot(toBulb, toBulb));
      totalEmissiveRadiance *= rib * mix(vec3(0.5, 0.4, 0.28), vec3(1.25, 1.12, 0.92), bulb) * (1.0 - ink * 0.93);`,
    );
}

/**
 * The paper material, and the two textures it reads through holders: the face comes after the paper,
 * so until it is set the ink is clear (one clear pixel, since a missing texture would read as solid
 * ink), and the rib map is set when it has loaded.
 */
export function createPaper(map: Texture, ribs: Texture): { material: MeshStandardMaterial; inputs: PaperInputs } {
  const clear = new DataTexture(new Uint8Array(4), 1, 1);
  clear.needsUpdate = true;
  const inputs: PaperInputs = { face: { value: clear }, ribs: { value: ribs }, ink: { value: 1 } };
  const material = new MeshStandardMaterial({ map, color: new Color(0xfff6e6), emissive: new Color(0xffd9a0), emissiveMap: map, emissiveIntensity: 0.62, roughness: 0.95, side: DoubleSide });
  material.onBeforeCompile = (shader) => patchPaperShader(shader, inputs);
  material.customProgramCacheKey = () => 'lantern-paper-soft-v2';
  return { material, inputs };
}
