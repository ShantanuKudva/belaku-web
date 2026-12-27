// The sign-up (#925; docs/adr/landing-and-waitlist.md sections 2 and 3).
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AGE, API, AREA, CONSENT, CONSENT_VERSION, EMPTY, GENDER, OUT_WHEN, PHONE, SURVEY, TEAM_SIZE, TRAVEL_BY, WANT, WHO, entry, isEmail, join, leave, missing, tripQuestions, type Answers } from '../lib/signup';

const story = new URL('..', import.meta.url).pathname;
const sql = readFileSync(`${story}signups.sql`, 'utf8');
const adr = readFileSync(`${story}../../docs/page.md`, 'utf8');
const full: Answers = { ...EMPTY, want: ['test'], who: ['traveller'], phone: 'iphone', name: ' Meera ', email: ' Meera@Example.com ', age: '25-34', gender: 'woman', agree: true, adult: true };

afterEach(() => vi.unstubAllGlobals());

describe('the steps', () => {
  it('ask for what they need, one thing at a time, and the second for nothing', () => {
    expect(missing(0, EMPTY)?.field).toBe('want');
    expect(missing(0, { ...EMPTY, want: ['wait'] })?.field).toBe('who');
    expect(missing(0, { ...EMPTY, want: ['wait'], who: ['guardian'] })?.field).toBe('phone');
    expect(missing(1, EMPTY)).toBeNull();
    expect(missing(2, EMPTY)?.field).toBe('name');
    expect(missing(3, { ...full, adult: false })?.field).toBe('adult');
    for (const n of [0, 1, 2, 3]) expect(missing(n, full)).toBeNull();
  });
  it('ask an employer for the company, and only one who also travels or guards for a phone', () => {
    const boss = { ...EMPTY, want: ['wait'], who: ['employer'] };
    expect(missing(0, boss)?.field).toBe('company');
    expect(missing(0, { ...boss, company: 'Acme' })).toBeNull();
    expect(missing(0, { ...boss, who: ['employer', 'guardian'], company: 'Acme' })?.field).toBe('phone');
  });
  it('word the trip questions for whoever answers', () => {
    expect(tripQuestions({ ...EMPTY, who: ['traveller', 'employer'] }).by).toBe('I usually travel by');
    expect(tripQuestions({ ...EMPTY, who: ['guardian'] }).when).toBe("They're usually out");
    expect(tripQuestions({ ...EMPTY, who: ['employer'] }).when).toBe('My team usually travels');
  });
  it('know an email from a slip', () => {
    for (const e of ['a@b.co', ' a.b+c@d.org ']) expect(isEmail(e), e).toBe(true);
    for (const e of ['', 'a', 'a@b', 'a b@c.co', '@b.co']) expect(isEmail(e), e).toBe(false);
  });
});

describe('what is sent', () => {
  it('is tidy, and leaves out what she did not answer', () => {
    expect(entry(full)).toEqual({ email: 'meera@example.com', name: 'Meera', age: '25-34', gender: 'woman', want: ['test'], who: ['traveller'], phone: 'iphone', consent: CONSENT_VERSION, adult: true });
  });
  it('drops an answer to a question she no longer sees', () => {
    const was = { ...full, company: 'Acme', team_size: '1000+' };
    expect(entry(was)).not.toHaveProperty('company');
    expect(entry(was)).not.toHaveProperty('team_size');
    expect(entry({ ...full, who: ['employer'], company: 'Acme', travel_by: ['bus'] })).not.toHaveProperty('travel_by');
    expect(entry({ ...full, who: ['employer'], company: 'Acme' })).not.toHaveProperty('phone');
  });
  it('goes to the two functions, and a refusal or no network is a failure and nothing more', async () => {
    const calls: [string, RequestInit][] = [];
    vi.stubGlobal('fetch', async (u: string, i: RequestInit) => { calls.push([u, i]); return new Response(null, { status: 204 }); });
    expect(await join(full)).toBe(true);
    expect(await leave(' Meera@Example.com ')).toBe(true);
    expect(calls.map(([u]) => u)).toEqual([`${API}/join_waitlist`, `${API}/leave_waitlist`]);
    expect(JSON.parse(String(calls[0][1].body))).toEqual({ entry: entry(full) });
    expect(JSON.parse(String(calls[1][1].body))).toEqual({ email: 'meera@example.com' });
    vi.stubGlobal('fetch', async () => new Response('no', { status: 400 }));
    expect(await join(full)).toBe(false);
    vi.stubGlobal('fetch', async () => { throw new TypeError('offline'); });
    expect(await join(full)).toBe(false);
  });
  it('has no box people cannot see, which a phone could fill for them', () => {
    const form = readFileSync(`${story}components/SignUp.tsx`, 'utf8');
    for (const input of form.match(/<input[^>]*>/g) ?? []) expect(input).not.toMatch(/aria-hidden|type="hidden"|tabIndex=\{-1\}/);
  });
});

describe('the database file', () => {
  it('accepts every answer the form offers', () => {
    for (const o of [WANT, WHO, PHONE, TRAVEL_BY, OUT_WHEN, AREA, TEAM_SIZE, AGE, GENDER]) for (const [v] of o) expect(sql, v).toContain(`'${v}'`);
  });
  it('lets the page join and leave, and gives it no way to the rows', () => {
    const grants = sql.match(/^grant .*$/gm);
    expect(grants).toEqual(['grant execute on function public.join_waitlist(jsonb), public.leave_waitlist(text) to anon;']);
    expect(sql).toContain('enable row level security');
    expect(sql).toContain('revoke all on waitlist.signups from public, anon, authenticated;');
    expect(sql).not.toMatch(/create policy/);
  });
  it('holds no secret, and neither does the page', () => {
    for (const s of [sql, readFileSync(`${story}lib/signup.ts`, 'utf8')]) expect(s).not.toMatch(/sb_secret|service_role|postgres(ql)?:\/\/|eyJ/);
  });
});

describe('the consent text', () => {
  it('is the ADR\'s, and names where it is kept and for how long', () => {
    expect(adr).toContain(CONSENT);
    for (const w of ['Supabase', 'Mumbai', 'Apple or Google', '30 days', 'end of 2028']) expect(CONSENT).toContain(w);
    expect(sql).toMatch(/interval '30 days'/);
    expect(sql).toMatch(/2028-12-31/);
  });
  it('comes with a survey address that carries nothing about her', () => {
    expect(SURVEY).toMatch(/^$|^https:\/\/(forms\.gle|docs\.google\.com\/forms)\/[^?]*$/);
  });
});
