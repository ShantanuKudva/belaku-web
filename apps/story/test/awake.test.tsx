// The form waits for the waitlist's database (docs/page.md, "While the list is being reached").
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignUp } from '../components/SignUp';
import { MOST, SAY_AFTER, WAITS, newWatch } from '../lib/awake';
import { API, answers } from '../lib/signup';

const root = new URL('../../..', import.meta.url).pathname;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('the watch', () => {
  it('asks once when it is awake, however often it is started', async () => {
    const ask = vi.fn(async () => true);
    const w = newWatch(ask);
    w.start();
    w.start();
    await vi.advanceTimersByTimeAsync(60_000);
    w.start();
    expect(w.state()).toBe('awake');
    expect(ask).toHaveBeenCalledTimes(1);
  });
  it('says so after two tries, goes on asking, and turns when the answer comes', async () => {
    let up = false;
    const seen: string[] = [];
    const w = newWatch(async () => up);
    w.subscribe(() => seen.push(w.state()));
    w.start();
    await vi.advanceTimersByTimeAsync(0);
    expect(w.state()).toBe('asking');
    await vi.advanceTimersByTimeAsync(WAITS[SAY_AFTER - 2]);
    expect(w.state()).toBe('asleep');
    up = true;
    await vi.advanceTimersByTimeAsync(WAITS[1]);
    expect(seen).toEqual(['asleep', 'awake']);
  });
  it('asks again at once when pressed, without a second request at a time', async () => {
    const ask = vi.fn(async () => false);
    const w = newWatch(ask);
    w.start();
    await vi.advanceTimersByTimeAsync(WAITS[0]);
    expect(ask).toHaveBeenCalledTimes(2);
    w.start();
    w.start();
    expect(w.state()).toBe('asking');
    await vi.advanceTimersByTimeAsync(0);
    expect(ask).toHaveBeenCalledTimes(3);
    expect(w.state()).toBe('asleep');
  });
  it('stops in the end, and starts again when asked', async () => {
    const ask = vi.fn(async () => false);
    const w = newWatch(ask);
    w.start();
    await vi.advanceTimersByTimeAsync(3_600_000);
    expect(ask).toHaveBeenCalledTimes(MOST);
    w.start();
    expect(w.state()).toBe('asking');
    await vi.advanceTimersByTimeAsync(0);
    expect(ask).toHaveBeenCalledTimes(MOST + 1);
  });
});

describe('the question', () => {
  it('reaches the table and can change nothing: it names an address no row can have', async () => {
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal('fetch', async (u: string, i: RequestInit) => { calls.push([u, i]); return new Response(null, { status: 204 }); });
    expect(await answers()).toBe(true);
    expect(calls[0][0]).toBe(`${API}/leave_waitlist`);
    expect(calls[0][1].body).toBe('{"email":""}');
    expect(readFileSync(`${root}apps/story/signups.sql`, 'utf8')).toMatch(/email text not null unique check \([^\n]*length\(email\) between 5 and/);
  });
  it('goes to the project the environment names, with its key', async () => {
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL', 'https://project.example');
    vi.stubEnv('NEXT_PUBLIC_SUPABASE_KEY', 'public-key');
    vi.resetModules();
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal('fetch', async (u: string, i: RequestInit) => { calls.push([u, i]); return new Response(null, { status: 204 }); });
    expect(await (await import('../lib/signup')).answers()).toBe(true);
    vi.unstubAllEnvs();
    expect(calls[0][0]).toBe('https://project.example/rest/v1/rpc/leave_waitlist');
    expect(calls[0][1].headers).toMatchObject({ apikey: 'public-key' });
  });
  it('is the same one Vercel asks a few times a day', () => {
    const job = readFileSync(`${root}api/keep-awake.js`, 'utf8');
    for (const s of ['NEXT_PUBLIC_SUPABASE_URL', 'NEXT_PUBLIC_SUPABASE_KEY', '/rest/v1/rpc/leave_waitlist', '{"email":""}']) expect(job).toContain(s);
    const { crons } = JSON.parse(readFileSync(`${root}vercel.json`, 'utf8')) as { crons: { path: string; schedule: string }[] };
    expect(crons.length).toBeGreaterThanOrEqual(3);
    // Vercel keeps one time for each path, so each has its own.
    expect(new Set(crons.map((c) => c.path)).size).toBe(crons.length);
    // The free plan refuses a job that runs more than once a day.
    for (const c of crons) expect(c).toEqual({ path: expect.stringMatching(/^\/api\/keep-awake\?at=\d+$/), schedule: expect.stringMatching(/^\d+ \d+ \* \* \*$/) });
  });
});

describe('the form', () => {
  it('is not there until the database has answered, and the survey is', () => {
    const html = renderToStaticMarkup(<SignUp />);
    expect(html).toContain('Opening the list...');
    expect(html).not.toMatch(/<input|type="submit"/);
    expect(html).toContain('Take the anonymous survey');
  });
  it('uses the words of docs/page.md', () => {
    const page = readFileSync(`${root}docs/page.md`, 'utf8');
    const src = readFileSync(`${root}apps/story/components/SignUp.tsx`, 'utf8').replaceAll('&apos;', "'");
    for (const s of ['Opening the list...', "The list isn't open right now.", 'Try again in a few minutes.', 'Try again']) {
      expect(page).toContain(s);
      expect(src).toContain(s);
    }
  });
});

describe('the credits', () => {
  it('say on the page what docs/page.md says about the videos', () => {
    const said = 'The videos are AI-generated. All visuals are for illustration only.';
    expect(readFileSync(`${root}docs/page.md`, 'utf8')).toContain(said);
    expect(readFileSync(`${root}apps/story/components/PhoneWords.tsx`, 'utf8')).toContain(said);
  });
});
