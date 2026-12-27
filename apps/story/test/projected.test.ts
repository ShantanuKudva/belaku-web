import { BufferAttribute, BufferGeometry, PlaneGeometry, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { makeProjector, projectUVs } from '../lib/projected';
import { STILL, buildStreet, streetProjector } from '../lib/street';

const projector = () => makeProjector({ position: [0, 1.5, -3], lookAt: [-1.48, 4.4, -103], vfov: 45, aspect: 2752 / 1536 });

function pointGeometry(...points: Vector3[]) {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(points.flatMap((p) => p.toArray())), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(points.length * 2), 2));
  return g;
}

describe('a projected set', () => {
  it('gives a vertex the still coordinate it has when seen from the projector', () => {
    const cam = projector();
    const g = new PlaneGeometry(13, 70, 4, 4).rotateX(-Math.PI / 2).translate(-0.1, 0, -39);
    projectUVs(g, cam);
    const pos = g.attributes.position;
    const uv = g.attributes.uv;
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i).project(cam);
      expect(uv.getX(i)).toBeCloseTo((v.x + 1) / 2, 6);
      expect(uv.getY(i)).toBeCloseTo((v.y + 1) / 2, 6);
    }
  });

  it('puts the point the projector looks at in the middle of the still', () => {
    const cam = projector();
    const dir = new Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    const g = pointGeometry(cam.position.clone().addScaledVector(dir, 10));
    projectUVs(g, cam);
    expect(g.attributes.uv.getX(0)).toBeCloseTo(0.5, 5);
    expect(g.attributes.uv.getY(0)).toBeCloseTo(0.5, 5);
  });

  it('puts the corner of the view on the corner of the still', () => {
    const cam = projector();
    const corner = new Vector3(-1, 1, 0.5).unproject(cam);
    const g = pointGeometry(corner);
    projectUVs(g, cam);
    expect(g.attributes.uv.getX(0)).toBeCloseTo(0, 5);
    expect(g.attributes.uv.getY(0)).toBeCloseTo(1, 5);
  });

  it('shares one coordinate along a ray from the projector, which is why it is exact from there', () => {
    const cam = projector();
    const ray = new Vector3(0.2, 0.1, 0.5).unproject(cam).sub(cam.position).normalize();
    const g = pointGeometry(cam.position.clone().addScaledVector(ray, 5), cam.position.clone().addScaledVector(ray, 50));
    projectUVs(g, cam);
    expect(g.attributes.uv.getX(0)).toBeCloseTo(g.attributes.uv.getX(1), 5);
    expect(g.attributes.uv.getY(0)).toBeCloseTo(g.attributes.uv.getY(1), 5);
  });

  it('builds the dark stretch from the measured numbers', () => {
    expect(STILL).toMatchObject({ height: 1.5, vfov: 45, width: 2752, pixelHeight: 1536, lookAt: [-1.48, 4.4, -103], stand: -3 });
    const cam = streetProjector();
    expect(cam.position.toArray()).toEqual([0, 1.5, -3]);
    expect(cam.fov).toBe(45);
    expect(cam.aspect).toBeCloseTo(2752 / 1536, 10);
    const street = buildStreet(cam);
    expect(Object.keys(street)).toEqual(['road', 'wall', 'fence', 'far']);
    for (const g of Object.values(street)) {
      for (const a of [g.attributes.position, g.attributes.uv]) for (const x of a.array) expect(Number.isFinite(x)).toBe(true);
    }
    const road = street.road.attributes.position;
    for (let i = 0; i < road.count; i++) expect(road.getY(i)).toBeCloseTo(0, 6);
    const wall = street.wall.attributes.position;
    expect(wall.getX(0)).toBeCloseTo(-5.37, 5);
    expect(street.fence.attributes.position.getX(0)).toBeCloseTo(5.17, 5);
  });
});
