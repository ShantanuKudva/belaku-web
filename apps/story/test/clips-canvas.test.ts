// The filmed clips are drawn through a canvas that holds the last whole frame, so seeking never flashes the poster or a
// blank frame (docs/adr/landing-and-waitlist.md section 11, "Frames through a canvas").
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const src = readFileSync(path.join(__dirname, '..', 'components', 'stage', 'Film.tsx'), 'utf8');

describe('the clips are drawn through a canvas', () => {
  it('draws a canvas texture, never the video element directly', () => {
    expect(src).toContain('new CanvasTexture(');
    expect(src).not.toMatch(/new VideoTexture\(/);
  });
  it('copies a frame only when the element has it whole and is not seeking', () => {
    expect(src).toMatch(/video\.readyState < 2 \|\| video\.seeking\) return;/);
  });
  it('waits for the frame to be presented where the browser can say so, with a fallback', () => {
    expect(src).toContain('requestVideoFrameCallback');
    expect(src).toMatch(/setTimeout\(copy, 120\)/);
  });
  it('never goes back to the poster once a frame has been drawn', () => {
    expect(src).toContain('const map = b.drawn && b.texture ? b.texture : b.poster?.image ? b.poster : null;');
  });
});
