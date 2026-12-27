# The page's words

The source of every word on the page, and of each part's length. Change it here first, then in `apps/story/lib/words.ts` and `lib/beats.ts`. The tests hold them to this file.

## The parts, in order

A length is in screens of scroll.

| # | Screens | Label | Headline | Under it | App screen |
|---|---|---|---|---|---|
| 1 | 2 | MADE FOR LATE BUSES. BUILT FOR THE WALK AFTER. | Belaku™ | The world's most overqualified paper lantern. Join the waitlist. | Home, on the table's phone |
| 2 | 3 |  | Isn't just a lantern. | Powered by paper*. Footnote: *And every woman who walked here before you. | None |
| 3 | 3 | THREE TAPS. NO NAME. | Seen something? Say it. | Followed, catcalled, a dark stretch, a rude driver, a snatched phone. Three taps, and your name stays out of it. | Report, an outline until approved |
| 4 | 2 | IT COUNTS | Reports that go somewhere. | See how many trips have passed the spot you flagged. | My reports, an outline until approved |
| 6 | 3 | BUS. METRO. AUTO. WALK. | The whole way home. | Leg by leg, down to the walk from the drop point. Leave the route whenever you like: that alone never raises an alarm. | None |
| C1 | 4 | PAIRING: REQUIRED | Who should know? | Destination: yours. Arrival time: yours. People: at least one.* Footnote: *Same way home every night? One tap starts it. Made for the last bus: when you're in, your people know. In an auto, the plate goes in a ride note. Your people see it only if something goes wrong. | W-21 on Amma's phone: the trip, then the check-in |
| C2 | 5 | 90 SECONDS | Are you okay? | If something looks off, Belaku asks. No answer in 90 seconds, and her people get an alert with her live location. Answer from the lock screen, no unlock needed.* Footnote: *Nobody has to watch the map. The app checks in every 15 seconds. Low battery? Your people hear first. Out late, no address? Set a check-in time. Miss it, and your people hear. | W-15 on her lock screen, then W-09 on Appa's phone |
| C4 | 5 | LIGHT OUT | Tomorrow, it's on the map. | Three taps, and the dark stretch shows for everyone who walks it from the next day. Your name stays out of it. | W-17 on her phone (kind, the road, sent), then W-16 with the dark stretch on the other phone |
| C3 | 6 | ONE TAP | SOS. | Your people, the 112 dialer, and people nearby who chose to help.* Footnote: *Not ready for SOS? Start a pretend call and step away. | W-30 on her phone, then W-09 SOS on both guardians' phones |
| Map | 10.4 | COMING LATER | One way home. Four ways to travel. | Each stop is something women report on the way. | None |
| P1 | 1.65 | After the first beta | Planned it in Maps? Paste it. | A Google Maps or Apple Maps link becomes your trip. | W-31, a link pasted |
| P2 | 0.85 |  | Bus running late? | Tap I'm waiting. Belaku won't ask why you've stopped. | W-04, waiting |
| P3 | 1.9 |  | Leave the app. It stays. | Your trip stays in view. Add ten minutes, or press SOS, without opening the app. | W-15 with W-29 |
| P4 | 0.85 |  | It works both ways. | Look out for your friends too. Their trip shows on your Home. | W-02, a friend sharing her trip |
| P5 | 1.4 |  | Your trips stay yours. | The last 30 days, behind Face ID. Delete any of them. | W-25 |
| End | 0.5 |  | Not out yet. I'm on it. | I'm building Belaku in Bengaluru. Join the list and I'll invite you when there's a version to try. Footnote: Built for women. Open to everyone. | None |

## The page's description

What a browser tab, a search result and a shared link say. The picture is made by `apps/story/make-card.mjs`.

- Title: Belaku: the whole way home
- Description: See what women report along the way, and let your people know you're home. A commute safety app for Bengaluru, built for women and open to everyone.
- On the picture: Belaku™. The whole way home. A commute safety app for Bengaluru. Built for women. Open to everyone.

## The consent text

Shown above the ticks on the form's last step. A change to it needs a new `CONSENT_VERSION` in `apps/story/lib/signup.ts`.

> I use your name and email to invite you to try Belaku, and to tell you when it's out if you asked. Age and gender tell me who Belaku is reaching. Your other answers help me decide what to build and where to start. I keep all of it in a database run by Supabase, on servers in Mumbai. When your invitation is ready, I give your email to Apple or Google, who send it and may keep it outside India. I delete your details 30 days after I invite you, or by the end of 2028 if I haven't. You can leave the list at any time.

## The credits

In small type on the last page.

> The videos are AI-generated. All visuals are for illustration only. Phone model: MajdyModels, CC BY 4.0, simplified. Map: © OpenStreetMap contributors.

## While the list is being reached

The page asks the waitlist's database for an answer as soon as it opens. The form shows only once it has answered. The survey link beside it does not wait.

| When | Words |
|---|---|
| No answer yet | Opening the list... |
| No answer after two tries | **The list isn't open right now.** Try again in a few minutes. Button: Try again |

## The form's checks

Each shows under its own question when Next is pressed, all of a step's at once, or on leaving a box that was filled in wrongly. It goes as soon as the answer is right.

| When | Words |
|---|---|
| Nothing picked under "I want to" | Pick at least one. |
| Nothing picked under "I'm" | Pick at least one. |
| No phone picked | Pick your phone. |
| No company | Add your company. |
| No name | Add your name. |
| A name with no letters, or with an address in it | Add your name, in letters. |
| No email | Add your email. |
| An email that is not complete. Any provider will do, a work address too | Add a full email address, like name@example.com. |
| No age | Choose your age. |
| No gender | Choose your gender. |
| "I agree" not ticked | Tick this to join. |
| "I am 18 or older" not ticked | You need to be 18 or older to join. |

## The app screens

A screen is shown as it is only when its design is approved. The others are outlines.

| Screen | What it is | Status |
|---|---|---|
| W-02 | Home | approved |
| W-03 | Where to and the place card: a full-screen search, then a card that leads with reports and starts the trip | approved |
| W-04 | Active trip | approved |
| W-05 | "Are you okay?" prompt | draft |
| W-08 | SOS | draft |
| W-09 | Guardian alert screen | approved |
| W-12 | Fake call | draft |
| W-17 | Report | approved |
| W-18 | My reports | draft |
| W-25 | Past trips: her ended trips and SOS from the last 30 days as cards, with her route when she kept it, one trip, deleting one | approved |
| W-29 | iPhone Home Screen widget | approved |
| W-31 | Paste a Maps link: the sheet that reads a Google Maps or Apple Maps route link | approved |
