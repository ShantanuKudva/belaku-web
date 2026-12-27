// What the Rig writes each frame and the sets and the lantern read: the eased time in screens, the
// first cluster's progress 0 to 1 (`p`), the second cluster's (`q`) and the clock in ms. One
// mutable object, so nothing re-renders. `run` is what the second cluster learns as it loads (the splat's path and whether the splat is ready) and `second` is its camera; `film` is which of the four filmed clips of beats C1 to C4 can show a frame (lib/film.ts).
import { createContext, useContext, type RefObject } from 'react';
import { newFilmRun, type FilmRun } from '../../lib/film';
import { newRun, type Run, type Second } from '../../lib/second';

export type Scrub = { t: number; p: number; q: number; now: number; run: Run; second: Second | null; film: FilmRun };

export const newScrub = (): Scrub => ({ t: 0, p: 0, q: 0, now: 0, run: newRun(), second: null, film: newFilmRun() });

export const ScrubContext = createContext<RefObject<Scrub>>({ current: newScrub() });
export const useScrub = () => useContext(ScrubContext);
