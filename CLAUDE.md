# CLAUDE.md — Sukoon

Claude Code reads this file at the start of every session. Keep it short.
The full project knowledge is in the Obsidian vault `brain/` (the "Project Brain").

## 1. What this project is

- Sukoon (working title): a learning-first marriage preparation and intentional matchmaking app
  for Muslim adults in Pakistan. Seven "lights" of lessons, then a slow, mutual way to meet real people,
  with a wali (family guardian) in the process.
- Stack: **plain HTML, CSS and JavaScript** in `www/` (ES modules, **no build step**, no framework).
- Android: the same `www/` wrapped by **Capacitor 8** (`capacitor.config.json`, app id `app.sukoon.prototype`).
- Server: **Supabase** (Postgres, sign-in, row-level security). All rules between two people are SQL functions
  in `supabase/01_foundation.sql` to `25_light_steps.sql` (steps 1 to 27, run by hand, in order) and, from step 28, in
  `supabase/migrations/` (Supabase runs each new file when its pull request is merged into `main`: D-105, `docs/MIGRATIONS.md`), plus the Edge Functions `supabase/functions/push`, `supabase/functions/signup` (new accounts, after a Turnstile check: D-99) and `supabase/functions/release` (publishes app updates: D-109).
- Version: `"version"` in `package.json` and `www/js/content/brand.js` (the same), and **`release-notes/<version>.md`**
  (the patch notes every phone shows; merging it into `main` publishes the update: D-109, `docs/APP_UPDATES.md`).
  Raise `"nativeVersion"` in `package.json` when the Android parts change (plugins, permissions, `android-overlay/`).

## 2. Commands

- Run in a browser: `npm run serve`, then open http://localhost:8080
- Unit tests (no browser, no database): `npm test` (Node 22+, `node --test`)
- Database tests: `npm run test:sql` (needs a local PostgreSQL 16 on port 55432, socket in `/tmp`; see `supabase/tests/harness.sh`)
- Browser tests: `npm run test:browser`, `npm run test:two-phones` (need Playwright)
- Updates to phones: from 0.15.0, automatic on merge (workflow "Publish an app update": a live update of `www/`, plus an APK when `nativeVersion` went up; D-109).
- APK for testing: GitHub Actions › Build Android APK › Run workflow (D-55; Firebase settings come from the `GOOGLE_SERVICES_JSON` secret). `tools/apk/repack.py` can still swap web files only.

## 3. Critical rules (do not break)

1. **Owner rules are fixed** (see `brain/01 Product/Client_Requirements.md` and `brain/04 History/Decision_Log.md`).
   Ask the owner before you change one: wali mandatory unless a no-wali declaration is made; a wali cannot read
   the conversation; minimal personal data; no scores; no swipe feed; interest never named on a lock-screen notification (in the app, the one who is interested glows: D-65);
   a closed pair never meets again in Explore.
2. **All rules between two people live in the database** (SQL functions). The app only asks and shows.
   Do not move a rule into the app.
3. **Never ask for, store or commit** the Supabase secret key or the database password. The publishable key in
   `www/js/config.js` is public by design.
4. A change to a SQL script must stay **safe to run twice**, and must come with tests in `supabase/tests/`.
   A new database change is a **new file** in `supabase/migrations/` (later date in its name). Never edit, rename or
   delete a migration once merged, and never add anything to `supabase/config.toml` without asking: it holds only `project_id` (D-106); a `[functions.*]`
   section would make Supabase redeploy Edge Functions.
5. Make **small, incremental** changes. One change → tests → commit.
6. One task = one branch from `main` and one pull request. The owner tests and merges.
7. Text from people (names, cards, answers) is shown as **text only**, never as HTML.
8. The debug keystore in `android-overlay/` is public. Never use it for a Play Store build.
9. The owner is learning software development: explain each step in plain words, one step at a time,
   and ask for the exact words of any error.

## 4. Code map (short)

| Area | Files |
|---|---|
| Start, routing, tabs | `www/js/app.js`, `www/js/dom.js` |
| Local data, device lock, accounts on the phone, locked copy on the server | `www/js/store.js`, `www/js/vault.js`, `www/js/backup.js` |
| Server calls | `www/js/server.js` (Supabase), `www/js/live.js` (Explore, paths, wali, chat), `www/js/e2e.js` (private chat: keys and locking, D-87), `www/js/quick.js` (PIN or fingerprint unlock, D-93), `www/js/notices.js` (the inbox: news, and red for the team, D-120), `www/js/standing.js` (full-screen warning and suspension, D-92), `www/js/photo.js` (three photos, D-120), `www/js/push.js` (notifications), `www/js/turnstile.js` (bot check on new accounts only, D-99), `www/js/privacy.js` (no screenshots of private screens, D-101), `www/js/update.js` (updates with patch notes, D-109), `www/js/sky.js` and `www/js/sun.js` (colours by the time of day, D-117), `www/js/light-string.js` and `www/js/rest.js` (the ring of lights; resting on a card or holding it, D-121), `www/js/cnic.js`, `card.js`, `card-worker.js`, `card-tilt-worker.js`, `card-reader.js`, `card-original.js` (reading a CNIC on the phone, a trial, D-126, `docs/CARD_CHECK.md`; the reader's models are in the APK, never in `www/`), `www/js/config.js` |
| Screens | `www/js/screens/*.js` (welcome, gate (the first question: learn or the matrimonial service, D-104), journey, light (the page of one light, D-123), lesson, review, journal, explore, together, me, settings and account (Settings, a page for each part, D-118), side (your side, D-96), help (helplines, D-115), admin, …) |
| Content | `www/js/content/*.js` (lessons, taaruf questions, sample people) |
| Database | `supabase/01..25_*.sql` (by hand), `supabase/migrations/*.sql` (by Supabase on merge), tests in `supabase/tests/` |
| CNIC training tool | `tools/card-train/` (Python, runs on the owner's computer only, D-130, `docs/CARD_TRAINING.md`); real card pictures never enter this repository |
| Tests | `tests/*.test.mjs` (unit), `tests/browser-*.mjs` (Playwright) |

## 5. Brain protocol (do this every session)

**At start:**
1. Read `brain/00 Start/START_HERE.md` and `brain/03 Status/Next_Steps.md`.
2. Read the technical note for the area you will change.

**At end** (or run the `/update-brain` command):
1. Update `brain/03 Status/Feature_Tracker.md`, `Bugs_and_Known_Issues.md` and `Next_Steps.md`.
2. Add a dated entry to `brain/04 History/Development_History.md`.
3. Add each decision to `brain/04 History/Decision_Log.md`. Never remove an old decision.
4. Update `brain/02 Technical/` notes if the structure or the database changed.
5. Never mark a feature **Verified**: only the owner does that, after running it.

## 6. Documentation style

Follow `brain/05 Knowledge and Process/Technical_Writing_Standard.md` and the terms in `Glossary.md`.
Use Obsidian `[[wikilinks]]` between notes. Status labels: Planned, In Progress, Partially Implemented,
Implemented, Tested, Verified, Blocked.
