// Set 2 of the first cluster: the dark stretch beside a railway line, rebuilt from its still.
// Every number was measured from the photograph (street.jpg, 2752 by 1536): horizon at 53.5% from
// the top, vanishing point at 49%, camera 1.5 m up, vertical field 45 degrees. The curb is at
// x -1.37, the wall at -5.37 and the fence at +5.17.
import { PlaneGeometry, type BufferGeometry, type PerspectiveCamera } from 'three';
import { makeProjector, projectUVs } from './projected';

export const STILL = {
  height: 1.5,
  vfov: 45,
  width: 2752,
  pixelHeight: 1536,
  /** Where the still's camera looks: toward the vanishing point, far down the street. */
  lookAt: [-1.48, 4.4, -103] as const,
  /** Where the street's camera stands along z, in front of the table. */
  stand: -3,
};

/** How far the street runs before the far end, in metres. */
const LENGTH = 70;

export function streetProjector(): PerspectiveCamera {
  return makeProjector({ position: [0, STILL.height, STILL.stand], lookAt: STILL.lookAt, vfov: STILL.vfov, aspect: STILL.width / STILL.pixelHeight });
}

export type Street = { road: BufferGeometry; wall: BufferGeometry; fence: BufferGeometry; far: BufferGeometry };

/** The road, the wall on the left, the fence on the right and the far end, each projected from the still. */
export function buildStreet(projector: PerspectiveCamera): Street {
  const zc = STILL.stand - LENGTH / 2 - 1;
  return {
    road: projectUVs(new PlaneGeometry(13, LENGTH, 52, 280).rotateX(-Math.PI / 2).translate(-0.1, 0, zc), projector),
    wall: projectUVs(new PlaneGeometry(LENGTH, 10, 280, 40).rotateY(Math.PI / 2).translate(-5.37, 5, zc), projector),
    fence: projectUVs(new PlaneGeometry(LENGTH, 3.6, 280, 16).rotateY(-Math.PI / 2).translate(5.17, 1.8, zc), projector),
    far: projectUVs(new PlaneGeometry(130, 64, 65, 32).translate(0, 26, STILL.stand - LENGTH - 1), projector),
  };
}
