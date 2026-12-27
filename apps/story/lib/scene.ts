// The scene's keyframed tracks in screens from the top of the page; the playhead samples them, so
// scrolling back plays them backwards. The camera has its own track (camera-track.ts, with the first
// cluster's keys in demo.ts). What is left here is the colour behind the sets, which the later
// clusters keep filling in.
import { BEATS } from './beats';
import { layout } from './timeline';

export type Key = { t: number; v: number[] };

/** Smoothstep between the two keys that bracket `t`; holds the first and last keys outside them. */
export function sampleTrack(keys: readonly Key[], t: number): number[] {
  if (t <= keys[0].t) return keys[0].v;
  const last = keys[keys.length - 1];
  if (t >= last.t) return last.v;
  let i = 0;
  while (keys[i + 1].t < t) i++;
  const a = keys[i];
  const b = keys[i + 1];
  const x = (t - a.t) / (b.t - a.t);
  const e = x * x * (3 - 2 * x);
  return a.v.map((av, c) => av + (b.v[c] - av) * e);
}

/** A beat id and a fraction of its length, as screens from the top. */
export function globalTime(id: string, u: number): number {
  const { starts } = layout(BEATS);
  const i = BEATS.findIndex((b) => b.id === id);
  if (i < 0) throw new Error(`no beat ${id}`);
  return starts[i] + u * BEATS[i].screens;
}

const k = (id: string, u: number, v: number[]): Key => ({ t: globalTime(id, u), v });

/** Ground colours, 0 to 1 per channel. The four clips sit on a flat dark ground, which shows only as each comes up out of the dark (lib/film.ts). */
const NIGHT = [0.043, 0.059, 0.1];
/** The warm dark of the table and the dark stretch (beats 1 to 3), as in the approved sketch. */
const WARM_DARK = [0.027, 0.024, 0.02];
const CLIP = [0.035, 0.035, 0.043];

function groundColour(id: string): number[] {
  if (id === '1' || id === '2' || id === '3') return WARM_DARK;
  return /^c\d$/.test(id) ? CLIP : NIGHT;
}

/** Each beat holds its colour, and a tenth of a screen at each end carries it to the next. */
const GROUND: Key[] = BEATS.flatMap((b) => [k(b.id, 0.05, groundColour(b.id)), k(b.id, 0.95, groundColour(b.id))]);

export type SceneState = { bg: [number, number, number] };

export function sampleScene(t: number): SceneState {
  return { bg: sampleTrack(GROUND, t) as [number, number, number] };
}
