// The lantern's caps: open rings (#914) in satin navy with a soft clearcoat, and a faint warm edge
// where each ring meets the lit paper. A vertex's height says how close it is to the paper, so the
// warmth is carried as a vertex colour: 1 at the paper's edge, 0 at the ring's far lip.
import { BufferAttribute, Color, DoubleSide, MeshPhysicalMaterial, type BufferGeometry, type Mesh, type Object3D } from 'three';

/** Where the ring starts, next to the paper, and where its far lip is, in mesh units up the globe. */
export const RING_NEAR = 0.92;
export const RING_FAR = 1.06;

/** 1 at the paper's edge, falling to 0 at the far lip: the weight of the warm edge at height `y`. */
export const edgeWeight = (y: number): number => 1 - Math.min(1, Math.max(0, (Math.abs(y) - RING_NEAR) / (RING_FAR - RING_NEAR)));

/** Gives a cap its warm-edge weights, one per vertex, in the colour attribute the material reads. */
export function weighCap(geometry: BufferGeometry): void {
  const p = geometry.attributes.position;
  const w = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) w.fill(edgeWeight(p.getY(i)), i * 3, i * 3 + 3);
  geometry.setAttribute('color', new BufferAttribute(w, 3));
}

/**
 * The warm of the paper's light on the ring, in linear colour: a brown, not an orange. An orange
 * glow added to navy read as dark purple in the first sketch, so nothing is added over the blue.
 * The wall's own colour is raised toward this brown in its lowest fifth only, and fades up from there.
 */
const WARM = 'vec3(0.22, 0.095, 0.035)';

type Shader = { uniforms: Record<string, unknown>; vertexShader: string; fragmentShader: string };

/** The shader patch, apart from the material so a test can run it on text. */
export function patchCapShader(shader: Shader, lit: { value: number }): void {
  shader.uniforms.uLit = lit;
  shader.vertexShader = shader.vertexShader
    .replace('#include <common>', '#include <common>\nvarying float vEdge;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = color.r;');
  shader.fragmentShader = shader.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying float vEdge; uniform float uLit;')
    // The vertex colour is the edge weight, not a tint, so the colour chunk is replaced. The warm
    // brown takes over the base colour in the lowest fifth of the wall (weight 0.8 to 1).
    .replace('#include <color_fragment>', `float warm = smoothstep(0.8, 1.0, vEdge) * uLit;\ndiffuseColor.rgb = mix(diffuseColor.rgb, ${WARM}, warm * 0.85);`);
}

/** The cap material, and the uniform that says how lit the paper is, 0 (dark) to 1. */
export function createCapMaterial(): { material: MeshPhysicalMaterial; lit: { value: number } } {
  const material = new MeshPhysicalMaterial({
    color: new Color(0x3a4766),
    roughness: 0.4,
    metalness: 0,
    clearcoat: 0.6,
    clearcoatRoughness: 0.3,
    side: DoubleSide,
    vertexColors: true,
  });
  const lit = { value: 1 };
  material.onBeforeCompile = (shader) => patchCapShader(shader, lit);
  material.customProgramCacheKey = () => 'lantern-cap-v1';
  return { material, lit };
}

/** The cap meshes of a loaded lantern: the ones whose name starts with `cap`. */
export function capMeshes(root: Object3D): Mesh[] {
  const out: Mesh[] = [];
  root.traverse((o) => {
    if ((o as Mesh).isMesh && /^cap/.test(o.name)) out.push(o as Mesh);
  });
  return out;
}
