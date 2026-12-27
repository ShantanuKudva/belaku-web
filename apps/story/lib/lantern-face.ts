// The lantern's face is the app's own: guide-eyes.json and guide-mouth.json, played by lottie-web and
// projected onto the front of the globe as soft ink (docs/adr/landing-and-waitlist.md, section 11).
// The page plays happy, curious and calm. The blink is in the eyes' file, so the page keeps no blink.
// A small light sits in each open eye. It is a third file made from the eyes' own (face-trim.mjs), so it takes
// every move and blink with them, and is cut out of the ink.
//
// Everything above `loadFace` is plain maths and is tested without a browser. `loadFace` is the one
// part that needs one, and it is only ever imported by the stage chunk, so lottie-web never reaches
// the first beat or the stills layout.
import { CanvasTexture, SRGBColorSpace } from 'three';
import type { Expression } from './demo';

/** In the app's frame (440 by 460) the globe is centred at (220, 246) with a radius of 99.7. */
export const FRAME = { w: 440, h: 460, cx: 220, cy: 246, r: 99.7 } as const;
/** The page draws the face 1.28 times the app's size (founder, 2026-12-02, replacing 1.2). */
export const FACE_SCALE = 1.28;
/** The face sits this much of the canvas higher than the globe's middle, in canvas units. */
export const FACE_RISE = 0.015;
/**
 * How far the face reaches from the front's middle, in globe radii: the eyes' outer edges, from the
 * eyes file (eyes at 18.3 in a frame drawn at 70%, 8 wide) at the page's scale, rounded up. The panel
 * seams keep clear of it.
 */
export const FACE_HALF_WIDTH = 0.26;
/** Lottie is drawn at this many canvas pixels per frame unit, then the globe's square is cut out. */
const DETAIL = 3;
/** The face texture's side: the globe's square at that detail. */
export const FACE_SIZE = Math.round(2 * FRAME.r * DETAIL);

/** A marker of a Lottie file: a named section starting at `tm` and lasting `dr` frames. */
export type Marker = { cm: string; tm: number; dr: number };
export type Markers = Record<string, readonly [number, number]>;

export const markersOf = (list: readonly Marker[]): Markers => Object.fromEntries(list.map((m) => [m.cm, [m.tm, m.dr] as const]));

/**
 * The texture coordinate, on the face canvas, of a point of the globe's front. `x` and `y` are the
 * mesh's own, where the globe's radius is 1 and the front faces +Z. The canvas is the globe's square
 * in the app's frame, drawn `FACE_SCALE` times larger and raised by `FACE_RISE`. The shader does the
 * same sum; this is its written form for the tests.
 */
export function faceUv(x: number, y: number): [number, number] {
  return [(x * 0.5) / FACE_SCALE + 0.5, (y * 0.5) / FACE_SCALE + 0.5 + FACE_RISE];
}

/** The section to play: the body-still one where the file has it, since the lantern moves in 3D. */
export const sectionFor = (markers: Markers, expr: Expression): string => (`${expr}.still` in markers ? `${expr}.still` : expr);

/** The frame of a section `ms` after it began: its run, then its loop, or the run again if it has none. */
export function frameAt(markers: Markers, section: string, ms: number): number {
  const [tm, dr] = markers[section];
  const f = Math.floor((ms * 60) / 1000);
  if (f < dr) return tm + f;
  const loop = markers[`${section}.loop`];
  return loop ? loop[0] + ((f - dr) % loop[1]) : tm + (f % dr);
}

export type Face = {
  /** The face drawn as ink: only its alpha is used. */
  texture: CanvasTexture;
  /** Moves the face to `expr` at `now` (ms). Returns true if the texture was redrawn. */
  update: (expr: Expression, now: number) => boolean;
  dispose: () => void;
};

type Lottie = typeof import('lottie-web/build/player/lottie_light_canvas').default;
type Part = { markers: Markers; goTo: (frame: number) => void; source: HTMLCanvasElement; destroy: () => void };

async function part(name: 'eyes' | 'mouth' | 'eye-lights', lottie: Lottie): Promise<Part> {
  const res = await fetch(`/scene/face/guide-${name}.json`);
  if (!res.ok) throw new Error(`guide-${name}.json ${res.status}`);
  const data = await res.json();
  // Lottie draws into a canvas of its own, in a box that is never seen.
  const box = document.createElement('div');
  box.style.cssText = `position:fixed;left:-9999px;top:0;width:${FRAME.w * DETAIL}px;height:${FRAME.h * DETAIL}px;pointer-events:none`;
  document.body.append(box);
  const anim = lottie.loadAnimation({ container: box, renderer: 'canvas', loop: false, autoplay: false, animationData: data, rendererSettings: { clearCanvas: true, dpr: 1 } });
  const source = box.querySelector('canvas') as HTMLCanvasElement;
  return {
    markers: markersOf(data.markers),
    goTo: (f) => anim.goToAndStop(Math.min(f, anim.totalFrames - 1), true),
    source,
    destroy: () => {
      anim.destroy();
      box.remove();
    },
  };
}

/**
 * Loads lottie-web and the three trimmed files and returns the face, or null when any of it fails, so
 * the lantern still draws, without a face.
 */
export async function loadFace(): Promise<Face | null> {
  try {
    const lottie = (await import('lottie-web/build/player/lottie_light_canvas')).default;
    const parts = await Promise.all([part('eyes', lottie), part('mouth', lottie), part('eye-lights', lottie)]);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = FACE_SIZE;
    const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
    const texture = new CanvasTexture(canvas);
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 4;
    let expr: Expression = 'happy';
    let since = 0;
    let shown = '';
    const crop = (p: Part, to: CanvasRenderingContext2D, size: number) => {
      const k = p.source.width / FRAME.w;
      to.drawImage(p.source, (FRAME.cx - FRAME.r) * k, (FRAME.cy - FRAME.r) * k, 2 * FRAME.r * k, 2 * FRAME.r * k, 0, 0, size, size);
    };
    return {
      texture,
      update(want, now) {
        if (want !== expr) {
          expr = want;
          since = now;
        }
        const frames = parts.map((p) => frameAt(p.markers, sectionFor(p.markers, expr), now - since));
        // The same frames as last time draw the same face, so the texture is left alone.
        const key = `${expr}:${frames.join(':')}`;
        if (key === shown) return false;
        shown = key;
        ctx.clearRect(0, 0, FACE_SIZE, FACE_SIZE);
        parts.forEach((p, i) => {
          p.goTo(frames[i]);
          // The lights are holes in the ink, so the paper shows through.
          ctx.globalCompositeOperation = i === 2 ? 'destination-out' : 'source-over';
          crop(p, ctx, FACE_SIZE);
        });
        ctx.globalCompositeOperation = 'source-over';
        texture.needsUpdate = true;
        return true;
      },
      dispose: () => {
        texture.dispose();
        parts.forEach((p) => p.destroy());
      },
    };
  } catch {
    return null;
  }
}
