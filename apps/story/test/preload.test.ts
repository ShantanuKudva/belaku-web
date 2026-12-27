// The later scenes' files are fetched while the loader is up: a request that stalls is asked for again, and each is
// kept in memory for its scene to read (lib/preload.ts).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AT_ONCE, STALL_MS, TRIES, inMemory, local, preload } from '../lib/preload';

type Reply = 'ok' | 'stall' | 'half' | 'fail';
let replies: Record<string, Reply[]>;
let asked: string[];
let open: number;
let most: number;

beforeEach(() => {
  vi.useFakeTimers();
  replies = {};
  asked = [];
  open = most = 0;
  vi.stubGlobal('fetch', (src: string, { signal }: { signal: AbortSignal }) => {
    asked.push(src);
    most = Math.max(most, ++open);
    const reply = replies[src]?.shift() ?? 'ok';
    if (reply === 'fail') {
      open--;
      return Promise.resolve(new Response('no', { status: 503 }));
    }
    const body = new ReadableStream<Uint8Array>({
      start(c) {
        signal.addEventListener('abort', () => {
          open--;
          c.error(new Error('aborted'));
        });
        if (reply === 'half') c.enqueue(new Uint8Array(5));
        if (reply !== 'ok') return;
        c.enqueue(new Uint8Array(10));
        setTimeout(() => {
          open--;
          c.close();
        }, 10);
      },
    });
    return Promise.resolve(new Response(body, { headers: { 'content-type': 'video/mp4' } }));
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('preload', () => {
  it('fetches every file once, a few at a time, and counts their bytes', async () => {
    const files = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`/f${i}.webp`, 10]));
    const p = preload(files);
    expect(p.done()).toBe(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(p.done()).toBe(true);
    expect(p.bytes()).toBe(90);
    expect(asked.sort()).toEqual(Object.keys(files).sort());
    expect(most).toBe(AT_ONCE);
  });
  it('keeps each file in memory, and says where to read one from before and after', async () => {
    preload({ '/one.mp4': 10, '/one.webp': 10 });
    expect(inMemory('/one.mp4')).toBeNull();
    expect(local('/one.webp')).toBe('/one.webp');
    await vi.advanceTimersByTimeAsync(200);
    expect(inMemory('/one.mp4')).toMatch(/^blob:/);
    expect(local('/one.webp')).toMatch(/^blob:/);
  });
  it('asks again for a file that stalls before or part way through', async () => {
    replies['/a.mp4'] = ['stall', 'half', 'ok'];
    const p = preload({ '/a.mp4': 10 });
    await vi.advanceTimersByTimeAsync(STALL_MS - 100);
    expect(asked).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(2 * STALL_MS + 3000);
    expect(asked).toHaveLength(3);
    expect(p.done()).toBe(true);
    expect(p.bytes()).toBe(10);
    expect(inMemory('/a.mp4')).toMatch(/^blob:/);
  });
  it('goes on without a file that never comes, so the page is not held for ever', async () => {
    replies['/b.mp4'] = Array.from({ length: TRIES }, () => 'fail' as const);
    const p = preload({ '/b.mp4': 10 });
    await vi.advanceTimersByTimeAsync(20_000);
    expect(asked).toHaveLength(TRIES);
    expect(p.done()).toBe(true);
    expect(p.bytes()).toBe(0);
    expect(inMemory('/b.mp4')).toBeNull();
  });
});
