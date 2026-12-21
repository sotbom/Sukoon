---
title: Release Checklist
type: process
baseline: v0.7.0
updated: 2026-11-19
---

# Release Checklist

Four parts:
- **A. Every version**: what Claude or the maintainer does.
- **B. Before any real tester**: the gate.
- **C. After each pilot week.**
- **C2. How to run the tests** and **D. Manual two-phone test**: procedures with expected results.

Tick the boxes in the session log in [[Development_History]].

## A. Every version

### A1. Code and content
- [ ] The change is described in `docs/WHATS_NEW_x.y.md` (plain language: what is new, what to try, what is not built).
- [ ] The version is updated in these five files (six edits, because `package-lock.json` has two `version` lines):
  1. `package.json` (`version`).
  2. `package-lock.json` (two `version` lines near the top).
  3. `www/js/content/brand.js` (`version`).
  4. `www/sw.js` (`CACHE = 'sukoon-vX.Y.Z'`).
  5. The first line of `README.md`.
- [ ] No other secret or key is added. Only the **publishable key** is in `www/js/config.js`.
- [ ] Anything another person writes is shown as **text**, never through `html:`.

### A2. Database
- [ ] New or changed SQL is in `supabase/NN_name.sql`. It is **safe to run twice**. It ends with a success message and `notify pgrst, 'reload schema';`.
- [ ] The script states which scripts must run before it.
- [ ] `npm run test:sql` passes on a **fresh** local database (109 or more checks). See section C2.
- [ ] The message to the owner names the file, the page (Supabase, then SQL Editor), the order of the scripts and the exact success text.
- [ ] From step 28 (D-105): a database change is a new file in `supabase/migrations/`; the message tells the owner it runs on merge, and how to check it (`select step from public.schema_steps`). See `docs/MIGRATIONS.md`.

### A3. Tests (all must pass)
- [ ] `npm test` (41 or more unit tests).
- [ ] `npm run test:browser` (smoke test and path test).
- [ ] `npm run test:two-phones` (three sessions against the real SQL). Expected result: the last line starts with `PASS`, and the exit code is 0. The test reports no JavaScript errors and no refused calls. The one allowed refusal is the expected 409.
- [ ] A new feature has at least one test. A new rule has a database check.
- [ ] Layout checked at 390×844 and 320×640 (no sideways overflow). No test exists for a desktop width.

### A4. Build and delivery
- [ ] **Until v1.0 (owner decision D-25):** build the APK by repacking the previous APK with `repack.py`, then run `repack.py verify`. GitHub Actions is not used. At v1.0: push to `main` and check that "Build Android APK" is green.
  - **`repack.py` is not part of the project folder.** It exists only in Claude's workspace. Today the owner asks Claude to build the APK. **[you decide]** Should the script be added to the project folder, so that another person can build the APK?
- [ ] The APK is signed with the **same debug key** as earlier builds (certificate SHA-256 begins `d0b031ad`), so that it updates in place. If not, tell the owner to uninstall once.
- [ ] The zip of the project, the APK and any new SQL file are delivered, and a checksum is written.
- [ ] The hosted preview is updated (no service worker, no network-font problems).
- [ ] The owner is told which of the new things have **not** run on the real server.

### A5. Documentation (the vault)
- [ ] [[Feature_Tracker]] statuses are updated. Use the labels in [[Glossary]]. A feature is **Verified** only after an owner report.
- [ ] [[Bugs_and_Known_Issues]]: fixed items move to "Already fixed". New items are added.
- [ ] [[Decision_Log]]: rows are added for any new decision.
- [ ] [[Development_History]]: a timeline row and a session log row are added.
- [ ] [[Database_Documentation]] is updated if tables or functions changed.
- [ ] [[Next_Steps]]: the questions are updated.
- [ ] New terms are added to [[Glossary]]. Text follows [[Technical_Writing_Standard]].

### A6. Owner's real-server check (after delivery)
- [ ] The owner ran the SQL script and sent the success text or the exact error.
- [ ] If an error appears: **stop. Do not run the next script.** Send the exact text to Claude.
- [ ] The owner did the two-phone test in section D. The result is recorded in [[Feature_Tracker]] (a passed feature changes from Tested to Verified, with the date of the owner report).

## B. Gate before **any real tester outside the family** (blueprint §18 "launch gate", adapted)

- [ ] Delete my account, sign out, and a recovery route for a forgotten password.
- [ ] Report and block. An admin way to read reports and no-wali reasons. A ban process.
- [ ] Consent screen, 18+ statement, plain-language privacy statement, terms (reviewed by a lawyer).
- [ ] Invite-only admission for the pilot (invite codes).
- [ ] The wali policy is decided and enforced as agreed (the own-wali loophole is addressed).
- [ ] Names are unique. The route for one person, one account is decided (verification or invitation).
- [ ] Retention and deletion rules are implemented.
- [ ] The conversation between real people is enforced by the database (wali conditions; either wali can close it).
- [ ] An independent **security review** (accounts, privacy permissions, device vault, conversation).
- [ ] Content reviewed by a scholar and a counsellor. **Fiqh review** of the no-wali route.
- [ ] A moderation plan with named, reachable people and a response time.
- [ ] A private release signing key. Play Console set up as adults-only (if distributing through Play).
- [ ] Supabase on a plan that **does not pause**. Backups understood. The secret key and the database password are stored only by the owner.
- [ ] A rehearsal with the owner's family: two women tested first, and their feedback weighted most.
- [ ] The owner's explicit "go". The owner writes "go" and the date in [[Decision_Log]].

## C. After each pilot week

- [ ] Review the reports and any no-wali declarations.
- [ ] Ask the testers: did the app help you decide (including deciding no)? What would you never type? When did you want your family involved?
- [ ] Update this vault.

## C2. How to run the tests

Who: Claude, or a developer with a Linux or Mac computer. Source: code (`package.json`, `supabase/tests/harness.sh`, header of `tests/browser-two-phones.mjs`). Claude ran these in its own workspace. The owner has not run them.

**Prerequisites**
1. Node.js, to run the test files.
2. PostgreSQL 16 with `psql`, and a running local database server. The tests build a throw-away database. They never touch the real Supabase project.
3. For the browser tests: the `playwright` package and a Chrome or Chromium browser.

**Environment variables**

| Variable | Meaning | Needed |
|---|---|---|
| `PGHOST` | Folder or host of the local PostgreSQL (the script default: `/tmp`) | Yes, if your server is elsewhere |
| `PGPORT` | Port of the local PostgreSQL (default: `55432`) | Yes, if your server is elsewhere |
| `PGUSER` | PostgreSQL user (default: `postgres`) | Yes, if your user differs |
| `PLAYWRIGHT_MODULE` | Path to the `playwright` package, if it is not installed in the project | Optional |
| `BROWSER_EXECUTABLE` | Path to Chrome or Chromium | Optional |

**Commands and expected results**

| Command | Needs | Expected result |
|---|---|---|
| `npm test` | Node.js only | Exit code 0. The summary shows 41 tests passed and 0 failed. |
| `npm run test:sql` | PostgreSQL 16, `PG*` variables | The script rebuilds the database `sukoon_test` first and prints `database sukoon_test ready`. Then each check prints `PASS`. Exit code 0. A line that starts with `FAIL` or `ERROR` means the test failed. |
| `npm run test:browser` | Playwright, Chrome | The smoke test and the path test each print a last line that starts with `PASS`. Exit code 0. |
| `npm run test:two-phones` | PostgreSQL 16, Playwright, Chrome | The script rebuilds the database `sukoon_e2e`. The last line starts with `PASS`. Exit code 0. |

If a command fails: copy the exact last 20 lines. Do not change the test to make it pass.

## D. Manual two-phone test (for the owner and friends)

Purpose: to move v0.6 and v0.7 features from **Tested** to **Verified** (see [[Glossary]]). This procedure was written on 19 Nov from the automated walk in `tests/browser-two-phones.mjs`. The owner has not run it. The expected results are the screen texts that the automated test checks. If your screen shows other words, send Claude the exact words.

**Before you start**
1. Run script `02_wali_requests.sql`, then script `03_paths.sql`, in Supabase (SQL Editor). Expected: the result shows "Sukoon step 4 is in place: wali requests are ready." and then "Sukoon step 5 is in place: Explore, interest, the seven lights and “take it further” are ready." If a result says `relation public.wali_requests does not exist`, run script 02 first.
2. Install the 0.7.0 APK on **three phones**: phone A (a woman), phone B (a man), and phone W (A's wali). Expected: the app opens with the welcome screen, and Me shows "Sukoon prototype 0.7.0. Working title."
3. Write down every screen where you are unsure. Send Claude the exact words of any error.

**Part 1: phones A and B (two accounts)**

| # | Phone | Action | Expected result |
|---|---|---|---|
| 1 | A | Open the app. Tap "I am looking for a match". Choose "woman" when asked. Go on until the screen asks for a password. Enter a password twice. Tick the box. Tap "Lock my app". | The app opens the journey screen. Me shows a sign-in ID in the form `SK-XXXX-XXXX`. Write the ID down. |
| 2 | B | Do the same, and choose "man". | The same. B has a different name from A. |
| 3 | A and B | Open Me, then Prototype controls. Switch on "unlock all". Fill in your discovery card: tick at least "about" and one answer to share. | The card lines show as shared. The automated test fills the card by code, so Claude has not walked these exact screens. If the path differs, tell Claude. |
| 4 | A | Open Explore. | The screen says "Meet real people". No sample people appear. |
| 5 | A | Tap "Appear in Explore". Tick the three statements. | The button "Appear in Explore" stays off until all three are ticked. After the third tick it turns on. |
| 6 | A | Tap "Appear in Explore". | The screen says "There is no one new to meet right now". |
| 7 | B | Open Explore. Do the same as steps 5 and 6. | B sees one card: A, with the words A chose to share. |
| 8 | A | Open Explore. Tap "Look again" if it is shown. | A sees one card: B. |
| 9 | A | Tap B's card. Tap "Express interest". | A sees "Interest you have sent" in Explore. |
| 10 | B | Open Explore. | B is told nothing. A is still just a card. |
| 11 | B | Tap A's card. Tap "Express interest". | B sees "It is mutual". |
| 12 | B | Tap "Open your shared path". | The screen says "Seven lights, together". |
| 13 | A | Open Explore. Wait or tap "Look again". | A sees "It is mutual". Tap "Open your shared path". The screen says "Seven lights, together" and "You and" followed by B's name. |

**Part 2: the seven lights**

| # | Phone | Action | Expected result |
|---|---|---|---|
| 14 | A | On the first light, tap "Write my answer". Write a short answer. Tap "Seal my answer". | A sees "Waiting for" B's name "to seal theirs". |
| 15 | B | Open the path. | B sees that A "has written and sealed theirs". B **cannot** read A's answer. |
| 16 | B | Write and seal an answer for the first light. | B sees both answers side by side. |
| 17 | A | Open the path. | A sees B's answer too. |
| 18 | A, then B | Write and seal the other six lights, in order. | When A has finished, A sees "All seven are written". When B has finished, B sees "Yes, I would like to". Then A sees it too. |

**Part 3: take it further, and the wali**

| # | Phone | Action | Expected result |
|---|---|---|---|
| 19 | A | Tap "Yes, I would like to". | A is told that B will "not be told your answer unless theirs is also yes". |
| 20 | B | Open the path. | B is **not** told what A answered. |
| 21 | B | Tap "Yes, I would like to". | B sees "Bring your wali in". A sees the same when A opens the path. |
| 22 | B | Tap "I cannot involve a wali". Write a reason. Tick all the pledges. Tap "I take this responsibility". | B sees that B is going on without a wali, or "Waiting for" A's wali. |
| 23 | A | Open the path. Write the wali's name. Tap "Create the invitation". | A sees an invitation code (10 letters and digits). Write it down. |
| 24 | W | Open the app. Tap "I am a wali". Set a password. Tap "Lock my app". Type the invitation code. Tap "Open the invitation". | W is accepted. |
| 25 | A | Tap "Check now". | A sees that the wali "has joined". |
| 26 | W | Tap "Check for new requests". | W sees A's name "asks your approval to talk with" B's name. W sees **names only**. W cannot read the lights. |
| 27 | W | Tap "I approve this conversation". | The request disappears from the list, or shows as approved. |
| 28 | A | Tap "Check now". | A sees that the wali approved the request. |
| 29 | A | Open the path. | A is told that B "is proceeding without a wali". A is **not** told why. Tap "I understand. Continue". |
| 30 | A and B | Open the path. | Both see "You are both ready" and "opens in the next version". No conversation opens. |

**Part 4: closing a path**

| # | Phone | Action | Expected result |
|---|---|---|---|
| 31 | A | Tap "Step back respectfully", then tap it again to confirm. | The path closes. |
| 32 | B | Open the path. | B sees that the path "has come to rest" and that A "has stepped back". No reason is given. |
| 33 | B | Tap "Return to Explore". | B does not see A. A does not see B. They never appear to each other again. |

**Result.** Record the date and the outcome in [[Feature_Tracker]] and [[Development_History]]. If every step gave the expected result, the v0.7 features for real people change from **Tested** to **Verified** (owner report, with the date). If a step failed, write the step number and the exact words on the screen, and send them to Claude.
