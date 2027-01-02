---
title: Bugs and Known Issues
type: status
baseline: v0.7.0
updated: 2026-12-07
---

# Bugs and Known Issues (v0.7.0)

How this list was made: reading the code and SQL, the tests, and earlier notes. The Evidence column uses the source labels in [[START_HERE]] section 4: Source: code, Assumption, Unknown. **No bug in this list was found by running the app on the owner's real server**: that has not happened for 0.5-0.7 features beyond sign-up/sign-in/role switching.

Severity: **S1** must fix before any outside tester · **S2** fix before a wider pilot · **S3** fix when convenient.

## A. Safety, privacy and abuse risks

| ID | Sev | Issue | Evidence | Suggested fix |
|---|---|---|---|---|
| B-01 | S1 | **Mostly fixed in 0.9.1:** the Admin screen reads reports and suspends (script 11). Still missing: report or block outside a conversation. **Partly fixed in 0.8:** report and block exist inside the conversation (script 04). Still missing: an admin screen (reports are read in the Supabase dashboard) and report or block outside a conversation. Original: **No report, no block, no admin tool.** A person who receives bad behaviour has nothing to press. | Source: code. no such tables/screens | Report + block tables/functions, admin view; blueprint launch gate |
| B-02 | S1 | **Fixed in 0.9.2** (script 12, Me › your key › Delete my account). Was: **No delete-my-account** (in app). Data persists unless the owner deletes the account in the dashboard. | Source: code | Self-service delete (server function or edge function), plus export |
| B-03 | S1 | **Partly fixed in 0.9.2:** Erase everything now takes the card out of Explore first, and Sign out / Delete my account exist. Still open: a forgotten password leaves the server account (needs a recovery code). Was: **"I forgot my password" and "Erase everything" wipe only the phone.** The server account and a possibly visible card remain, and the person cannot sign back in (the same password also signs in to the server). A "ghost" can stay visible in Explore. | Source: code. `gate.js` Lock, `me.js` erase; no server call. The "Erase everything" text says only "removed from this device", not that the server copy stays | Hide (`visible=false`) on erase; recovery code or account reset; delete-account (B-02) |
| B-04 | S2 (was S1 until 18 Nov; see [[Decision_Log]] D-27) | *(Owner 18 Nov: acceptable but not preferred in the pilot; solve later.)* **A person can act as their own wali** by creating a second account (role wali) and entering the code. The wali requirement can be bypassed, accidentally or deliberately. | Source: code. `accept_wali_invite` checks only role and different account | Decide policy (Q4); mitigate with identity verification or contact-based invitation; at least warn |
| B-05 | S2 | **Fixed in 0.9.3** (script 13). Was: **Names are not unique.** Impersonation by look-alike names is possible; two people can show the same name to one viewer. | Source: code. no unique index on `handle` | Unique index on lower(handle) or a suffix |
| B-06 | S2 | **Fixed for the pilot in 0.9.4** (script 14): invitation codes, promises kept with a version. Age is still self-declared. Was: **18+ and "free to marry" are only ticks.** Sign-up is open to anyone who has the app. | Source: code | Closed pilot with invite codes; identity route later |
| B-07 | S2 | **Reduced in 0.9.4:** each code admits a set number of people, so extra accounts need extra codes. Still no identity check. Was: **No one-person-one-account**; the 5-per-day limit can be avoided with more accounts. | Source: code | Needs an identity token (Blocked: CNIC direction) or an invite-only pilot |
| B-08 | S2 | **Server and admin can read** the card, sealed answers and no-wali reasons in plain text. The app tells people so. | Source: code | Retention rules, access policy, later E2EE/field encryption |
| B-09 | S2 | **Partly fixed in 0.8:** messages can be purged 30 days after a conversation ends (`purge_ended_conversations()`, run or scheduled by the admin). Answers of closed paths are still kept. Original: **No retention/deletion rules** for answers after a path closes. | Source: code | Decide (Q16) and implement purge |
| B-10 | S3 | No rate limit beyond Supabase defaults on sign-up/sign-in (the app does show a "too many attempts" message on 429). | Assumption | Review Supabase auth rate limits and CAPTCHA |
| B-11 | – | **Fixed in 0.8:** `start_conversation` and every conversation call check both wali conditions in the database. Original: **When the chat is built, wali approval and the other's wali status must be enforced by the database**, not just by app screens. Today no "open the chat" action exists to guard. | Source: code. design note | Build into chat functions |
| B-12 | S2 | **Fixed in 0.9.4** (script 14, `pledged_at`). Was: **Pledges for the no-wali route are checked in the app only**; the database stores category and reason, not the pledges. | Source: code | Store a pledge acknowledgement with timestamp |
| B-13 | S3 | **Fixed in 0.9.1** (Admin › No wali). Reason text for no-wali is free text up to 500 chars; the admin has no screen to read it except via the dashboard. | Source: code | Admin view |

## B. Correctness and robustness

| ID | Sev | Issue | Evidence | Suggested fix |
|---|---|---|---|---|
| B-20 | S2 | **Fixed in 0.9.5** (script 15: `explore_people()` gives each viewer their own order, new every day). Was: **`discover()` shows only the first 60 people** by sign-up time, same order for everyone; newer people never appear when more than 60 qualify. | Source: code. SQL `limit 60` | Randomised/paged slice, daily rotation (blueprint wants limited daily suggestions) |
| B-21 | S2 | **No live updates.** Both people must open the app (or press "Check now") to see changes; a mutual interest may go unnoticed for hours. | Source: code | Push notification or Realtime |
| B-22 | S2 | **Fixed in 0.9.3:** script 03 stops with a clear message if 02 is missing; the server records its steps and Admin names missing ones. Was: **Run-order dependency:** `03_paths.sql` fails if `02_wali_requests.sql` was not run (uses `wali_requests`). The app's message for a missing step 5 is friendly, but a missing 02 is not detected. | Source: code | Schema version table; clearer message |
| B-23 | S3 | **Sample-mode and server rules differ** (3 sample people a day vs 5 new interests in 24 hours). | Source: code | Align or explain |
| B-24 | S3 | The seeker's "ask again" after a wali declines withdraws and recreates the request; if the wali already saw the old one it disappears. Behaviour is intended but untested on the real server. | Source: code. code | Confirm with owner |
| B-25 | S3 | `withdraw_no_wali()` deletes **all** the person's waivers on every path at once. | Source: code | Intended; document in the UI |
| B-26 | – | A path closed by either side is gone for ever; there is no "reopen". | Source: code | **Intended; owner confirmed 18 Nov** |

## C. Documentation and code hygiene

| ID | Sev | Issue | Evidence |
|---|---|---|---|
| B-30 | S3 | **Fixed in 0.9.5.** Was: **README "What it is not, yet" is out of date**: says "no accounts, no server, no real profiles, no encryption". The same README's "Things to know" says storage is unencrypted. | Source: code. README sections |
| B-31 | S3 | **Fixed** (the header was rewritten in 0.8.6). Was: Header comment of `www/js/store.js` says "unencrypted… nothing is sent anywhere": outdated since 0.4/0.5. | Source: code |
| B-32 | S3 | `www/js/vendor/` is git-ignored but needed at run time (copied in by the build); fine for CI, a trap for manual hosting. | Source: code. `.gitignore` |
| B-33 | S3 | The debug signing key is committed (`android-overlay/debug.keystore`). Intended for test builds, **must not** be used for Play Store. | Source: code. README says so |
| B-34 | S3 | Demo portraits are stock images with a provenance note; must be replaced before any public release. | Source: code. `docs/DEMO_PHOTO_SOURCES.md` |
| B-35 | S3 | Playwright and PostgreSQL needed for browser/SQL tests are not declared in `package.json`; another machine cannot run them without setup. | Source: code |
| B-36 | S3 | Project notes in the Claude Project (`claude/*.md`) and `docs/` overlap and can drift; the vault should become the single source. | Assumption |
| B-37 | – | **Fixed in 0.8.4 (D-64):** a phone whose server sign-in had ended stayed signed out; unlocking did not sign in again, and a wali saw "Create your key first" with no way out. Found by the owner on 9 Dec. | Source: owner report and code. `gate.js` Lock, `server.js` token() | `reconnect()` on unlock and on the wali screen; shared renewal |
| B-38 | – | **Fixed in 0.8.6 (D-68):** APKs built by GitHub Actions (builds 3 and 4) were signed with a new random key, so Android refused to install them over the app ("App not installed"); the owner had to uninstall, which deleted all progress. Found by the owner on 10 Dec. | Source: owner report; certificates read from the APKs (`d0b031ad…` for 0.8.0 to 0.8.2, `5426d9b0…` for build 4) | Key named in `build.gradle`; the build checks the certificate |
| B-39 | S3 | A phone that has build 3 or 4 installed must uninstall **once more** before installing 0.8.6, because those two builds carry the random key. After that, updates install over the app. | Source: code | One-time step for the owner |
| B-40 | S3 | The locked copy is last-writer-wins: if one account is open on two phones at once, the phone that saves last decides what a new phone restores. | Source: code. `backup.js` | Accepted for the pilot |
| B-41 | – | **Fixed in 0.9.6:** "Step out of Explore" in Explore failed silently: `confirmSheet` was not imported in `screens/explore.js`. | Source: code | Import added |
| B-42 | – | **Fixed in 0.10.4 (D-94):** the PIN was never offered after making an account or signing in, only after a password unlock, and a change of screen in the first second could close that offer and mark it as done. The Quick unlock setting was hidden inside "Signed in as …", so the owner could not find it. | Owner report, 15 Dec |
| B-43 | – | **Fixed in 0.10.5:** on the phone the PIN setting did nothing (only the click sound) and the PIN was never offered. `quick.js` returned the Capacitor plugin from an async function; the plugin is a Proxy that answers `then`, so `await` asked Android for a "then" method and never went on. The browser tests used a plain stand-in, so they missed it; `tests/quick.test.mjs` now uses a Proxy like Capacitor's. | Owner report, 15 Dec |
| B-44 | – | **Fixed in 0.10.6:** the first "Set your PIN" screen froze and missed taps. (1) The keypad had the class `.pin`, which is also the topic pin in a conversation: its pill shape and hidden overflow clipped the corner keys, and every tap ran the ripple and a forced layout over the whole pad. Now `.pinpad`. (2) The screen waited for the slow key calculation from the password before showing; now it shows at once and the key is made meanwhile. (3) While the PIN is saved the pad dims and says "Saving your PIN…" instead of silently ignoring taps. (4) The app under the screen is hidden, so its animations stop. | Owner report, 15 Dec |
| B-45 | S3 | **Known limit (0.13.0, D-102):** the server cannot see a person's lessons (they are locked on the phone), so it trusts the number of lights the app sends (it only goes up). Someone who calls the server directly could claim seven lights and skip the lessons. Every rule between two people (secret interest, wali, the seven written answers, the conversation) still holds. Also: a person on an app older than 0.13.0 never tells the server their lights, so they disappear from Explore until they update. | Source: code |

## D. Verification gaps (not bugs, but risks)

| ID | Issue |
|---|---|
| V-01 | **Partly closed 7 Dec (owner report):** scripts 02 and 03 are on the real Supabase (six-point check all true), and two people used Explore there. The rest of 0.6 and 0.7 for real people (wali by code, interest, seven lights, take it further) is still not confirmed on the real server. Original note: scripts 02 and 03 (setup steps 4 and 5) and everything in 0.6 and 0.7 for real people had **never been run on the real Supabase**. The stand-in (`supabase-shim.mjs`) imitates Supabase's Data API for `eq.` filters only; real Supabase may differ in error shapes or headers. |
| V-02 | **Closed 7 Dec (owner report):** the app runs on the owner's device. Which build (0.7.0 APK or another) was not stated. |
| V-03 | The GitHub pipeline worked for v0.3.0 (owner). It has **not been used since 0.4**, so the GitHub repository is likely **behind** the live folder, and CI (which only runs unit tests) has not checked 0.4-0.7. Owner decision: not until v1.0. |
| V-04 | **Sounds** were measured by a test. Nobody has listened to them. Source: earlier session record. |
| V-05 | **Content** (lessons, shared questions, no-wali pledges) not reviewed by scholars, counsellors or safeguarding advisers; **fiqh review** of the no-wali route and pledges pending. **0.12.0 (D-98):** the revised lessons now quote Qur'an verses and hadith in Arabic with translation and reference, and tell seerah stories; the owner will have scholars check every passage, translation, reference and story wording before real users. |
| V-06 | **Device lock** (password vault) not reviewed by a security specialist. |
| V-07 | Not tested with screen readers; English only. |
| V-10 | **Anyone can create an account** (16 Dec security review; **closed by 0.12.1 once the owner switches Supabase's own sign-up off**: new accounts then need the Turnstile check, D-99): the invite-only pilot gates Explore, not sign-up. 0.11.1 limits what such accounts can store; a Turnstile check on sign-up is the planned fix. Photos and Shared Path answers are stored readable (protected by database rules only). The APK is signed with the public debug key. |
| V-11 | `tests/browser-quick.mjs` fails at its first step on main: it expects the journey after an account is made, but the PIN is required since 0.10.5. **Fixed in 0.21.0** (31 Dec): the test waits for the PIN screen. |
| V-12 | An account made **offline** before 0.12.1 (shown in Me as "Your account is created when you are next online") can no longer be created on the server, because a new account needs the Turnstile check, which only the create-account screen has. Such a phone keeps working offline; to get onto the server, remove the account from the phone (Me) and create a new one. Very unlikely in the pilot. |
| V-13 | `tests/browser-update.mjs` fails on main since 0.16.0: it expects the app to be version 0.15.0. The app itself is fine. |
| V-14 | The CNIC rules (`www/js/cnic.js`, D-125) were shown to work on made-up cards and on one real card (the owner's, 1 Jan). Other cards may hold another kind of code: they get "partly", never a refusal. A careful fake with matching numbers passes: see `docs/CARD_CHECK.md` section 4. |
| V-15 | The signs of an original card (0.25.0, D-127) have limits guessed from made-up cards. A genuine card may be asked for again, and a copy may pass, until real ones are measured. |
| V-16 | 0.25.0, owner, 2 Jan: the torch stayed on after the back picture, and the phone could not turn it off; and an original card was not accepted. 0.25.1 turns the torch off and waits before it lets go of the camera (tested with a pretend camera only, not on a phone), and refuses no card for looking like a copy until the limits are measured. The sign that failed was the tilt (owner's numbers, 2 Jan: 4 squares changed, the limit is 10). 0.25.2 measures pale print too; the limit still waits for numbers from a copy. The owner says the torch now turns off (2 Jan). 0.25.3 watches only the flag, in four guided steps (D-128). With 0.25.3 the flag of the original turned enough (0.045, limit 0.04), but too few sides were seen; 0.25.4 (D-129) makes that easier. Numbers from a copy are still missing. |
| V-08 | Test coverage of scripts 01 and 02 exists only as earlier local runs; not stored in the folder. |

## E. Already fixed (history, for context)

- 0.6: "Invite a wali shows no code and proceeds" → real code, copy and WhatsApp share.
- 0.7 (found by tests): `closed_by_me` was empty on open paths; withdrawing interest used to free the daily slot (now flagged `withdrawn`); another person's name/card text could have been interpreted as markup (now text-only + database limits); "Ask again" after a decline reverted instantly (old request row remained).
