// Quality comes from how the phone is coping, never from "is this a phone".
// docs/adr/landing-and-waitlist.md section 11, "The player" and "The scaffold (#981)".

export type Conditions = {
  /** navigator.connection.effectiveType, if the browser reports it. */
  effectiveType?: string;
  saveData?: boolean;
  /** navigator.deviceMemory in GB, if reported. Safari reports neither. */
  deviceMemory?: number;
  reducedMotion?: boolean;
  viewportWidth: number;
  /** Whether a WebGL context can be made. */
  webgl: boolean;
};

export type Quality = {
  mode: 'live' | 'stills';
  /** The canvas tier; the stills fallback has no canvas. */
  tier: 'high' | 'standard' | null;
  /** The most device pixels per CSS pixel the canvas may draw. */
  pixelRatioCap: number;
  /** Why the page fell back to stills. */
  reason: 'save-data' | 'reduced-motion' | 'weak-connection' | 'low-memory' | 'no-webgl' | null;
};

/**
 * Written to stand alone: the head script inlines it with toString, so it may not use anything
 * declared outside it. A value the browser does not report counts as fine.
 */
export function chooseQuality(c: Conditions): Quality {
  // Connections slower than 4g leave a 2 MB scene unusable.
  const WEAK_TYPES = ['slow-2g', '2g', '3g'];
  // At or under this many GB a phone struggles to hold the scene's textures.
  const WEAK_MEMORY_GB = 2;
  // The high tier needs room for the larger canvas.
  const HIGH_MEMORY_GB = 8;
  // Wider than this gets the sharper canvas, if the device is coping.
  const DESKTOP_MIN_WIDTH = 900;

  const stills = (reason: Quality['reason']): Quality => ({ mode: 'stills', tier: null, pixelRatioCap: 1, reason });
  if (c.saveData) return stills('save-data');
  if (c.reducedMotion) return stills('reduced-motion');
  if (c.effectiveType !== undefined && WEAK_TYPES.indexOf(c.effectiveType) >= 0) return stills('weak-connection');
  if (c.deviceMemory !== undefined && c.deviceMemory <= WEAK_MEMORY_GB) return stills('low-memory');
  if (!c.webgl) return stills('no-webgl');

  const high = c.viewportWidth >= DESKTOP_MIN_WIDTH && (c.deviceMemory === undefined || c.deviceMemory >= HIGH_MEMORY_GB);
  return high
    ? { mode: 'live', tier: 'high', pixelRatioCap: 2, reason: null }
    : { mode: 'live', tier: 'standard', pixelRatioCap: 1.5, reason: null };
}

export type StageSettings = {
  /** Multisampling in the composer: only where the canvas is dense enough to need it and the device can pay. */
  antialias: boolean;
  pixelRatioCap: number;
  /** Bloom runs on every live tier, as a mipmap blur, which is cheap. */
  bloom: boolean;
  /** The set stills: the wide ones on a wide or strong screen, the small ones on a phone. */
  sceneImages: 'wide' | 'small';
  /** The filmed clips (beats C1 to C4): the phone set under PHONE_MAX_WIDTH, whatever the tier, since the page's 14 MB limit is for a phone. */
  clipSet: 'wide' | 'phone';
};

/** The widest a phone is, in CSS px. Under it the small scene images are enough. */
const PHONE_MAX_WIDTH = 700;

/** What the canvas draws at a tier, or null in the stills fallback, which has no canvas. */
export function stageSettings(tier: Quality['tier'], viewportWidth = 0): StageSettings | null {
  if (!tier) return null;
  const high = tier === 'high';
  return {
    antialias: high,
    pixelRatioCap: high ? 2 : 1.5,
    bloom: true,
    sceneImages: high || viewportWidth > PHONE_MAX_WIDTH ? 'wide' : 'small',
    clipSet: viewportWidth > PHONE_MAX_WIDTH ? 'wide' : 'phone',
  };
}
