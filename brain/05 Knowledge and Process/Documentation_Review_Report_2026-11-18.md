---
title: Documentation Review Report (Technical Writing Standard)
type: review
reviewed: 15 vault documents, baseline v0.7.0
date: 2026-11-18
standard: Owner's "Technical Writing Standard" (selected ASD-STE100 principles; not a formal compliance review)
status: APPLIED on 2026-11-19 (see below). The text in this report is the record of the old wording.
approved: groups A, B, C, D, F and items L-03, L-09 (Claude's reading of the owner's message of 19 Nov; recorded as D-44 in the Decision Log). Not applied: group G and the other group E items. Owner decisions: "Blocked" replaces "Deferred"; the writing standard goes into the vault.
---

# Documentation Review Report

## 1. Scope and method

- I reviewed the 15 ProjectBrain documents. I changed none of them. This report is a new file.
- Method: I read every document again. I measured sentence length and vague words with a script. I counted term variants. I checked 12 technical claims against the source code, the SQL scripts and the tests.
- This is not a formal ASD-STE100 review. I did not use the controlled dictionary.
- I did not change technical names. Names such as `profiles.card`, `end_path`, `path_waivers`, `light_answers` stay as they are.
- Labels in the tables below: **Important** = the current text can mislead or is wrong. **Optional** = the current text is correct but harder to read than necessary.

## 2. Summary of findings

| Check | Result | Count |
|---|---|---|
| 1. Long or complicated sentences | 27 sentences with more than 30 words (outside tables). The longest has 60 words. | 27 |
| 2. Unclear technical terms | Terms such as RLS, polling, Realtime, Edge Functions, E2EE, CI appear before they are explained. | about 10 |
| 3. Inconsistent names | 9 concepts have 2 to 5 names each. See section 6. | 9 |
| 4. Ambiguous requirements | 8 requirements in `Client_Requirements.md` cannot be tested as written. | 8 |
| 5. Missing conditions or expected results | 6 procedures have no expected result. | 6 |
| 6. Unverified claims | 4 claims have no evidence. 1 claim is wrong. 1 count is wrong. | 6 |
| 7. Implemented vs verified | The vault does not use your 7 status labels. The label "Done" hides the difference between Implemented, Tested and Verified. | 1 systemic |
| 8. Instructions that could be misunderstood | 3 numbering systems for the same scripts. 1 procedure is referenced but does not exist. Test commands list no prerequisites. | 5 |

**The five findings that matter most**
1. **Status labels** (section 3): the vault uses symbols and the word "Done". Your standard requires 7 labels and a clear difference between Tested and Verified.
2. **A missing procedure** (item F-02): `Next_Steps.md` tells you to follow the two-phone test "script in `docs/WHATS_NEW_0.7.md`". That file has no step-by-step script. This is my error.
3. **A wrong claim** (item F-01): `Design_System.md` says the app was tested at "1100 px desktop". I found no test for this width.
4. **A wrong count** (item F-03): `Feature_Tracker.md` says "about 40 features". The table has 70 rows.
5. **Three numbering systems** (item I-01): "script 03", "step 5" and "version 0.7" all refer to the same work.

## 3. Feature status labels (needs your approval: substantial)

### 3.1 Problem
The vault uses ✅ 🧪 🎭 🟡 ❌ ⏸. Your standard uses 7 labels. The word "Done" (✅) is used for three different facts: the code exists, the tests passed, and you confirmed it on the real server. These are different facts.

### 3.2 Suggested definitions

| Label | Definition (testable) |
|---|---|
| Planned | No code exists for the feature. |
| In Progress | A person or Claude is writing code for it now. |
| Partially Implemented | Some required behaviour exists. The entry lists the missing behaviour. |
| Implemented | The code exists and contains all behaviour described in the entry. No test result is claimed. |
| Tested | Implemented, and the named automated tests passed in Claude's workspace. The entry names the tests. |
| Verified | Tested, and the owner ran the feature on the real Supabase project or on a real phone and reported the result. The entry gives the date. |
| Blocked | Work cannot continue. The entry names the blocker and who can remove it. |

Add one more column: **Scope** = `real people`, `sample people` or `both`. This replaces the 🎭 symbol.

### 3.3 Suggested mapping of the current symbols

| Current | Suggested | Note |
|---|---|---|
| ✅ Done (server feature, owner confirmed) | **Verified** | Example: sign-up with ID and password (owner, 15 Nov). |
| ✅ Done (no owner report) | **Tested** | Example: the 21 lessons. I know only the automated browser tests. |
| 🧪 Built, local only | **Tested** | Add "not Verified" in the note. Example: all of v0.7 between two real people. |
| 🎭 Simulated | **Tested**, Scope = `sample people` | Example: the chat with sample people. |
| 🟡 Partial | **Partially Implemented** | Add the list of missing behaviour. |
| ❌ Not built | **Planned** | |
| ⏸ Deferred by owner | ❓ **Your decision** | The standard has no "Deferred". Option A: "Planned" with the note "deferred by owner". Option B: "Blocked" with the blocker "owner direction on CNIC verification". I suggest option B for CNIC verification only. |

### 3.4 Second problem: two kinds of label are mixed
`START_HERE.md` defines ✅ CONFIRMED, 🟨 ASSUMED, ❓ UNKNOWN and 🧪 LOCAL ONLY as "evidence labels". ✅ CONFIRMED joins three sources: "read in the code", "a test passed" and "the owner said so". Suggested replacement: five source labels written as words:
`Source: code` · `Source: automated test` · `Source: owner report (date)` · `Assumption` · `Unknown`.
Keep the symbols as an optional extra. Do not use a symbol as the only label.

| Importance | **Important** |
|---|---|

## 4. Factual corrections (important; I suggest you approve all of them)

| ID | File | Original text | Suggested text | Reason | Importance |
|---|---|---|---|---|---|
| F-01 | `Design_System.md` §4 | "Tested at 390×844, 320×640 (no horizontal overflow) and 1100 px desktop." | "Tested in automated browser tests at 390×844 and 320×640 (no horizontal overflow). No test exists for a desktop width." | I found tests for 390×844 and 320×640 only (`tests/browser-path.mjs`). The "1100" in the tests is a delay in milliseconds, not a width. I have no evidence for the desktop test. | **Important** |
| F-02 | `Next_Steps.md` §0, item 0.3 | "Two-phone test (script in `docs/WHATS_NEW_0.7.md`): both appear, show interest, write seven lights, take it further, wali or no-wali, "You are both ready"" | "Two-phone test: follow the procedure in `Release_Checklist.md`, section D (to be written, see item P-02)." | `docs/WHATS_NEW_0.7.md` describes the features. It has no step-by-step procedure with expected results. The reference points to nothing. | **Important** |
| F-03 | `Feature_Tracker.md`, last section | "About 40 features: ✅ about 20 · 🧪 about 14 · 🎭 about 5 · 🟡 about 6 · ❌ and ⏸ about 20" | "The tables contain 70 rows. Count by current symbol: ✅ 21, 🧪 14, 🎭 5, 🟡 7, ❌ 22, ⏸ 1." (Replace again with counts by the new labels after approval.) | The estimate was wrong. I counted the table rows with a script. | **Important** |
| F-04 | `Feature_Tracker.md`, section D | "Wali reads chat \| ✅ by design: never" | Remove the row from the feature table. Add it to `Client_Requirements.md` as a restriction: "The system shall not give a wali access to the content of a conversation." | A restriction is not a feature. The symbol ✅ suggests that something was built. | **Important** |
| F-05 | `Technology_Stack.md` | "Postgres 15/16 on Supabase 🟨" | "Postgres version on the owner's Supabase project: Unknown. Local tests use PostgreSQL 16." | "15/16" is a guess. I did not read the Supabase project settings. | **Important** |
| F-06 | `Database_Documentation.md` §7 item 10; `Learning_and_Research.md` §2 | "Free Supabase projects may **pause after about a week of inactivity** 🟨 (from the 13 Nov launch plan, based on independent reviews; verify on the current pricing page)." | "Assumption: a free Supabase project pauses after a period of inactivity. Source: independent reviews, 13 Nov 2026. The official limit is Unknown. Action: read the Supabase pricing page." | The words "about a week" come from third-party reviews. They are not an official fact. | **Important** |
| F-07 | `Bugs_and_Known_Issues.md`, B-04 | "S1→S2" | "S2 (was S1 until 18 Nov; see `Decision_Log.md` D-27)" | The arrow is not defined in the severity scale. | Optional |
| F-08 | `Feature_Tracker.md`, C and E | "Explore locked until first light lit" and "Explore opens after the first light" (in several files) | "Explore stays locked until the person completes all lessons of the Niyyah light (`lightLit(LIGHTS[0])` in `store.js`) or turns on the prototype control 'unlock all'." | The phrase "first light lit" is not defined. I checked `store.js`: it requires all lessons of the light. | **Important** |
| F-09 | `START_HERE.md` §2, App_Flow §2 | "After the first lesson the taaruf conversation … opens by itself" | Keep, but add: "The taaruf conversation opens after the first lesson. Explore opens after all lessons of the first light." | Two different unlock points are described with similar words. | Optional |
| F-10 | `Feature_Tracker.md` section A | "Seven lights, 21 lessons, 96 steps, 11 step types" | Keep. Add "(counted by script on 18 Nov)". | The counts are correct. I counted them by script. The source of the count is not stated. | Optional |

## 5. Unverified claims (not yet proven; record as Assumption or Unknown)

| ID | Claim | Where | Evidence found | Suggested treatment |
|---|---|---|---|---|
| U-01 | "Supabase pauses a free project after about a week" | see F-06 | none (third-party) | Assumption |
| U-02 | "A Supabase paid plan costs about US$25 a month" | `Next_Steps.md` Q18; `Learning_and_Research.md` | third-party, 13 Nov | Assumption. Read the pricing page. |
| U-03 | "Sound was measured, never heard" | `Design_System.md` §7 | measurements were run in an earlier session; I did not run them again | Keep, add "Source: earlier session record" |
| U-04 | "Nastaliq fonts are used if present on the phone" | `Design_System.md` §3 | I read the CSS font list; I did not test on a phone | Keep as Assumption |
| U-05 | "Supabase Auth: Confirm email off; anonymous sign-ins off" | `System_Architecture.md`, `Technology_Stack.md` | owner report 15 Nov | Keep. Add "Source: owner report, 15 Nov" |
| U-06 | "Scripts 01 and 02 were checked on a local database (19 checks for 02)" | `Database_Documentation.md` §6b | earlier session record; test files not in the folder | Keep. The note already says "Unknown". Move to the Unknown list. |

**Claims I checked and found correct:** `pg_advisory_xact_lock` per pair in `express_interest`; `revoke all … from anon, authenticated` on all tables; `wali_links.code` length 8 to 24; "reduce motion" system setting honoured (`app.js`, `app.css`); fonts licence file `OFL-1.1.txt` present; demo portraits from Random User Generator; blueprint size about 70 KB (69,675 bytes); package version `0.7.0` in README line 1.

## 6. Inconsistent names (needs your approval: substantial)

Rule: keep one term for one concept. Do not change code or database names. Use the code name in backticks at first use.

| Concept | Names now used in the vault | Suggested standard term | Code name (unchanged) |
|---|---|---|---|
| What a person chooses to show to others | "card", "discovery card", "profile", "taaruf profile" | **discovery card** at first use, then **card** | `profiles.card` |
| The shared space of two people after mutual interest | "path", "shared path", "introduction", "Mutual interest" | **shared path** at first use, then **path** | `paths` |
| One request to be introduced | "interest", "introduction", "interest sent" | **interest** (one row in `interests`). Use "introduction" only for the daily limit: "5 new interests in 24 hours". | `interests`, `express_interest` |
| The planned two-person messaging feature | "chat", "conversation", "real conversation" | **conversation** for the feature. **chat screen** for the screen. | not built |
| Lesson station and shared question | "light", "station", "lantern" | **light** for both. Write "lesson light" or "shared light question" when the meaning is not clear. | `_lights()`, `light_answers.light` |
| Person with the role that looks for a match | "seeker", "person", "user", "member" | **seeker** when the role matters (`profiles.role = 'seeker'`). **person** when it does not. Do not use "user" or "member". | `profiles.role` |
| The act of ending a path | "close", "step back", "come to rest", "end", "ends" | **close a path**. Use "step back" and "has come to rest" only when you quote the screen text. | `end_path`, `paths.status = 'closed'` |
| Going on without a wali | "no-wali declaration", "waiver", "proceeding without a wali", "declare" | **no-wali declaration** = the saved reason (`no_wali_declarations`). **no-wali waiver** = the choice for one path (`path_waivers`). These are two different records. | `declare_no_wali`, `proceed_without_wali` |
| Being shown in Explore | "visible", "appear in Explore", "Visible in Explore", "step out" | **visible** (`profiles.visible = true`). Use "Appear in Explore" and "Visible in Explore" only when you quote the screen text. | `profiles.visible` |
| People who are not real | "sample people", "fictional people", "fictional samples", "samples" | **sample people** (the 12 entries in `PEOPLE`). **real people** = people with accounts. | `PEOPLE` in `content/people.js` |

Also: "wali request" (the row in `wali_requests`) and "wali approval" (its status `approved`) are used well. Keep them.

| Importance | **Important** (a new developer or AI model could treat 2 names as 2 different features) |
|---|---|

## 7. Long sentences (suggested rewrites)

| ID | File | Original text | Suggested text | Reason | Importance |
|---|---|---|---|---|---|
| L-01 | `START_HERE.md` §1 | "Introductions are **slow and mutual**: interest is secret until both want it, the seven shared questions are answered by each person before either sees the other's, and a **wali** (family guardian) is part of the process." | "The process is slow and mutual. Interest stays secret until both people show it. Each person writes the seven shared answers before either person sees the other's answers. A wali (a family guardian) takes part in the process." | One sentence with 37 words and three ideas. Now four sentences. | Optional |
| L-02 | `START_HERE.md` §5 | "The audit was done by reading **Claude's own copy of the v0.7.0 source** (the same files Claude built and sent to the owner as `sukoon-prototype-v0.7.0.zip`), plus the blueprint, the question audit, the earlier project notes and the owner's messages." | "Claude read its own copy of the v0.7.0 source. This copy is the same as `sukoon-prototype-v0.7.0.zip`. Claude also read the blueprint, the question audit, the earlier project notes and the owner's messages." | 41 words, 1 bracket. | Optional |
| L-03 | `START_HERE.md` §5 | "It was not done against the owner's live folder `D:\SukoonApp\sukoon-prototype` (the computer link needs a paid Claude plan), but **the owner confirmed on 18 Nov that the live folder is identical to the v0.7.0 zip, nothing changed**." | "Claude could not read the live folder `D:\SukoonApp\sukoon-prototype`. The computer link needs a paid Claude plan. The owner reported on 18 Nov that the live folder is identical to the v0.7.0 zip. Source: owner report. Claude did not check this." | Splits 39 words. Adds the source and states that Claude did not verify the claim. | **Important** (it separates a fact from an owner report) |
| L-04 | `System_Architecture.md` §1 | "**On the server (Supabase).** Only what must be shared between people: the account, the chosen name, gender, the "card" the person chose to show, who is interested in whom, the seven written answers, the "take it further" choices, wali invitations/requests, and "no wali" declarations." | "The server (Supabase) stores only the data that two people must share. This data is: the account, the chosen name, the gender, the card, the interests, the seven written answers, the "take it further" choices, the wali invitations and requests, and the no-wali declarations." | 44 words. The list is now introduced by a short sentence. Uses the standard terms (section 6). | Optional |
| L-05 | `System_Architecture.md` §4 | "**Android:** GitHub Actions workflow (`.github/workflows/build-apk.yml`) runs `npm test`, copies the Capacitor runtime, creates the Android project with `npx cap add android`, applies icons/splash from `android-overlay/`, builds a **debug APK** signed with the public debug key in `android-overlay/debug.keystore`, and publishes it to Releases." | "The workflow `.github/workflows/build-apk.yml` builds the Android app. It does these steps in order: 1. Run `npm test`. 2. Copy the Capacitor runtime. 3. Create the Android project with `npx cap add android`. 4. Apply the icons and splash screens from `android-overlay/`. 5. Build a debug APK. The APK is signed with the public debug key in `android-overlay/debug.keystore`. 6. Publish the APK to Releases." | 43 words with 6 actions. A numbered list shows the sequence. The order is the order in the workflow; I did not re-read the file in this review, so please let me re-check it before I apply this change. | Optional |
| L-06 | `Project_Vision.md` | "A swipe feed with moral language; a hidden spiritual/maturity score; … a "fully private" claim when the server processes plaintext; …" (60 words, 10 items in one sentence) | A bulleted list. Start: "The app must never contain these features:". One item per bullet. | A list of 10 prohibitions is a list, not a sentence. Each item can then be tested. | Optional |
| L-07 | `Project_Vision.md` | "Many practising, educated Muslims in Pakistan … want to know a possible spouse's character, values, habits in conflict, faith practice and family expectations **before** families and traditional matchmaking take over, but have few respectful ways to do that." | "Many practising Muslims in Pakistan want to know a possible spouse before families start the traditional process. They want to know the person's character, values, faith practice and family expectations. They want to know how the person handles conflict. They have few respectful ways to do this." | 43 words, two ideas. I removed "educated", which the blueprint does not state as a requirement. Please confirm. | Optional |
| L-08 | `Bugs_and_Known_Issues.md` §E | "0.7 (found by tests): `closed_by_me` was empty on open paths; withdrawing interest used to free the daily slot (now flagged `withdrawn`); another person's name/card text could have been interpreted as markup (now text-only + database limits); "Ask again" after a decline reverted instantly (old request row remained)." | A list of 4 fixes. For each: "Fault. Cause. Fix." Example: "`closed_by_me` was empty on an open path. The SQL compared a null value. Fix: `coalesce(..., false)` in `my_paths()` and `path_state()`." | 48 words, 4 faults in one sentence. | Optional |
| L-09 | `Next_Steps.md` | "**Remaining open questions** from the earlier list: unique names (default yes), forgotten-password recovery code (default yes), retention (default: purge closed-path answers after 30 days, delete accounts at once), accepting that the server can read cards and shared answers in the pilot (default yes), scholar and counsellor reviewers and timing, CNIC direction, final name, Urdu, budget." | A numbered list. One open question per line, each with the suggested default. | 55 words. Nine open questions are hidden in one sentence. You cannot answer them one by one. | **Important** |
| L-10 | `App_Flow.md` §6 | "My discovery card (what others see), My introduction & requirements editor, See myself as a prospect, Your key (ID/password; remove password), My wali, Visible in Explore (on/off), How it feels (sound, reduce motion), Prototype controls (unlock all, automatic sample answers, show fictional samples, erase everything), About this prototype." | A table with two columns: "Row on the Me screen" and "What it does". | 48 words. 9 rows listed as one sentence. | Optional |
| L-11 | `App_Flow.md` §4 | "Mutual interest → seven lights sealed together → take it further → name a wali (approval played on the same phone) → **WhatsApp-style chat** with seven pinned topics, suggested questions, private notes, "talked through" ticks → **final question** → families screen." | A numbered list of the 6 stages, one line each. | 41 words and 5 arrows. The reader cannot see where one stage ends. | Optional |
| L-12 | `Design_System.md` §5 and §7 | Component list with `·` separators (37 words) and the sound description (39 words) | Table (component, class, use). Bullet list for the sounds. | Same reason as L-10. | Optional |
| L-13 | `Learning_and_Research.md` §6 | "…sections 1-24 (principles §3, pillars §5, matching §7, journey §8, wali §9, identity §10, privacy/architecture §11, threat model §12, data model §13, state rules §15, roadmap §18, open decisions §19, warnings §20, existing form §24)." | A table: section number and topic. | 48 words. A lookup list should be a table. | Optional |

## 8. Ambiguous requirements (needs your approval: substantial)

Your standard asks for four parts in each requirement: who, action, result, condition. The rows below show the current text and a suggested testable text. I took the technical content from the code and SQL. Where I needed a number or a condition that I could not verify, I wrote **[you decide]**.

| ID | Original (`Client_Requirements.md`) | Suggested requirement | Reason |
|---|---|---|---|
| Q-01 | R2 "Mimo/Brilliant-style steps, flashcards; soothing UI; one "light" unlocked at a time" | (a) "The app shall show the lessons of one light at a time. A light shall unlock after the previous light is lit." [you decide: lock rule is confirmed in `store.js` for Explore only; lesson order is checked by `lessonUnlocked()`]. (b) "The app shall provide a switch that turns off sound and a switch that reduces motion. When the device setting 'reduce motion' is on, the app shall use a plain fade between screens." (c) Move "soothing" to `Project_Vision.md` as an intent. | "Soothing" and "Mimo/Brilliant-style" cannot be tested. |
| Q-02 | R3 "Learn/explore matching mechanics first; security hardening later, **but before real profiles of strangers**" | "The owner shall not invite a person who is not known to the owner until all items in `Release_Checklist.md` section B are complete." | "Later" and "hardening" have no test. The checklist is the test. |
| Q-03 | R14 "Collect **no more personal data than necessary**" | "The app shall not ask for an email address, a phone number or a CNIC number. The server shall store only the fields listed in `Database_Documentation.md` section 2. Test: inspect the sign-up request and the `profiles` table." [Source: code; I did not run this check on the real project.] | "No more than necessary" has no measure. The list of fields is the measure. |
| Q-04 | R15 "Login = random ID + password; the password also encrypts everything on the device; forgotten password = that data is lost" | "The app shall create a sign-in ID in the form `SK-XXXX-XXXX`. The person shall sign in with the ID and a password. The app shall encrypt the on-device state with a key from the password (AES-256-GCM, PBKDF2-SHA-256, 310,000 iterations). If the person forgets the password, the app shall offer only to erase the on-device data. Expected result: the erased data cannot be read." | The original joins three requirements with "=" and "+". |
| Q-05 | R10 "**Wali is mandatory.** Exception only when adding a wali is impossible or too risky: the person gives a reason and a testimony" | "The system shall not mark a path as ready for conversation until, for each of the two people, one of these is true: (a) the person's wali has approved the request for this path (`wali_requests.status = 'approved'`), or (b) the person has made a no-wali declaration and a no-wali waiver for this path. Today the app applies this rule in the screens only. The database does not yet enforce it (see B-11)." | The original does not say who checks the rule, or what "impossible or too risky" means in a test. The suggested text also states a gap. "Too risky" stays a judgement of the person, recorded in the reason. |
| Q-06 | R17 "Reduce or make optional the simulated responses so features can be tested reliably" | "The app shall not simulate a response from a sample person unless the person turns on 'Automatic sample responses' (default: off) or presses a "Prototype: simulate…" button. The app shall not simulate a response from a real person." | "Reduce" and "reliably" are vague. The suggested text is checked by `tests/live.test.mjs`. |
| Q-07 | R7 "Wali onboarding and approval; app first asks "wali or looking for a match"" | "On first start, the app shall ask whether the person is looking for a match or is a wali. The app shall store the answer as `profiles.role`. After creation, the role shall not change." | "Onboarding" is not defined. |
| Q-08 | Section B "Adults only: self-attested by three ticks" | "Before a person becomes visible, the app shall show three confirmations. The person must tick all three. One confirms that the person is 18 or older and free to marry. The app shall not check this fact." | States the result and states what is not checked. |
| Q-09 | Section B "Photos hidden in browsing; shown only after **mutual** and separate photo consent: ✔ for fictional samples; ✘ for real people" | Two requirements. "Sample people: implemented." "Real people: the app shall not show a photo of a real person. Status: Planned." | One line with two different statuses. |

Roadmap titles in `Next_Steps.md` also use vague words: v0.8 "Safe enough for family testers", v0.10 "Faces and language", v0.11 "Trust". Suggested: add an **exit test** for each version, for example v0.8: "A tester can delete the account in the app, sign out, report and block another person; the owner can read a report in the admin view." I did not write these because they are product decisions. **[you decide]**

## 9. Missing conditions or expected results

| ID | File and item | Problem | Suggested fix | Importance |
|---|---|---|---|---|
| M-01 | `Next_Steps.md` 0.2 | "Run `02_wali_requests.sql` (if not yet) then `03_paths.sql`; expect "Sukoon step 5 is in place…"" does not say how you know whether 02 was run, or what the success text of 02 is. | Add: "If a result says `relation public.wali_requests does not exist`, run 02 first." State the success text of 02. [I must read the script to get the exact text.] | **Important** |
| M-02 | `Next_Steps.md` 0.4 | "Install the 0.7.0 APK on two phones" has no expected result. | "Expected result: the app opens with the welcome screen. Me → About shows version 0.7.0." [I must check that About shows the version.] | Optional |
| M-03 | `Release_Checklist.md` A2 | "Owner told exactly where to paste it and what success looks like" | "The message to the owner names the file, the page (Supabase → SQL Editor), the order of the scripts and the success text." | Optional |
| M-04 | `Release_Checklist.md` A3 | "`npm run test:two-phones` (… no JS errors, no refused calls except the expected 409)" does not say how to read the result. | "Expected result: the last line starts with `PASS` and the exit code is 0." | **Important** |
| M-05 | `Release_Checklist.md` A6 | "Owner ran the SQL script; pasted the success text or the exact error" | Add the failure path: "If an error appears, stop. Do not run the next script. Send the exact text to Claude." | **Important** |
| M-06 | Roadmap in `Next_Steps.md` | Roadmap items such as "Self-service delete my account" have no expected result. | Example: "After the person confirms, the system deletes the row in `auth.users`. The dependent rows are deleted by cascade (see `Database_Documentation.md` section 2). The person cannot sign in again." [Product decision for you: **[you decide]**.] | Optional |

## 10. Instructions that could be misunderstood

| ID | File | Problem | Suggested fix | Importance |
|---|---|---|---|---|
| I-01 | `Database_Documentation.md`, `START_HERE.md`, server notes | The same work has three numbers: script file `03_paths.sql`, setup "step 5" (also the text "Sukoon step 5 is in place…"), and app version 0.7. A new reader cannot tell which number to use. | Add this table to `Database_Documentation.md` and `START_HERE.md`: **Script file** `01_foundation.sql` = **setup step** 1-3 = first used in app **0.5**; `02_wali_requests.sql` = step 4 = **0.6**; `03_paths.sql` = step 5 = **0.7**. Rule: "Say 'script 03'. Do not say 'step 5' alone." | **Important** |
| I-02 | `Release_Checklist.md` A3, `START_HERE.md` §7 | The commands `npm run test:sql` and `npm run test:two-phones` need PostgreSQL 16, Playwright and these environment variables: `PGHOST`, `PGPORT`, `PGUSER`, `PLAYWRIGHT_MODULE`, `BROWSER_EXECUTABLE`. The README does not describe them. Another developer cannot run the tests. | Add a section "How to run the tests" with the prerequisites, the variables, an example and the expected result. | **Important** |
| I-03 | `Release_Checklist.md` A1 | "Version updated in **all five places**" names 5 places, but "`package-lock.json` (top two `version` lines)" is two edits, so there are six edits. | "Update the version in these files: 1. `package.json` (`version`). 2. `package-lock.json` (two `version` lines near the top). 3. `www/js/content/brand.js` (`version`). 4. `www/sw.js` (`CACHE`). 5. First line of `README.md`." | Optional |
| I-04 | `Release_Checklist.md` A4 | "repack the previous APK with `repack.py`" gives no command, and `repack.py` is not in the project folder. It is a script in Claude's workspace. | State: "`repack.py` is not part of the project. It exists only in Claude's workspace. Ask Claude to build the APK." Or add the script to the project. [you decide] | **Important** |
| I-05 | `Release_Checklist.md` §B and `Next_Steps.md` | "Owner's explicit "go"" and "Update this vault" have no defined form. | "The owner writes 'go' in `Decision_Log.md` with the date." | Optional |

## 11. Missing procedures to write (needs your approval)

| ID | Procedure | Where | Content |
|---|---|---|---|
| P-01 | How to run the tests | `Release_Checklist.md` new section C2, or the README | Prerequisites, variables, commands, expected last line. See I-02. |
| P-02 | Manual two-phone test (for you and your friends) | `Release_Checklist.md` new section D | Numbered steps for woman, man and wali, each with an expected result. |
| P-03 | Script-to-step-to-version table | `Database_Documentation.md` and `START_HERE.md` | See I-01. |
| P-04 | Glossary of terms with code names | new file `Glossary.md` in `05 Knowledge and Process`, linked from `START_HERE.md` | Section 6 of this report. |
| P-05 | Writing standard | new file `Technical_Writing_Standard.md` in `05 Knowledge and Process`, with your text | Makes the standard part of the vault. |

## 12. Terms used before they are explained (optional)

First use should give a short meaning. Today these appear unexplained, or are explained only in `Learning_and_Research.md`:
`RLS` / Row Level Security, `polling`, `Realtime`, `Edge Functions`, `E2EE`, `CI`, `RPC`, `PBKDF2`, `AES-256-GCM`, `PK`, `idempotent` (the text says "safe to run twice", which is clearer), `advisory lock`, `cascade`.
Suggested fix: on first use in each file, add the meaning in brackets, or link `[[Learning_and_Research]]`. Example: "Row Level Security (RLS: a database rule that limits which rows a person can read)". Importance: **Optional**.

## 13. Figurative or informal wording (optional)

| Original | Suggested | Reason |
|---|---|---|
| "the heart of the rules" (`Learning_and_Research.md` §5) | "the main rules" | Figure of speech. |
| "a trap for manual hosting" (`Bugs_and_Known_Issues.md` B-32) | "causes an error if you host the files by hand" | Figure of speech. |
| "held hostage" (`Next_Steps.md`, exclusive mode) | "kept in exclusive mode against their wish" | Figure of speech. |
| "come to rest" (several files) | "closed" (quote the screen text only where it is the screen text) | Two names for one state. See section 6. |
| "wasted" (`Next_Steps.md`) | "left without an answer" | Vague. |
| "Fajr sky" (`Design_System.md`) | Keep. Add "(design name only)". | It is a name, not a technical term. |

## 14. What I did not find

- No document contains a password, a secret key or an email address. (Scan done on 18 Nov.)
- The 109 SQL checks, 41 unit tests and the table and function counts match the source.
- The links between documents all resolve (15 documents, 0 broken `[[links]]`).

## 15. Approval needed

I changed nothing in the 15 documents. Please answer for each group.

| Group | Content | My recommendation |
|---|---|---|
| A | Factual corrections F-01 to F-10 (section 4) and unverified-claim treatment (section 5) | **Approve.** Small changes. They remove errors. |
| B | New status labels with definitions and mapping (section 3). Your decision on ⏸ Deferred: "Planned + note" or "Blocked". | **Approve.** Substantial: it changes `Feature_Tracker.md` and `START_HERE.md`. |
| C | Standard terms (section 6) applied to all 15 files | **Approve.** Substantial. A glossary file (P-04) goes with it. |
| D | Requirement rewrites Q-01 to Q-09 (section 8) | **Approve after you read each row.** Q-05 changes the meaning of R10 slightly, because it states that the database does not yet enforce the rule. |
| E | Sentence rewrites L-01 to L-13 (section 7) | **Approve only L-03 and L-09 now** (Important). The others are optional. |
| F | Missing conditions M-01 to M-06 and instructions I-01 to I-05 (sections 9 and 10), plus new procedures P-01 to P-05 (section 11) | **Approve.** I need to read two scripts and the workflow once more to write exact expected results. |
| G | Optional items: terms before explanation (section 12), figurative wording (section 13) | **Optional.** |
