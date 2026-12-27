// The lantern's own camera. It stands where the page's camera stands and is aimed straight at the lantern, and
// its projection is shifted so the lantern lands where the page's camera sees it. A wide lens stretches things
// near an edge; this one never does.
import { Vector3, type PerspectiveCamera } from 'three';

const ndc = new Vector3();

export function aimLens(lens: PerspectiveCamera, camera: PerspectiveCamera, target: Vector3): void {
  lens.position.copy(camera.position);
  lens.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
  lens.lookAt(target);
  lens.updateMatrixWorld();
  ndc.copy(target).project(camera);
  // The third column carries a shift that does not change with distance.
  lens.projectionMatrix.copy(camera.projectionMatrix);
  lens.projectionMatrix.elements[8] = -ndc.x;
  lens.projectionMatrix.elements[9] = -ndc.y;
  lens.projectionMatrixInverse.copy(lens.projectionMatrix).invert();
}
