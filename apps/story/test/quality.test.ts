import { describe, expect, it } from 'vitest';
import { chooseQuality, stageSettings, type Conditions } from '../lib/quality';

const fine: Conditions = { effectiveType: '4g', deviceMemory: 8, viewportWidth: 1440, webgl: true };
const pick = (c: Partial<Conditions>) => chooseQuality({ ...fine, ...c });

describe('the quality tier', () => {
  it('gives a strong wide screen the high tier and a sharper canvas', () => {
    expect(pick({})).toMatchObject({ mode: 'live', tier: 'high', pixelRatioCap: 2 });
  });
  it('gives a coping phone the standard tier', () => {
    expect(pick({ viewportWidth: 390, deviceMemory: 4 })).toMatchObject({ mode: 'live', tier: 'standard', pixelRatioCap: 1.5 });
  });
  it('treats values a browser does not report as fine, as Safari reports neither', () => {
    const q = chooseQuality({ viewportWidth: 390, webgl: true });
    expect(q.mode).toBe('live');
    expect(q.tier).toBe('standard');
  });
  it('keeps a desktop on the standard tier when its memory is middling', () => {
    expect(pick({ deviceMemory: 4 })).toMatchObject({ mode: 'live', tier: 'standard' });
  });
});

describe('the stills fallback', () => {
  it('is chosen for Save-Data', () => {
    expect(pick({ saveData: true })).toMatchObject({ mode: 'stills', reason: 'save-data' });
  });
  it('is chosen for Reduce Motion', () => {
    expect(pick({ reducedMotion: true })).toMatchObject({ mode: 'stills', reason: 'reduced-motion' });
  });
  it.each(['slow-2g', '2g', '3g'])('is chosen for a %s connection', (effectiveType) => {
    expect(pick({ effectiveType })).toMatchObject({ mode: 'stills', reason: 'weak-connection' });
  });
  it.each([0.25, 0.5, 1, 2])('is chosen for %s GB of memory', (deviceMemory) => {
    expect(pick({ deviceMemory })).toMatchObject({ mode: 'stills', reason: 'low-memory' });
  });
  it('is chosen when there is no WebGL', () => {
    expect(pick({ webgl: false })).toMatchObject({ mode: 'stills', reason: 'no-webgl' });
  });
  it('is not chosen for 4g with 4 GB', () => {
    expect(pick({ effectiveType: '4g', deviceMemory: 4 }).mode).toBe('live');
  });
  it('names the first reason when several apply', () => {
    expect(pick({ saveData: true, reducedMotion: true, webgl: false }).reason).toBe('save-data');
  });
});

describe('chooseQuality as an inline script', () => {
  it('uses nothing from outside itself, so it can run before the page', () => {
    const fn = new Function(`return (${chooseQuality.toString()})`)();
    expect(fn({ ...fine, saveData: true }).mode).toBe('stills');
    expect(fn(fine).mode).toBe('live');
  });
});

describe('what the stage draws at each tier', () => {
  it('gives the high tier antialiasing and the full bloom, and the standard tier neither', () => {
    expect(stageSettings('high')).toMatchObject({ antialias: true, bloom: true, sceneImages: 'wide' });
    expect(stageSettings('standard')).toMatchObject({ antialias: false, bloom: true, sceneImages: 'small' });
  });
  it('draws nothing in the stills fallback', () => {
    expect(stageSettings(null)).toBeNull();
    expect(stageSettings(chooseQuality({ ...fine, saveData: true }).tier)).toBeNull();
  });
  it('lets a wide standard-tier screen keep the wide images', () => {
    expect(stageSettings('standard', 1200)).toMatchObject({ sceneImages: 'wide' });
    // The home clips are chosen by width alone: a strong phone still takes the phone set, since the 14 MB page limit is for a phone.
    expect(stageSettings('high', 390)).toMatchObject({ sceneImages: 'wide', clipSet: 'phone' });
    expect(stageSettings('standard', 390)).toMatchObject({ clipSet: 'phone' });
    expect(stageSettings('standard', 700)).toMatchObject({ clipSet: 'phone' });
    expect(stageSettings('standard', 701)).toMatchObject({ clipSet: 'wide' });
    expect(stageSettings('high', 1440)).toMatchObject({ clipSet: 'wide' });
  });
});
