import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { Page } from '../components/Page';

const css = readFileSync(join(__dirname, '..', 'app', 'globals.css'), 'utf8');

describe('the scroll hint', () => {
  it('is on the page, hidden from assistive tech, and shows only while the page sits still', () => {
    expect(renderToStaticMarkup(<Page />)).toMatch(/<p class="scroll-hint" aria-hidden="true">Scroll<\/p>/);
    expect(css).toMatch(/\.scroll-hint \{[^}]*opacity:\s*0/);
    expect(css).toMatch(/html\[data-mode='live'\]\[data-idle\] \.scroll-hint \{[^}]*opacity:/);
  });
});
