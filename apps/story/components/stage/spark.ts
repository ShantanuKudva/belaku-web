// One Spark renderer for the whole canvas. A SparkRenderer draws every splat in its scene, so a second one
// would draw each splat twice. The metro's splat is the only one now (the clips are scrubbed video, lib/film.ts),
// but the renderer is still leased and counted: it is made when the first splat is wanted and taken down when the last has gone. Spark is imported only here, only by a dynamic import.
import type { Object3D, WebGLRenderer } from 'three';
import type * as SparkModule from '@sparkjsdev/spark';

type Spark = typeof SparkModule;
type Entry = { ready: Promise<{ mod: Spark; renderer: SparkModule.SparkRenderer }>; users: number };
const entries = new WeakMap<WebGLRenderer, Entry>();

export type SparkLease = { mod: Spark; renderer: SparkModule.SparkRenderer; release(): void };

/** Waits for Spark and the shared renderer, which is added to `scene`. Every lease must be released. */
export async function acquireSpark(gl: WebGLRenderer, scene: Object3D): Promise<SparkLease> {
  let entry = entries.get(gl);
  if (!entry) {
    const made: Entry = {
      users: 0,
      ready: import('@sparkjsdev/spark').then((mod) => {
        const renderer = new mod.SparkRenderer({ renderer: gl });
        scene.add(renderer);
        return { mod, renderer };
      }),
    };
    // A failed import is not kept, so a later try starts fresh.
    made.ready.catch(() => {
      if (entries.get(gl) === made) entries.delete(gl);
    });
    entries.set(gl, made);
    entry = made;
  }
  const mine = entry;
  mine.users++;
  try {
    const { mod, renderer } = await mine.ready;
    let released = false;
    return {
      mod,
      renderer,
      release() {
        if (released) return;
        released = true;
        if (--mine.users === 0) {
          scene.remove(renderer);
          renderer.dispose();
          if (entries.get(gl) === mine) entries.delete(gl);
        }
      },
    };
  } catch (e) {
    mine.users--;
    throw e;
  }
}
