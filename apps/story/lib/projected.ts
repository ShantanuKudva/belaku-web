// A still becomes a set by camera projection: rebuild the place as a few rough planes in world
// coordinates, then give each vertex the still coordinate it has when seen from the camera that took
// the photograph. From that camera the set is the photograph exactly; from anywhere else it is true
// parallax. A top-down still, such as the table, needs none of this: it is a flat plane.
import { PerspectiveCamera, Vector3, type BufferGeometry } from 'three';

export type ProjectorSpec = {
  position: readonly [number, number, number];
  lookAt: readonly [number, number, number];
  /** Vertical field of view of the still's camera, in degrees. */
  vfov: number;
  /** Width over height of the still. */
  aspect: number;
};

/** The still's original camera, measured from the photograph. */
export function makeProjector(s: ProjectorSpec): PerspectiveCamera {
  const cam = new PerspectiveCamera(s.vfov, s.aspect, 0.1, 200);
  cam.position.set(...s.position);
  cam.lookAt(...s.lookAt);
  cam.updateMatrixWorld();
  cam.updateProjectionMatrix();
  return cam;
}

/** Sets every vertex's UV to where `projector` sees it in the still. Mutates and returns `geometry`. */
export function projectUVs<G extends BufferGeometry>(geometry: G, projector: PerspectiveCamera): G {
  const pos = geometry.attributes.position;
  const uv = geometry.attributes.uv;
  const v = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i).project(projector);
    uv.setXY(i, (v.x + 1) / 2, (v.y + 1) / 2);
  }
  uv.needsUpdate = true;
  geometry.computeVertexNormals();
  return geometry;
}
