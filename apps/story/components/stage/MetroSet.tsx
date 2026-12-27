// Beat 6: the metro. A Gaussian splat, drawn with Spark, ridden along the path it was filmed on; until it has
// loaded, or if it fails, the projected metro still stands in, so the page never shows a hole. Everything about
// when each shows is in lib/second.ts; the path and how the splat is placed on it are in lib/splat-path.ts.
//
// Spark is imported only here, only by a dynamic import, and only once she is halfway through beat 3: until then
// the stage chunk does not carry it, nor fetch the splat (the budget, #981).
import { useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef } from 'react';
import { Color, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import type { SplatMesh } from '@sparkjsdev/spark';
import { METRO, buildCards } from '../../lib/cards';
import { heldLight } from '../../lib/end';
import { local } from '../../lib/preload';
import { METRO_AT, metroShows } from '../../lib/second';
import { parsePoses } from '../../lib/splat-path';
import { GAIN, asPhoto } from './Sets';
import { acquireSpark, type SparkLease } from './spark';
import { useScrub } from './scrub';

/** The still's emissive strength at full light, as the crossing's. */
const PHOTO_LIGHT = 0.95;

/** The stand-in: the metro still on its six cards, standing where the splat's first view is seen from. */
export function MetroStandIn({ src }: { src: string }) {
  const scrub = useScrub();
  const map = useTexture(src, asPhoto);
  const built = useMemo(() => {
    const material = new MeshStandardMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0, color: new Color(GAIN, GAIN, GAIN), roughness: 1, metalness: 0, side: DoubleSide });
    const cards = buildCards(METRO);
    const geometries = [cards.ground, cards.backdrop, ...cards.cards];
    const group = new Group();
    for (const g of geometries) group.add(new Mesh(g, material));
    group.visible = false;
    return { group, material, geometries };
  }, [map]);
  useEffect(
    () => () => {
      built.material.dispose();
      for (const g of built.geometries) g.dispose();
    },
    [built],
  );
  useFrame(() => {
    const { q, t, run, second } = scrub.current;
    // Held to the end of beat 6, then dark under the filmed clips (lib/end.ts).
    const standIn = metroShows(q, run.splatReady).standIn * heldLight(t);
    built.group.visible = standIn > 0 && !!second;
    if (!built.group.visible || !second) return;
    // Stood so the still's own camera is where the crossing's camera ends, and the camera's gentle push is along the road.
    const at = second.standInAt();
    built.group.position.copy(at.position);
    built.group.quaternion.copy(at.quaternion);
    built.material.emissiveIntensity = standIn * PHOTO_LIGHT;
  });
  return <primitive object={built.group} />;
}

/**
 * The splat. Starts loading when `load` turns true and never before; puts its poses and its readiness into the
 * run when both the file and the path have arrived, so the camera and the stand-in change over together.
 */
export function MetroSplat({ load }: { load: boolean }) {
  const scrub = useScrub();
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const root = useRef<Group>(null);
  const mesh = useRef<SplatMesh | null>(null);
  const shown = useRef(-1);

  useEffect(() => {
    if (!load) return;
    let dead = false;
    let undo: (() => void) | null = null;
    let lease: SparkLease | null = null;
    const run = scrub.current.run;
    void (async () => {
      try {
        const [spark, rows] = await Promise.all([
          acquireSpark(gl, scene),
          fetch(local('/scene/metro-path.json')).then((r) => {
            if (!r.ok) throw new Error(`metro-path.json ${r.status}`);
            return r.json() as Promise<number[][]>;
          }),
        ]);
        lease = spark;
        const poses = parsePoses(rows);
        if (dead) {
          lease.release();
          return;
        }
        // The splat is drawn by Spark's renderer, which lives in the same scene as the sets and is leased
        // from spark.ts. Spark encodes linear colour itself when it draws into a render target, as
        // the composer's is, so the tone mapping after sees the same colours the sketch did.
        const splat = new spark.mod.SplatMesh({ url: local('/scene/metro.spz') });
        await splat.initialized;
        if (dead) {
          splat.dispose();
          lease.release();
          return;
        }
        splat.visible = false;
        root.current?.add(splat);
        mesh.current = splat;
        run.poses = poses;
        run.splatReady = true;
        undo = () => {
          run.splatReady = false;
          run.poses = null;
          mesh.current = null;
          root.current?.remove(splat);
          splat.dispose();
          lease?.release();
        };
      } catch {
        // The stand-in stays: a file that did not arrive, or a browser without what Spark needs, costs the splat only.
        lease?.release();
        run.splatReady = false;
        run.poses = null;
      }
    })();
    return () => {
      dead = true;
      undo?.();
    };
  }, [load, gl, scene, scrub]);

  useFrame(() => {
    const splat = mesh.current;
    if (!splat) return;
    const { q, t, run, second } = scrub.current;
    const light = metroShows(q, run.splatReady).splat * heldLight(t);
    // Drawn only in beat 6, however far the splat has got.
    splat.visible = q >= METRO_AT && light > 0 && !!second;
    if (!splat.visible || !second) return;
    const at = second.splatAt(run);
    if (!at) return;
    splat.position.copy(at.position);
    splat.quaternion.copy(at.quaternion);
    // Up from dark: the colour is multiplied, so the splat comes in out of black as the sketch has it.
    if (light !== shown.current) {
      shown.current = light;
      splat.recolor = new Color(light, light, light);
    }
  });

  return <group ref={root} />;
}
