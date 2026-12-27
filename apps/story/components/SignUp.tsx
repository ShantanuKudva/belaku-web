'use client';
// The cream page's own content (#925): why to join and when, beside a form of four short steps, so the page never has to
// scroll. On a phone the reasons come first and the form takes the screen after a tap. What it asks and sends is lib/signup.ts.
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react';
import { newWatch, type Awake } from '../lib/awake';
import {
  AGE, AREA, CONSENT, EMPTY, GENDER, OUT_WHEN, PHONE, STEPS, SURVEY, TEAM_SIZE, TRAVEL_BY, WANT, WHO,
  answers, emailProblem, isEmployer, join, leave, onlyEmployer, problems, tripQuestions, type Answers, type Problems,
} from '../lib/signup';
import { GLAD_AFTER_MS, GLAD_MS, gladFrames } from '../lib/glad';
import { happyPlacement } from '../lib/loader';
import { FOOTNOTE_MARK, WORDS } from '../lib/words';

type Options = readonly (readonly [string, string])[];
type Lists = 'want' | 'who' | 'travel_by' | 'out_when';
type Phase = 'form' | 'sending' | 'failed' | 'joined' | 'leave' | 'leaving' | 'leave-failed' | 'left';

/** Started when the page opens, so the answer is in before anyone reaches the form. */
const watch = newWatch(answers);
const atFirst = (): Awake => 'asking';

export function SignUp({ children }: { children?: ReactNode }) {
  const [a, setA] = useState<Answers>(EMPTY);
  const [step, setStep] = useState(0);
  const [way, setWay] = useState(1);
  const [phase, setPhase] = useState<Phase>('form');
  /** Whether she has tried to leave this step, after which everything it still needs is shown. */
  const [tried, setTried] = useState(false);
  /** Boxes she has filled in and left. */
  const [seen, setSeen] = useState<readonly (keyof Answers)[]>([]);
  /** On a phone: whether the form has the screen. */
  const [open, setOpen] = useState(false);
  const awake = useSyncExternalStore(watch.subscribe, watch.state, atFirst);
  useEffect(() => watch.start(), []);
  const form = useRef<HTMLFormElement>(null);
  /** Set by a press, so the focus moves with her and never on load. It goes to the step's number and not to a field, which would open a phone's keyboard over it. On a phone too short for a step, the browser brings the number into view. */
  const moved = useRef(false);

  useEffect(() => {
    if (!moved.current) return;
    moved.current = false;
    form.current?.querySelector<HTMLElement>('.prog, .step, .result')?.focus();
  }, [step, open, phase]);

  const set = <K extends keyof Answers>(k: K, v: Answers[K]) => {
    setA((was) => ({ ...was, [k]: v }));
  };
  const toggle = (k: Lists, v: string) => set(k, a[k].includes(v) ? a[k].filter((x) => x !== v) : [...a[k], v]);
  const go = (n: number) => {
    moved.current = true;
    setWay(n < step ? -1 : 1);
    setTried(false);
    setSeen([]);
    setStep(n);
  };
  const turn = (p: Phase) => {
    moved.current = true;
    setTried(false);
    setSeen([]);
    setPhase(p);
  };

  const send = async () => {
    setPhase('sending');
    turn((await join(a)) ? 'joined' : 'failed');
  };
  const sendLeave = async () => {
    setPhase('leaving');
    turn((await leave(a.email)) ? 'left' : 'leave-failed');
  };
  const leavingList = phase === 'leave' || phase === 'leaving' || phase === 'leave-failed';
  const mail = emailProblem(a.email);
  const needs: Problems = leavingList ? (mail ? { email: mail } : {}) : problems(step, a);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (phase === 'sending' || phase === 'leaving') return;
    const first = (Object.keys(needs) as (keyof Answers)[])[0];
    if (first) {
      setTried(true);
      // No preventScroll: on a short phone the first one may be out of sight in the form's own block.
      form.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
    } else if (leavingList) void sendLeave();
    else if (step < STEPS - 1) go(step + 1);
    else void send();
  };
  /** What to show under a question now: after a try to go on, or for a box she filled in wrongly and left. */
  const wrong = (k: keyof Answers): string | undefined => (tried || (seen.includes(k) && a[k] !== '') ? needs[k] : undefined);
  const error = (k: keyof Answers) => (wrong(k) ? <span className="wrong" id={`wrong-${k}`}>{wrong(k)}</span> : null);
  const marks = (k: keyof Answers) => ({ 'aria-invalid': wrong(k) ? true : undefined, 'aria-describedby': wrong(k) ? `wrong-${k}` : undefined });
  /** After the press that took her out of the box has landed, so the message never moves the button from under it. */
  const left = (k: keyof Answers) => () => void setTimeout(() => setSeen((was) => (was.includes(k) ? was : [...was, k])), 250);

  const pills = (k: Lists, options: Options, legend: string) => (
    <fieldset>
      <legend>{legend} <small>pick any</small></legend>
      <div className="seg">
        {options.map(([v, label]) => (
          <label key={v}>
            <input type="checkbox" name={k} value={v} checked={a[k].includes(v)} onChange={() => toggle(k, v)} {...marks(k)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {error(k)}
    </fieldset>
  );
  const select = (k: 'area' | 'team_size' | 'age' | 'gender', options: Options, label: string) => (
    <label className="field">
      <b>{label}</b>
      <select name={k} value={a[k]} data-empty={a[k] === '' || undefined} onChange={(e) => set(k, e.target.value)} {...marks(k)}>
        <option value="">Choose</option>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
      {error(k)}
    </label>
  );
  const email = (
    <label className="field">
      <b>Email</b>
      <input type="email" name="email" autoComplete="email" maxLength={254} value={a.email} onChange={(e) => set('email', e.target.value)} onBlur={left('email')} {...marks('email')} />
      {error('email')}
    </label>
  );
  const asks = tripQuestions(a);
  const busy = phase === 'sending' || phase === 'leaving';
  const done = phase === 'joined' || phase === 'left';
  const last = step === STEPS - 1;
  const [first, second] = (WORDS.end.headline ?? '').split(/(?<=\.) /);
  const [under, note] = (WORDS.end.under ?? '').split(FOOTNOTE_MARK);

  return (
    <div className="join" data-open={open || undefined}>
      <div className="pitch">
        <h2>{first} <em>{second}</em></h2>
        <p>{under}</p>
        <p><strong>{note}</strong></p>
        <dl>
          <div><dt>iPhone and Android beta</dt><dd>Late 2027, tentative</dd></div>
          <div><dt>Where</dt><dd>Bengaluru first</dd></div>
        </dl>
        <p className="small">Dates may move. Invitations go out in batches.</p>
        <button type="button" className="begin" onClick={() => { moved.current = true; setOpen(true); }}>Join the list</button>
        {SURVEY ? <Ask /> : null}
        {children}
      </div>
      <form ref={form} noValidate onSubmit={submit} aria-label={leavingList ? 'Leave the list' : 'Join the list'}>
        {awake !== 'awake' ? (
          <div className="result waits" role="status" tabIndex={-1}>
            {awake === 'asking' ? 'Opening the list...' : (
              <>
                <b>The list isn&apos;t open right now.</b>
                Try again in a few minutes.
              </>
            )}
            <div className="nav">
              <button type="button" className="quiet first" onClick={() => setOpen(false)}>Back</button>
              {awake === 'asleep' ? <button type="button" onClick={() => watch.start()}>Try again</button> : null}
            </div>
          </div>
        ) : done ? (
          <div className="result" role="status" tabIndex={-1}>
            <Glad plays={phase === 'joined'} />
            <b>{phase === 'joined' ? "You're on the list." : "You're off the list."}</b>
            {phase === 'joined' ? "I'll email you when your invitation is ready." : 'Your details are deleted.'}
            {phase === 'joined' && SURVEY ? (
              <div className="more">
                <b>Got five minutes?</b>
                Tell me about getting home in Bengaluru. The survey isn&apos;t linked to your sign-up.
                <Survey />
              </div>
            ) : null}
          </div>
        ) : (
          <>
            {leavingList ? (
              <div className="step" tabIndex={-1}>
                <h3>Leave the list</h3>
                <p className="hintline">I delete everything you gave me.</p>
                {email}
              </div>
            ) : (
              <>
                <div className="prog" tabIndex={-1}>
                  <span aria-live="polite">Step {step + 1} of {STEPS}</span>
                  <div className="bars" aria-hidden="true">{Array.from({ length: STEPS }, (_, i) => <i key={i} className={i <= step ? 'on' : undefined} />)}</div>
                </div>
                <div className="step" tabIndex={-1} key={step} data-step={step + 1} data-way={way}>
                  {step === 0 ? (
                    <>
                      {pills('want', WANT, 'I want to')}
                      {pills('who', WHO, "I'm")}
                      {onlyEmployer(a) ? null : (
                        <fieldset>
                          <legend>My phone</legend>
                          <div className="seg">
                            {PHONE.map(([v, label]) => (
                              <label key={v}>
                                <input type="radio" name="phone" value={v} checked={a.phone === v} onChange={() => set('phone', v)} {...marks('phone')} />
                                <span>{label}</span>
                              </label>
                            ))}
                          </div>
                          {error('phone')}
                        </fieldset>
                      )}
                      {isEmployer(a) ? (
                        <label className="field"><b>Company</b><input type="text" name="company" autoComplete="organization" maxLength={120} value={a.company} onChange={(e) => set('company', e.target.value)} onBlur={left('company')} {...marks('company')} />{error('company')}</label>
                      ) : null}
                    </>
                  ) : null}
                  {step === 1 ? (
                    <>
                      <p className="hintline">All optional. Helps me plan what to build.</p>
                      {onlyEmployer(a) ? null : pills('travel_by', TRAVEL_BY, asks.by)}
                      {pills('out_when', OUT_WHEN, asks.when)}
                      <div className="two">
                        {select('area', AREA, 'Part of Bengaluru')}
                        {isEmployer(a) ? select('team_size', TEAM_SIZE, 'Team size') : null}
                      </div>
                    </>
                  ) : null}
                  {step === 2 ? (
                    <>
                      <div className="two names">
                        <label className="field"><b>Name</b><input type="text" name="name" autoComplete="name" maxLength={80} value={a.name} onChange={(e) => set('name', e.target.value)} onBlur={left('name')} {...marks('name')} />{error('name')}</label>
                        {email}
                      </div>
                      <div className="two">
                        {select('age', AGE, 'Age')}
                        {select('gender', GENDER, 'Gender')}
                      </div>
                    </>
                  ) : null}
                  {last ? (
                    <>
                      <label className="field">
                        <b>What would make the trip home easier? <small>optional</small></b>
                        <textarea name="easier" rows={2} maxLength={500} value={a.easier} onChange={(e) => set('easier', e.target.value)} />
                      </label>
                      <p className="consent">{CONSENT} You can <button type="button" className="link" onClick={() => turn('leave')}>leave the list</button> at any time.</p>
                      <div className="ticks">
                        <label><input type="checkbox" name="agree" checked={a.agree} onChange={(e) => set('agree', e.target.checked)} {...marks('agree')} />I agree.{error('agree')}</label>
                        <label><input type="checkbox" name="adult" checked={a.adult} onChange={(e) => set('adult', e.target.checked)} {...marks('adult')} />I am 18 or older.{error('adult')}</label>
                      </div>
                    </>
                  ) : null}
                </div>
              </>
            )}
            <p className="need" role="alert">{phase === 'failed' ? "Your sign-up didn't go through." : phase === 'leave-failed' ? "That didn't go through. You're still on the list." : ''}</p>
            <div className="nav">
              <button type="button" className={`quiet${step === 0 && !leavingList ? ' first' : ''}`} disabled={busy} onClick={() => (leavingList ? turn('form') : step > 0 ? (setPhase('form'), go(step - 1)) : setOpen(false))}>Back</button>
              <button type="submit" disabled={busy}>{busy ? 'Sending...' : phase === 'failed' || phase === 'leave-failed' ? 'Retry' : leavingList ? 'Leave the list' : last ? 'Join the list' : 'Next'}</button>
            </div>
            {step === 0 && !leavingList ? <p className="already">Already on it? <button type="button" className="link" onClick={() => turn('leave')}>Leave the list</button></p> : null}
          </>
        )}
      </form>
    </div>
  );
}

/** The happy lantern. When she joins it lights and bounces; when she leaves it is only there. */
function Glad({ plays }: { plays: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!plays || !box.current || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const bounce = box.current.animate(gladFrames(), { duration: GLAD_MS, delay: GLAD_AFTER_MS, iterations: Infinity });
    return () => bounce.cancel();
  }, [plays]);
  return (
    <div className="glad" data-plays={plays || undefined} aria-hidden="true">
      <div ref={box}>
        <img className="happy" src="/loader-happy.webp" alt="" style={happyPlacement()} />
        {plays ? <img className="unlit" src="/loader-unlit.webp" alt="" /> : null}
      </div>
    </div>
  );
}

function Survey() {
  return <a className="survey" href={SURVEY} target="_blank" rel="noopener noreferrer">Take the anonymous survey <span aria-hidden="true">→</span></a>;
}

/** The survey is for everyone, whether or not they sign up. */
function Ask() {
  return (
    <div className="ask">
      <span className="note">Sign up or not, this helps.</span>
      <svg className="arrow" viewBox="0 0 64 46" aria-hidden="true">
        <path pathLength="1" d="M4 7C26 1 47 10 50 38" />
        <path pathLength="1" d="M39 28L50.500 39.500L59 26" />
      </svg>
      <Survey />
    </div>
  );
}
