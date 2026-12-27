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
  /** Hidden from people. A simple bot fills it. */
  website: string;
};
export const EMPTY: Answers = { want: [], who: [], phone: '', company: '', travel_by: [], out_when: [], area: '', team_size: '', name: '', email: '', age: '', gender: '', easier: '', agree: false, adult: false, website: '' };

/** An employer who neither travels nor guards has no phone to give, and is asked about the team. */
export const onlyEmployer = (a: Answers): boolean => a.who.length === 1 && a.who[0] === 'employer';
export const isEmployer = (a: Answers): boolean => a.who.includes('employer');

/** The trip questions, worded for whoever is answering. */
export function tripQuestions(a: Answers): { by: string; when: string } {
  if (a.who.includes('traveller')) return { by: 'I usually travel by', when: "I'm usually out" };
  return { by: 'They usually travel by', when: onlyEmployer(a) ? 'My team usually travels' : "They're usually out" };
}

export const isEmail = (s: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim()) && s.trim().length <= 254;

/** The first thing step `n` still needs: the field to go to and what to say. Null when it can be left. */
export function missing(n: number, a: Answers): { field: keyof Answers; say: string } | null {
  if (n === 0) {
    if (!a.want.length) return { field: 'want', say: 'Pick what you want to do.' };
    if (!a.who.length) return { field: 'who', say: 'Pick who you are.' };
    if (!onlyEmployer(a) && !a.phone) return { field: 'phone', say: 'Pick your phone.' };
    if (isEmployer(a) && !a.company.trim()) return { field: 'company', say: 'Add your company.' };
  }
  if (n === 2) {
    if (!a.name.trim()) return { field: 'name', say: 'Add your name.' };
    if (!isEmail(a.email)) return { field: 'email', say: 'Add a full email address.' };
    if (!a.age) return { field: 'age', say: 'Choose your age.' };
    if (!a.gender) return { field: 'gender', say: 'Choose your gender.' };
  }
  if (n === 3) {
    if (!a.agree) return { field: 'agree', say: 'Tick both boxes to join.' };
    if (!a.adult) return { field: 'adult', say: 'Tick both boxes to join.' };
  }
  return null;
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

/** The project in Mumbai and its public key, which is made to be in a page: it may join and leave the list and do nothing else (signups.sql). */
export const API = 'https://mkhqerxrmkoxqkejnkza.supabase.co/rest/v1/rpc';
export const KEY = 'set-in-the-environment';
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

/** A filled hidden field gets the same answer and is not sent. */
export const join = async (a: Answers): Promise<boolean> => (a.website ? true : post('join_waitlist', { entry: entry(a) }));
export const leave = (email: string): Promise<boolean> => post('leave_waitlist', { email: email.trim().toLowerCase() });
