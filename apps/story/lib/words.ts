// Every word on the page, by beat id, exactly as section 8 of
// docs/adr/landing-and-waitlist.md has it. test/words.test.tsx holds this file equal to the ADR's
// table, so a line changes in the ADR first. #927 adds Kannada beside each entry.

export type Words = { label?: string; headline?: string; under?: string };

/** An `under` cell may end in a footnote, written in the ADR after this marker. */
export const FOOTNOTE_MARK = ' Footnote: ';

export const WORDS: Record<string, Words> = {
  '1': { label: 'MADE FOR LATE BUSES. BUILT FOR THE WALK AFTER.', headline: 'Belaku™', under: "The world's most overqualified paper lantern. Join the waitlist." },
  '2': { headline: "Isn't just a lantern.", under: 'Powered by paper*. Footnote: *And every woman who walked here before you.' },
  '3': { label: 'THREE TAPS. NO NAME.', headline: 'Seen something? Say it.', under: 'Followed, catcalled, a dark stretch, a rude driver, a snatched phone. Three taps, and your name stays out of it.' },
  '4': { label: 'IT COUNTS', headline: 'Reports that go somewhere.', under: 'See how many trips have passed the spot you flagged.' },
  '6': { label: 'BUS. METRO. AUTO. WALK.', headline: 'The whole way home.', under: 'Leg by leg, down to the walk from the drop point. Leave the route whenever you like: that alone never raises an alarm.' },
  c1: { label: 'PAIRING: REQUIRED', headline: 'Who should know?', under: "Destination: yours. Arrival time: yours. People: at least one.* Footnote: *Same way home every night? One tap starts it. Made for the last bus: when you're in, your people know. In an auto, the plate goes in a ride note. Your people see it only if something goes wrong." },
  c2: { label: '90 SECONDS', headline: 'Are you okay?', under: 'If something looks off, Belaku asks. No answer in 90 seconds, and her people get an alert with her live location. Answer from the lock screen, no unlock needed.* Footnote: *Nobody has to watch the map. The app checks in every 15 seconds. Low battery? Your people hear first. Out late, no address? Set a check-in time. Miss it, and your people hear.' },
  c3: { label: 'ONE TAP', headline: 'SOS.', under: 'Your people, the 112 dialer, and people nearby who chose to help.* Footnote: *Not ready for SOS? Start a pretend call and step away.' },
  c4: { label: 'LIGHT OUT', headline: "Tomorrow, it's on the map.", under: 'Three taps, and the dark stretch shows for everyone who walks it from the next day. Your name stays out of it.' },
  map: { label: 'COMING LATER', headline: 'One way home. Four ways to travel.', under: 'Each stop is something women report on the way.' },
  p1: { label: 'After the first beta', headline: 'Planned it in Maps? Paste it.', under: 'A Google Maps or Apple Maps link becomes your trip.' },
  p2: { headline: 'Bus running late?', under: "Tap I'm waiting. Belaku won't ask why you've stopped." },
  p3: { headline: 'Leave the app. It stays.', under: 'Your trip stays in view. Add ten minutes, or press SOS, without opening the app.' },
  p4: { headline: 'It works both ways.', under: 'Look out for your friends too. Their trip shows on your Home.' },
  p5: { headline: 'Your trips stay yours.', under: 'The last 30 days, behind Face ID. Delete any of them.' },
  end: { headline: "Not out yet. I'm on it.", under: "I'm building Belaku in Bengaluru. Join the list and I'll invite you when there's a version to try. Footnote: Built for women. Open to everyone." },
};
