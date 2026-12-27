// A quad that fills the screen whatever the camera does: its vertices are written straight in clip space. It
// draws over the sets (a high render order, no depth) and under the lantern, which has its own pass. The paper,
// the cream and the door's warm glow are veils.
import { AdditiveBlending, Mesh, PlaneGeometry, ShaderMaterial, type IUniform } from 'three';

const VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export function createVeil(fragment: string, uniforms: Record<string, IUniform>, order: number, additive = false): Mesh<PlaneGeometry, ShaderMaterial> {
  const material = new ShaderMaterial({ vertexShader: VERTEX, fragmentShader: fragment, uniforms, transparent: true, depthTest: false, depthWrite: false });
  if (additive) material.blending = AdditiveBlending;
  // The two-by-two plane spans clip space exactly.
  const mesh = new Mesh(new PlaneGeometry(2, 2), material);
  mesh.frustumCulled = false;
  mesh.renderOrder = order;
  mesh.visible = false;
  return mesh;
}
