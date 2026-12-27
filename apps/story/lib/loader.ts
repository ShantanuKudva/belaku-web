// The loader: how much of the 3D scene's files have really arrived, and the figure and the light
// that follow it. Pure functions; the Loader component applies them to the page.
// docs/adr/landing-and-waitlist.md section 11, "The loader and the landing intro (#1095)".
import { clamp } from './ease';

/**
 * The page's files with their sizes in bytes, written at build time (loader-files.mjs). `common`, `wide` and `small` are
 * what the stage asks for itself before its first frame. The rest belong to later scenes and the loader fetches them
 * (lib/preload.ts), so no scene is still loading when it is scrolled to. The stills and the clips each come in two sizes.
 */
const GROUPS = ['common', 'wide', 'small', 'later', 'laterWide', 'laterSmall', 'clipsWide', 'clipsPhone'] as const;
export type LoaderManifest = Record<(typeof GROUPS)[number], Record<string, number>>;

/** Parses the manifest the build wrote; anything else is no manifest, so the figure waits for the stage. */
export function parseManifest(raw: unknown): LoaderManifest | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const m = raw as Record<string, unknown>;
  const out = {} as LoaderManifest;
  for (const g of GROUPS) {
    const v = m[g];
    if (typeof v !== 'object' || v === null) return null;
    out[g] = {};
    for (const [k, n] of Object.entries(v)) {
      if (typeof n !== 'number' || !(n > 0)) return null;
      out[g][k] = n;
    }
  }
  return out;
}

/** The files the stage fetches before its first frame, by path. */
export function filesFor(m: LoaderManifest, images: 'wide' | 'small'): Record<string, number> {
  return { ...m.common, ...m[images] };
}

/** The later scenes' files for this screen, in the order to fetch them: the small ones first, the videos last. */
export function laterFilesFor(m: LoaderManifest, images: 'wide' | 'small', clips: 'wide' | 'phone'): Record<string, number> {
  return { ...(images === 'wide' ? m.laterWide : m.laterSmall), ...m.later, ...(clips === 'wide' ? m.clipsWide : m.clipsPhone) };
}

export const totalBytes = (files: Record<string, number>): number => Object.values(files).reduce((a, b) => a + b, 0);

/** The bytes of the listed files that have arrived: each counts whole once its response has ended. */
export function arrivedBytes(files: Record<string, number>, arrived: Iterable<string>): number {
  let sum = 0;
  const seen = new Set<string>();
  for (const p of arrived) {
    if (files[p] !== undefined && !seen.has(p)) {
      seen.add(p);
      sum += files[p];
    }
  }
  return sum;
}

/**
 * The most the figure can show before the stage's first frame. The files arriving is not the scene
 * drawing: parsing the mesh and the first frame come after the last byte, so the last few percent
 * belong to the frame, and only the frame finishes the figure.
 */
export const FILES_SHARE = 0.92;
/** The fastest the light may fill, in seconds. A cached visit would otherwise flash the loader. */
export const FILL_MIN_S = 1.4;
/** After the fill is full, the lantern turns into the smiling one over this long. */
export const SMILE_S = 0.7;
/** Then its light opens onto the page over this long. */
export const REVEAL_S = 1.1;
/** The reveal's edge is this soft, in px. */
export const REVEAL_SOFT_PX = 140;
/** With nothing at all arriving for this long, the page opens anyway: what is missing keeps loading behind it. */
export const STUCK_S = 30;
/** And however slowly the files come, nobody waits longer than this. */
export const GIVE_UP_S = 90;

/** Whether to stop waiting, from the time since the loader began and since the last byte arrived, in seconds. */
export const givesUp = (time: number, sinceByte: number): boolean => time > GIVE_UP_S || sinceByte > STUCK_S;

/** Where the real figure stands, 0 to 1: the share of bytes that have arrived, and 1 only once the stage has drawn and every later file is in. */
export function loadTarget(bytes: number, total: number, stageReady: boolean, filesIn: boolean): number {
  if (stageReady && filesIn) return 1;
  if (!(total > 0)) return 0;
  return Math.min(FILES_SHARE, (bytes / total) * FILES_SHARE);
}

/** The figure follows the real one at a bounded pace and never passes it. */
export function stepShown(shown: number, target: number, dtS: number): number {
  return Math.min(target, shown + dtS / FILL_MIN_S);
}

/** The figure as the two digits shown, from 00 to 100. */
export const figure = (shown: number): string => String(Math.floor(clamp(shown, 0, 1) * 100)).padStart(2, '0');

/** The radius of the light's circle at reveal progress 0..1 (cubic in-out), from the lantern to the farthest corner. */
export function revealRadius(progress: number, far: number): number {
  const t = clamp(progress, 0, 1);
  const eased = t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2;
  return eased * (far + REVEAL_SOFT_PX);
}

// The smiling lantern's picture has its glow round it: its lantern sits at x 241 to 637, y 247 to 707
// of 880 by 920, where the lit photograph's sits at x 3 to 596, y 8 to 698 of 601 by 703. Placed so
// the two lanterns cover each other exactly.
const HAPPY = { w: 880, x0: 241, x1: 637, y0: 247, y1: 707 };
const LIT = { w: 601, h: 703, x0: 3, x1: 596, y0: 8, y1: 698 };

/** The smiling picture's box, as percentages of the lit photograph's box, so the lanterns coincide. */
export function happyPlacement(): { width: string; left: string; top: string } {
  const litW = (100 * (LIT.x1 - LIT.x0)) / LIT.w;
  const litH = (100 * (LIT.y1 - LIT.y0)) / LIT.h;
  const happyW = HAPPY.x1 - HAPPY.x0;
  const happyH = HAPPY.y1 - HAPPY.y0;
  return {
    width: `${litW * (HAPPY.w / happyW)}%`,
    left: `${(100 * LIT.x0) / LIT.w - litW * (HAPPY.x0 / happyW)}%`,
    top: `${(100 * LIT.y0) / LIT.h - litH * (HAPPY.y0 / happyH)}%`,
  };
}
