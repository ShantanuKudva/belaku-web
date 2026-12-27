// Sets built from a still by camera projection, from marks made on the photograph: the second cluster's
// crossing and metro. Ported from the approved sketch (belaku-film-work/review/demo2/sets.js) and written on
// lib/projected.ts, the same way lib/street.ts builds the dark stretch.
//
// A set lists the camera that took the still (horizon, field of view, height) and "cards": a ground line
// marked on the photograph as two points, stood up to a height in metres. Each mark is cast onto the ground
// from the still's own camera, so nothing here needs hand trigonometry.
import { MathUtils, PerspectiveCamera, PlaneGeometry, Vector3, type BufferGeometry } from 'three';
import { makeProjector, projectUVs } from './projected';

/** A mark on the still: `[u, v]` from the top left, each 0 to 1. */
export type Mark = readonly [number, number];
export type Card = { a: Mark; b: Mark; h: number };
export type CardSet = {
  /** Width over height of the still. */
  aspect: number;
  vfov: number;
  /** Where the horizon sits in the still, 0 top to 1 bottom. Under 0.5 means the camera looked down. */
  horizon: number;
  /** The camera's height in metres. */
  height: number;
  cards: readonly Card[];
};

/** Beat 4: across a junction at the crossing, camera tilted down. The shopfronts and the bus. */
export const CROSSING: CardSet = {
  aspect: 3172 / 1344,
  vfov: 36,
  horizon: 0.4,
  height: 1.6,
  // The sketch's other three cards were the scooter and the walkers, painted out of the plate for good.
  cards: [
    { a: [0.0, 0.585], b: [1.0, 0.585], h: 14 },
    { a: [0.8, 0.705], b: [1.0, 0.72], h: 3.4 },
  ],
};

/** Beat 6's stand-in: under the metro viaduct, the road running away to the right of frame. */
export const METRO: CardSet = {
  aspect: 3172 / 1344,
  vfov: 36,
  horizon: 0.63,
  height: 1.8,
  cards: [
    { a: [0.0, 0.775], b: [0.185, 0.775], h: 16 },
    { a: [0.18, 0.79], b: [0.27, 0.797], h: 3.3 },
    { a: [0.27, 0.797], b: [0.465, 0.745], h: 3.3 },
    { a: [0.465, 0.745], b: [0.8, 0.69], h: 10 },
    { a: [0.645, 0.785], b: [0.715, 0.785], h: 16 },
    { a: [0.585, 0.825], b: [0.68, 0.825], h: 1.1 },
  ],
};

/** How far the ground and the backdrop run, in metres. */
const FAR = 120;
/** A little behind the camera, so the ground has no gap at its feet. */
const BEHIND = -0.3;

/** The still's own camera: at `height` over the origin, pitched so the horizon is where the photograph has it. */
export function cardProjector(set: CardSet): PerspectiveCamera {
  const tan = Math.tan(MathUtils.degToRad(set.vfov) / 2);
  // A horizon below the centre means the camera looked up.
  const pitch = Math.atan((set.horizon - 0.5) * 2 * tan);
  return makeProjector({ position: [0, set.height, 0], lookAt: [0, set.height + Math.tan(pitch) * 10, -10], vfov: set.vfov, aspect: set.aspect });
}

/** The pitch the still's camera has, in radians: up is positive. */
export function projectorPitch(set: CardSet): number {
  return Math.atan((set.horizon - 0.5) * 2 * Math.tan(MathUtils.degToRad(set.vfov) / 2));
}

/** Where a mark on the still lands on the ground (y = 0). Throws for a mark above the horizon. */
export function onGround(projector: PerspectiveCamera, [u, v]: Mark): Vector3 {
  const dir = new Vector3(u * 2 - 1, 1 - 2 * v, 0.5).unproject(projector).sub(projector.position);
  if (dir.y >= 0) throw new Error(`mark ${u},${v} is above the horizon`);
  return projector.position.clone().addScaledVector(dir, -projector.position.y / dir.y);
}

/** A quad from four corners, subdivided so per-vertex projection stays close to exact. */
function quad(corners: readonly [Vector3, Vector3, Vector3, Vector3], nx: number, ny: number, projector: PerspectiveCamera): BufferGeometry {
  const [p0, p1, p2, p3] = corners;
  const g = new PlaneGeometry(1, 1, nx, ny);
  const pos = g.attributes.position;
  const a = new Vector3();
  const b = new Vector3();
  for (let i = 0; i < pos.count; i++) {
    const s = pos.getX(i) + 0.5;
    const r = pos.getY(i) + 0.5;
    a.lerpVectors(p0, p1, s);
    b.lerpVectors(p3, p2, s);
    a.lerp(b, r);
    pos.setXYZ(i, a.x, a.y, a.z);
  }
  return projectUVs(g, projector);
}

export type Cards = { ground: BufferGeometry; backdrop: BufferGeometry; cards: BufferGeometry[] };

/** The ground, a backdrop square to the camera that catches the sky and anything far, and each card stood up. */
export function buildCards(set: CardSet, projector: PerspectiveCamera = cardProjector(set)): Cards {
  const up = new Vector3(0, 1, 0);
  const v = (x: number, y: number, z: number) => new Vector3(x, y, z);
  return {
    ground: quad([v(-FAR, 0, BEHIND), v(FAR, 0, BEHIND), v(FAR, 0, -FAR), v(-FAR, 0, -FAR)], 80, 160, projector),
    backdrop: quad([v(-FAR * 1.5, 0, -FAR), v(FAR * 1.5, 0, -FAR), v(FAR * 1.5, FAR, -FAR), v(-FAR * 1.5, FAR, -FAR)], 60, 40, projector),
    cards: set.cards.map((c) => {
      const a = onGround(projector, c.a);
      const b = onGround(projector, c.b);
      const nx = Math.max(8, Math.round(a.distanceTo(b) * 4));
      return quad([a, b, b.clone().addScaledVector(up, c.h), a.clone().addScaledVector(up, c.h)], nx, Math.max(8, Math.round(c.h * 3)), projector);
    }),
  };
}
