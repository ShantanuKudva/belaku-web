// Whether the waitlist's database is awake (docs/page.md, "While the list is being reached"). The page starts asking as
// it opens, apart from everything else it loads, so the answer is there long before the form is. Supabase may take a
// moment after a quiet spell, so no answer is asked for again.

export type Awake = 'asking' | 'awake' | 'asleep';

/** After this many tries with no answer the page says so. It goes on asking. */
export const SAY_AFTER = 2;
/** The wait before each next try, in ms. The last is used from there on. */
export const WAITS = [2000, 5000, 15_000, 30_000];
/** Then it stops, so a tab left open does not ask for ever. The button starts it again. */
export const MOST = 12;

export type Watch = {
  state(): Awake;
  /** Starts asking, or asks again at once if it is waiting to. Does nothing while a request is out or once it has its answer. */
  start(): void;
  subscribe(tell: () => void): () => void;
};

/** One watch serves the whole page, so however many parts of it look, one request is out at a time. */
export function newWatch(ask: () => Promise<boolean>): Watch {
  let state: Awake = 'asking';
  let running = false;
  /** Ends the wait before the next try. */
  let hurry: (() => void) | null = null;
  const listeners = new Set<() => void>();
  const turn = (s: Awake) => {
    if (s === state) return;
    state = s;
    listeners.forEach((l) => l());
  };
  const run = async () => {
    for (let n = 1; n <= MOST; n++) {
      if (await ask()) {
        turn('awake');
        break;
      }
      if (n >= SAY_AFTER) turn('asleep');
      if (n < MOST) {
        await new Promise<void>((next) => {
          const timer = setTimeout(next, WAITS[Math.min(n, WAITS.length) - 1]);
          hurry = () => {
            clearTimeout(timer);
            next();
          };
        });
        hurry = null;
      }
    }
    running = false;
  };
  return {
    state: () => state,
    start: () => {
      if (state === 'awake') return;
      if (running) {
        if (!hurry || state === 'asking') return;
        turn('asking');
        hurry();
        return;
      }
      running = true;
      turn('asking');
      void run();
    },
    subscribe: (tell) => {
      listeners.add(tell);
      return () => listeners.delete(tell);
    },
  };
}
