import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { describe, expect, it } from 'vitest';
import { Page } from '../components/Page';

const css = readFileSync(join(__dirname, '..', 'app', 'globals.css'), 'utf8');

describe('scrolling stays where she stops', () => {
  it('has no scroll snapping, which pulled her back past a resting point', () => {
    expect(css).not.toMatch(/scroll-snap/);
    expect(renderToStaticMarkup(createElement(Page))).not.toMatch(/class="rest"/);
  });
});
