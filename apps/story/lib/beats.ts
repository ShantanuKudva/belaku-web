// The beats, in order, each with its pinned length in screens.
// Lengths follow docs/adr/landing-and-waitlist.md section 8. Beats c1 to c4 are the four filmed clips.

export type Beat = {
  id: string;
  screens: number;
  /** An alarm clip (c2, c3): the header lantern dims while it is on screen. */
  lanternOff?: boolean;
};

export const BEATS: readonly Beat[] = [
  { id: '1', screens: 2 },
  { id: '2', screens: 3 },
  { id: '3', screens: 3 },
  { id: '4', screens: 2 },
  // Beat 5, the night map, went on 2026-12-27: the page ends on the map (#1392). The others keep their numbers.
  { id: '6', screens: 3 },
  { id: 'c1', screens: 4 },
  { id: 'c2', screens: 5, lanternOff: true },
  // Clip 4 before clip 3, so clip 3's happy ending, the city as pixel art, closes the clips (founder, 2026-12-26).
  // C4 and C3 are longer than their first cut so each clip plays at about seven seconds of footage per screen, as C2
  // does: at four screens clip 3 ran 28 s over 2.4 screens and read too fast (founder, 2026-12-26).
  { id: 'c4', screens: 5 },
  { id: 'c3', screens: 6, lanternOff: true },
  // The skyline's lights form a map and one trip home crosses it (#1390, lib/map-ending.ts). It replaced the end card on 2026-12-27.
  { id: 'map', screens: 10.4 },
  // The phone grows out of the map's Home pin and shows five of the app's screens, then its last screen opens into the
  // cream page that ends the story (#1391, lib/phone-show.ts). p3 is longer, since the scroll opens the trip over it.
  { id: 'p1', screens: 1.65 },
  { id: 'p2', screens: 0.85 },
  { id: 'p3', screens: 1.9 },
  { id: 'p4', screens: 0.85 },
  { id: 'p5', screens: 1.4 },
  { id: 'end', screens: 0.5 },
];

/** Whether the header lantern is lit while this beat is on screen. An unknown id stays lit. */
export function lanternLit(id: string): boolean {
  return !BEATS.find((b) => b.id === id)?.lanternOff;
}
