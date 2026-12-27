// The caps (#1061): satin navy, soft clearcoat, a faint warm edge that reads brown-orange, not purple.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BufferAttribute, BufferGeometry, MeshPhysicalMaterial } from 'three';
import { RING_FAR, RING_NEAR, createCapMaterial, edgeWeight, patchCapShader, weighCap } from '../lib/lantern-caps';

describe('the cap material', () => {
  const { material } = createCapMaterial();
  it('is satin navy with a soft clearcoat', () => {
    expect(material).toBeInstanceOf(MeshPhysicalMaterial);
    expect(material.color.getHex()).toBe(0x3a4766);
    expect(material.roughness).toBeGreaterThan(0.3);
    expect(material.clearcoat).toBeGreaterThan(0);
    expect(material.clearcoat).toBeLessThanOrEqual(0.6);
    expect(material.metalness).toBe(0);
    expect(material.vertexColors).toBe(true);
  });
  it('raises the base colour toward a warm brown in the lowest fifth, and adds no orange glow over the blue', () => {
    const shader = { uniforms: {}, vertexShader: '#include <common>\n#include <begin_vertex>', fragmentShader: '#include <common>\n#include <color_fragment>\n#include <emissivemap_fragment>' };
    patchCapShader(shader, { value: 1 });
    expect(shader.fragmentShader).toContain('smoothstep(0.8, 1.0, vEdge)');
    expect(shader.fragmentShader).toContain('diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.22, 0.095, 0.035)');
    expect(shader.fragmentShader).not.toContain('totalEmissiveRadiance =');
    // Red well above green, green well above blue: a brown, with too little blue to turn purple.
    const [r, g, b] = [0.22, 0.095, 0.035];
    expect(r).toBeGreaterThan(g * 2);
    expect(g).toBeGreaterThan(b * 2.5);
    expect(shader.uniforms).toHaveProperty('uLit');
    expect(shader.vertexShader).toContain('vEdge = color.r');
  });
});

describe('the warm edge', () => {
  it('is full at the paper and gone at the ring far lip', () => {
    expect(edgeWeight(RING_NEAR)).toBe(1);
    expect(edgeWeight(RING_FAR)).toBe(0);
    expect(edgeWeight(0.5)).toBe(1);
    expect(edgeWeight(2)).toBe(0);
  });
  it('is the same on the top cap and the bottom cap', () => {
    expect(edgeWeight(-1)).toBe(edgeWeight(1));
  });
  it('is written into each cap vertex as a colour', () => {
    const g = new BufferGeometry();
    g.setAttribute('position', new BufferAttribute(new Float32Array([0, RING_NEAR, 0, 0, RING_FAR, 0]), 3));
    weighCap(g);
    Array.from(g.attributes.color.array).forEach((v, i) => expect(v).toBeCloseTo(i < 3 ? 1 : 0, 5));
  });
});

describe('the lantern pass lights', () => {
  const src = readFileSync(join(__dirname, '..', 'components', 'stage', 'Lantern.tsx'), 'utf8');
  it('has the sketch side lights, a cool one from the left and a warm one from the right, at low strength', () => {
    expect(src).toMatch(/directionalLight color=\{0xdfe8ff\} intensity=\{0\.\d+\} position=\{\[-3,/);
    expect(src).toMatch(/directionalLight color=\{0xffe0bd\} intensity=\{0\.\d+\} position=\{\[3,/);
  });
});
