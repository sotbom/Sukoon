# Sukoon 0.7 — Explore and the seven lights, between two real people

Until 0.6 everyone in Explore was fictional. From 0.7, two people with accounts can meet each other,
show interest, and walk the seven lights together. The server holds the rules; the app only shows
what it says.

## What two real people can now do

1. **Appear in Explore.** Nothing is visible by default. Explore (or Me → "Visible in Explore") asks for three
   ticks: you are 18 or over and free to marry; the people you will meet are real; your card is kept on the
   server and you can step out at any time. Appearing is a recorded, deliberate choice.
2. **See each other.** People of the other gender who are visible appear with their card, a plain-language
   comparison of your answers and theirs, and no photos (not part of this pilot yet).
3. **Show interest, in secret.** Interest is private until it is mutual. Withdrawing is possible, but it does not
   give back the introduction: you have **five introductions per 24 hours**, withdrawn or not.
4. **Mutual interest opens a shared path.** Both are told at the same moment.
5. **The seven lights.** Each light is written once, in order. Your answer is **sealed**; theirs is shown only when
   both of you have sealed that light, and then both open together.
6. **Take it further?** Asked privately after all seven are lit. A "yes" reveals nothing until the other also says
   yes. A "no", or stepping back at any time, closes the path for both, with no reason given or asked.
7. **Wali.** Each of you needs a wali who approves on their own phone (0.6), or declares a reason for going on
   without one (0.4). The other person is told **that** you have no wali, never why.
8. **"You are both ready."** This is where 0.7 ends, honestly: the real conversation and the final question
   between real people are the next version.

A closed path never reappears in Explore, for either person.

## Things to know

- **No live push.** Explore refreshes every 30 seconds while it is open, Mutual interest every 20 seconds, and
  there is a **Check now** / **Look again** button. Open the app on both phones at once when testing.
- **What the server can read (pilot).** Your card and the answers you seal on a shared path are stored readable
  on the server, because the other person must be able to receive them. The text on the "Me" screen says so.
  Your own on-device data is still encrypted with your password.
- **Sample people** are hidden when you have an account. Me → Prototype controls → "Show fictional sample people"
  brings them back for practice; they never mix with real people.
- Another person's words are shown only as text. Markup in a name or a card cannot become part of the page, and
  the database refuses it in a handle.

## Database: step 5

Run **`supabase/03_paths.sql`** in the SQL Editor (after `01` and `02`). It adds the paths, interests, sealed
answers, the take-it-further choices and the no-wali declarations, and the functions that apply every rule above.
A success message says "Sukoon step 5 is in place…". Running it a second time is safe.

## Tested

- 41 unit tests (`npm test`), including the cleaning of another person's card and the stages of a real path.
- 109 database checks against a local PostgreSQL, on a freshly built database each time (`npm run test:sql`): visibility, secrecy of interest, the daily
  limit, ordering and sealing of answers, reveal only when both have sealed, privacy of "take it further",
  the no-wali declaration being readable only by its author and the admin, wali answers, closing, and names.
- A walk-through with three real browser sessions (woman, man, her wali) against the real SQL
  (`npm run test:two-phones`): from "nobody visible" to "both ready" and "has come to rest".
- **Not yet run on your real Supabase project.** Steps 1 to 3 (accounts, profile, wali roles) were confirmed by you;
  steps 4 to 7 (wali invitations and everything in this version) are tested only locally.

## Not built yet

The real conversation and final question between real people (and the transcript for a wali), report and block,
delete my account, an admin screen (including reading no-wali reasons), the full consent screen, real people's
photos, ID verification, live updates.
