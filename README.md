# belaku-web

The page for Belaku, a commute safety app for Bengaluru. It is built for women and open to everyone. You scroll through a short film, a map of one trip home and the app's own screens, then join the list for the beta.

## Run it

```
npm ci
cp apps/story/.env.example apps/story/.env.local    # then fill in the two values
npm run dev            # while you work
npm run story:build    # the real page, as static files in apps/story/out
npm run gate           # types, lint and tests
```

The browser tests need Chrome.

## Where things are

| Path | What it holds |
|---|---|
| `docs/page.md` | Every word on the page. Change it there first |
| `apps/story` | The page: Next.js, React Three Fiber and plain CSS |
| `apps/story/signups.sql` | The waitlist's database. Paste it into a Supabase project's SQL editor |
| `api/keep-awake.js` | Asks the waitlist's database for an answer a few times a day, so Supabase does not pause it. `vercel.json` sets when |
| `vercel.json` | How Vercel builds it, and the security headers |

The waitlist's address and key come from the environment: `apps/story/.env.local` on your machine, the project's settings on Vercel. Use the publishable key, since the build puts it in the page. It can add or remove a sign-up and cannot read any.

Comments that name `docs/adr`, `docs/wireframes` or a ticket such as `#925` point at the app's own repository, which is private.

## Credits

- The videos are AI-generated. All visuals are for illustration only.
- Phone model by [MajdyModels](https://sketchfab.com/3d-models/iphone-16-pro-max-41a071ae12794b668502f58d1e0fd1a3), CC BY 4.0, simplified.
- Map data © OpenStreetMap contributors, ODbL.
- DM Sans and Instrument Serif, SIL Open Font License.

The code has no open source licence yet, so all rights are reserved.
