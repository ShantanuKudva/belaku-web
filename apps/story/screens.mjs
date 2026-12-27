// The app screens the story page shows (docs/adr/landing-and-waitlist.md section 8, "App screen"
// column). One entry per screen. `capture` is the iPhone capture in docs/wireframes/iphone that the
// still is made from; it is null for a screen that LOCKED.md does not mark approved, which shows as
// a plain outline with its name until it is.
export const WIDTH = 1179; // the phone model's screen, in pixels
export const HEIGHT = 2556;
/** Every still must stay under this, and so must all of them together. The page budget is 14 MB and
 * the first beat 1 MB (budget-phone.mjs); a screen loads with its own beat, after the first. */
export const MAX_STILL_BYTES = 120_000;
export const MAX_TOTAL_BYTES = 600_000;

export const SCREENS = [
  { key: 'home', name: 'Home', locked: 'W-02', capture: 'w02-default.jpg', beats: ['1'] },
  { key: 'report', name: 'Report', locked: 'W-17', capture: 'w17-kind.jpg', beats: ['3'] },
  { key: 'my-reports', name: 'My reports', locked: 'W-18', capture: null, beats: ['4'] },
  { key: 'start-trip', name: 'Start trip', locked: 'W-03', capture: 'w03-default.jpg', beats: [] },
  { key: 'active-trip', name: 'Active trip', locked: 'W-04', capture: 'w04-default.jpg', beats: [] },
  { key: 'fake-call', name: 'Fake call', locked: 'W-12', capture: null, beats: [] },
  { key: 'guardian-alert', name: "Guardian's alert", locked: 'W-09', capture: 'w09-default.jpg', beats: [] },
  { key: 'the-check', name: 'The check', locked: 'W-05', capture: null, beats: [] },
  { key: 'sos', name: 'SOS', locked: 'W-08', capture: null, beats: [] },
];
