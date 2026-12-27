// The type sheet (docs/wireframes/story-page/storyboard.css): headlines in DM Sans 800,
// Instrument Serif only for the Belaku wordmark (beat 1's h1 and the header mark).
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(join(__dirname, '..', 'app', 'globals.css'), 'utf8');
const rule = (selector: string) => {
  const m = css.match(new RegExp(`(^|\\n)${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\s*\\{([^}]*)\\}`));
  return m ? m[2] : '';
};

describe('type sheet', () => {
  it('sets beat headlines in DM Sans 800', () => {
    const h2 = rule('.words h2');
    expect(h2).toContain('var(--sans)');
    expect(h2).toMatch(/font-weight:\s*800/);
    expect(h2).toMatch(/letter-spacing:\s*-0\.02em/);
  });
  it('gives headlines room for "Seen something?" on one line, and balances the lines', () => {
    // 716 px at the largest headline size (96 px), plus 48 px of side padding, is 764 px.
    const words = css.match(/\n\.words \{([^}]*)\}/)?.[1] ?? '';
    expect(Number(words.match(/max-width:\s*([\d.]+)rem/)?.[1]) * 16).toBeGreaterThanOrEqual(764);
    expect(rule('.words h2')).toMatch(/text-wrap:\s*balance/);
  });
  it('keeps the scrim behind the words off the lantern on a wide screen', () => {
    const wide = css.match(/@media \(min-aspect-ratio: 1\/1\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
    expect(wide).toMatch(/\.words::before[^}]*mask-image:\s*linear-gradient\(to right, #000 [\d.]+rem, transparent [\d.]+rem\)/);
    // Gone before the lantern's left edge on the road: 0.78 of 1440 px, less its radius.
    expect(Number(wide.match(/transparent ([\d.]+)rem/)?.[1]) * 16).toBeLessThan(0.78 * 1440 - 0.1 * 900);
  });
  it('keeps the scrim on a phone below the road', () => {
    const tall = css.match(/@media \(max-aspect-ratio: 1\/1\) \{([\s\S]*?)\n\}/)?.[1] ?? '';
    // The road of beat 3 lies between 50% and 70% of a phone's height.
    expect(Number(tall.match(/\.words::before[^}]*height:\s*([\d.]+)svh/)?.[1])).toBeLessThanOrEqual(45);
  });
  it('keeps the wordmark in Instrument Serif', () => {
    expect(rule('.words h1')).toContain('var(--serif)');
    expect(rule('.mark')).toContain('var(--serif)');
  });
});

describe('beat 1 still', () => {
  it('shows only on beat 1, so a reload part way down never shows the table', () => {
    expect(css).toMatch(/html\[data-mode='live'\]\[data-beat\]:not\(\[data-beat='1'\]\) \.beat\[data-beat='1'\] \.plate picture \{[^}]*visibility:\s*hidden/);
  });
});
