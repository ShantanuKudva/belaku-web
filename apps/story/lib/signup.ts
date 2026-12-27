// The sign-up on the cream page (#925; docs/adr/landing-and-waitlist.md sections 2 and 3): what it asks, what each step
// needs, what is sent and where. Pure, apart from post(). signups.sql holds the same values and checks them again.

export const WANT = [['test', 'Test the beta'], ['wait', "Know when it's out"]] as const;
export const WHO = [['traveller', 'Travelling home'], ['guardian', 'A guardian'], ['employer', 'An employer']] as const;
export const PHONE = [['iphone', 'iPhone'], ['android', 'Android']] as const;
export const TRAVEL_BY = [['walk', 'Walking'], ['bus', 'Bus'], ['metro', 'Metro'], ['auto', 'Auto or cab'], ['own', 'My own vehicle']] as const;
export const OUT_WHEN = [['morning', 'Morning'], ['day', 'Daytime'], ['evening', 'Evening'], ['late', 'After 9 pm']] as const;
export const AREA = [['central', 'Central'], ['north', 'North'], ['south', 'South'], ['east', 'East'], ['west', 'West'], ['outside', 'Outside it']] as const;
export const TEAM_SIZE = [['under-50', 'Under 50'], ['50-249', '50 to 249'], ['250-999', '250 to 999'], ['1000+', '1,000 or more']] as const;
export const AGE = [['18-24', '18 to 24'], ['25-34', '25 to 34'], ['35-44', '35 to 44'], ['45-54', '45 to 54'], ['55+', '55 or older']] as const;
export const GENDER = [['woman', 'Woman'], ['man', 'Man'], ['non-binary', 'Non-binary'], ['another', 'Another gender'], ['unsaid', 'Prefer not to say']] as const;

export const STEPS = 4;

/** Kept with each sign-up. Change it with the text below. */
export const CONSENT_VERSION = '2026-12-27';
export const CONSENT =
  "I use your name and email to invite you to try Belaku, and to tell you when it's out if you asked. Age and gender tell me who Belaku is reaching. " +
  'Your other answers help me decide what to build and where to start. I keep all of it in a database run by Supabase, on servers in Mumbai. ' +
  'When your invitation is ready, I give your email to Apple or Google, who send it and may keep it outside India. ' +
  "I delete your details 30 days after I invite you, or by the end of 2028 if I haven't.";

/** The Google Form's share address, from the founder. Until it is here the page shows no survey. Nothing from the sign-up is ever added to it. */
export const SURVEY = 'https://docs.google.com/forms/d/e/1FAIpQLSctDmrQ1pkll5rWG5y_-VN7fHl5p8_YixAjgs1sExezDviwHQ/viewform';

export type Answers = {
  want: string[]; who: string[]; phone: string; company: string;
  travel_by: string[]; out_when: string[]; area: string; team_size: string;
  name: string; email: string; age: string; gender: string;
  easier: string; agree: boolean; adult: boolean;
};
export const EMPTY: Answers = { want: [], who: [], phone: '', company: '', travel_by: [], out_when: [], area: '', team_size: '', name: '', email: '', age: '', gender: '', easier: '', agree: false, adult: false };

/** An employer who neither travels nor guards has no phone to give, and is asked about the team. */
export const onlyEmployer = (a: Answers): boolean => a.who.length === 1 && a.who[0] === 'employer';
export const isEmployer = (a: Answers): boolean => a.who.includes('employer');

/** The trip questions, worded for whoever is answering. */
export function tripQuestions(a: Answers): { by: string; when: string } {
  if (a.who.includes('traveller')) return { by: 'I usually travel by', when: "I'm usually out" };
  return { by: 'They usually travel by', when: onlyEmployer(a) ? 'My team usually travels' : "They're usually out" };
}

/** A complete address at any provider, a work one too: a name, an @, and a domain with a dot and an ending. Whether it exists only an email can tell. */
export function isEmail(s: string): boolean {
  const e = s.trim();
  const [name, domain, more] = e.split('@');
  return e.length <= 254 && more === undefined && !!name && !!domain && name.length <= 64
    && /^[^\s.,;:<>()[\]"\\]+(\.[^\s.,;:<>()[\]"\\]+)*$/.test(name)
    && /^([\p{L}\p{N}]([\p{L}\p{M}\p{N}-]*[\p{L}\p{M}\p{N}])?\.)+(\p{L}[\p{L}\p{M}]+|xn--[a-z0-9-]+)$/iu.test(domain);
}

/** Any script and any length, so long as it has a letter and is not an address or a link. */
export const isName = (s: string): boolean => /\p{L}/u.test(s) && !/@|:\/\/|www\./i.test(s);

export type Problems = Partial<Record<keyof Answers, string>>;
const EMAIL_NEEDED = 'Add your email.';
const EMAIL_WRONG = 'Add a full email address, like name@example.com.';
export const emailProblem = (email: string): string | undefined => (!email.trim() ? EMAIL_NEEDED : isEmail(email) ? undefined : EMAIL_WRONG);

/** Everything step `n` still needs, each with what to say under it (docs/page.md, "The form's checks"), in the order they are asked. Empty when it can be left. */
export function problems(n: number, a: Answers): Problems {
  const p: Problems = {};
  if (n === 0) {
    if (!a.want.length) p.want = 'Pick at least one.';
    if (!a.who.length) p.who = 'Pick at least one.';
    if (!onlyEmployer(a) && !a.phone) p.phone = 'Pick your phone.';
    if (isEmployer(a) && !/[\p{L}\p{N}]/u.test(a.company)) p.company = 'Add your company.';
  }
  if (n === 2) {
    if (!a.name.trim()) p.name = 'Add your name.';
    else if (!isName(a.name)) p.name = 'Add your name, in letters.';
    const email = emailProblem(a.email);
    if (email) p.email = email;
    if (!a.age) p.age = 'Choose your age.';
    if (!a.gender) p.gender = 'Choose your gender.';
  }
  if (n === 3) {
    if (!a.agree) p.agree = 'Tick this to join.';
    if (!a.adult) p.adult = 'You need to be 18 or older to join.';
  }
  return p;
}

/** What is sent: only what was asked of this person, and no answer that was left empty. */
export function entry(a: Answers): Record<string, unknown> {
  const all: Record<string, unknown> = {
    email: a.email.trim().toLowerCase(), name: a.name.trim(), age: a.age, gender: a.gender, want: a.want, who: a.who,
    phone: onlyEmployer(a) ? '' : a.phone, company: isEmployer(a) ? a.company.trim() : '',
    travel_by: onlyEmployer(a) ? [] : a.travel_by, out_when: a.out_when, area: a.area, team_size: isEmployer(a) ? a.team_size : '',
    easier: a.easier.trim(), consent: CONSENT_VERSION, adult: a.adult,
  };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => v !== '' && !(Array.isArray(v) && v.length === 0)));
}

/** The project in Mumbai and its public key, from the environment (.env.example). The build puts both in the page, so the key must be the public one: it may join and leave the list and do nothing else (signups.sql). */
export const API = `${process.env.NEXT_PUBLIC_SUPABASE_URL ?? ''}/rest/v1/rpc`;
export const KEY = process.env.NEXT_PUBLIC_SUPABASE_KEY ?? '';
/** Long enough for a slow phone network. */
export const WAIT_MS = 15000;

/** Whether it went through. A failure says nothing more: the page offers Retry, and nothing about her is logged. */
async function post(name: string, body: unknown): Promise<boolean> {
  try {
    const r = await fetch(`${API}/${name}`, { method: 'POST', headers: { apikey: KEY, 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(WAIT_MS) });
    return r.ok;
  } catch {
    return false;
  }
}

/**
 * Whether the waitlist's database answers. It asks to take off an empty address, which no row can have (signups.sql), so
 * it reaches the table and changes nothing, however many people's pages ask at once.
 */
export const answers = (): Promise<boolean> => post('leave_waitlist', { email: '' });

/** Every press is sent. A hidden box to catch bots is not worth it: a phone's autofill can fill one, and she would be told she is on the list when nothing was saved. */
export const join = (a: Answers): Promise<boolean> => post('join_waitlist', { entry: entry(a) });
export const leave = (email: string): Promise<boolean> => post('leave_waitlist', { email: email.trim().toLowerCase() });
