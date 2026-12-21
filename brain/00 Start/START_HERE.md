---
title: START HERE
type: index
baseline: v0.7.0
written: 2026-11-18
updated: 2026-12-07
---

# Sukoon: START HERE

> Read this page first. It tells a new person, a new developer, or a new AI session what this project is, where everything is, and what to trust.

## 1. What Sukoon is, in five lines

- A **phone app for Muslim adults in Pakistan** who are preparing for marriage and/or looking for a match.
- It is **learning first**: seven lights of short lessons, then an optional, careful way to meet real people.
- Contact between two people is **slow and mutual**: interest is secret until both want it, the seven shared questions are answered by each person before either sees the other's, and a **wali** (family guardian) is part of the process.
- It is **not** a swipe app, has no scores or rankings, and collects as little personal data as possible.
- "Sukoon" (calm) is a **working title**, not a final brand. Owner: the product owner (not a professional developer). Builder so far: Claude, in chat sessions.

## 2. Where the project stands (baseline v0.7.0, 18 Nov 2026)

Status labels are defined in [[Glossary]] section 1. **Tested** means automated tests passed in Claude's workspace. **Verified** means the owner ran it and reported the result.

| Area | Status | Detail |
|---|---|---|
| Learning app (21 lessons, flashcards, journal, taaruf conversation) | Tested | Works on the phone in browser tests. The taaruf conversation opens after the first lesson. |
| Accounts and server (Supabase) | Verified | Sign-up, sign-in on a second phone and role switching. Source: owner report, 15 Nov. |
| Wali invitation by code, approve and decline | Tested | The bug "no code shown" was fixed in 0.6. The owner has not re-tested it on the real server. |
| **Explore and the seven lights between two real people (v0.7)** | Tested | The owner has not yet run it on the real server. Explore opens step by step (D-102, 0.13.0): look after light 1, appear and answer after light 3, send interest after all seven. |
| **Conversation between real people, exclusive mode, report and block (v0.8)** | Tested | Script 04 and the 0.8.0 APK. The owner has not yet run them on the real server. |
| Final question, transcript and photos between real people | Planned | Only the sample-people version exists (Tested, sample people). |
| Admin screen (reports, no-wali reasons, suspend and lift) | Tested | 0.9.1, script 11. Delete account and sign out: next in v0.9. |
| Identity verification (CNIC) | Blocked | Blocker: owner direction on CNIC verification. |

See [[Feature_Tracker]] for the full list and [[Bugs_and_Known_Issues]] for risks.

## 3. How to read this vault

| Folder | Files | Read when |
|---|---|---|
| 00 Start | this file | always first |
| 01 Product | [[Project_Vision]], [[Client_Requirements]], [[App_Flow]] | you need the "why" and what a person experiences |
| 02 Technical | [[System_Architecture]], [[Database_Documentation]], [[Technology_Stack]], [[Design_System]] | you will touch code, database, or visuals |
| 03 Status | [[Feature_Tracker]], [[Bugs_and_Known_Issues]], [[Next_Steps]] | you need to know what is done, broken, and next |
| 04 History | [[Decision_Log]], [[Development_History]] | you wonder "why is it like this?" |
| 05 Knowledge and Process | [[Learning_and_Research]], [[Release_Checklist]], [[Glossary]], [[Technical_Writing_Standard]], [[Documentation_Review_Report_2026-11-18]] | you are researching, shipping a version, or writing documentation |

Writing rules for this vault are in [[Technical_Writing_Standard]]. The terms are in [[Glossary]]. Use them when you add or change a document.

## 4. Labels used in this vault

**Feature status:** Planned, In Progress, Partially Implemented, Implemented, Tested, Verified, Blocked. See [[Glossary]] section 1.

**Source of a fact:**

| Label | Meaning |
|---|---|
| Source: code | Claude read the code or the SQL script. |
| Source: automated test | A test passed in Claude's workspace. This is not the same as the real Supabase project. |
| Source: owner report (date) | The owner said it. Claude did not check it. |
| Assumption | Claude thinks it is true. No evidence. Check before you rely on it. |
| Unknown | The answer could not be found. Questions for the owner are in [[Next_Steps]]. |

## 5. How this baseline was made

- Claude read its own copy of the v0.7.0 source. This copy is the same as `sukoon-prototype-v0.7.0.zip`. Claude also read the blueprint, the question audit, the earlier project notes and the owner's messages. Source: code.
- Claude could not read the live folder `D:\SukoonApp\sukoon-prototype`. The computer link needs a paid Claude plan.
- The owner reported on 18 Nov that the live folder is identical to the v0.7.0 zip. Source: owner report. Claude did not check this.
- Claude did not touch the Obsidian vault. Copy this folder into `D:\SukoonApp\Project Brain\Sukoon App Brain`. After the owner upgrades to Pro (planned), Claude can write there directly.
- **Update 7 Dec 2026:** the project now lives in a private GitHub repository. This vault is the `brain/` folder of that repository, and that copy is the master (D-47). Open the `brain/` folder of your local clone as the Obsidian vault. Older copies outside the repository are history only.
- No passwords, secret keys or credentials appear in this vault. The app's Supabase **publishable** key is public by design. It lives in `www/js/config.js`. It is not copied here.

## 6. Rules for anyone working on this project

1. **Owner-set rules are not negotiable** without asking (see [[Decision_Log]] and [[Client_Requirements]]): wali mandatory except via a declared reason; wali cannot read the conversation; minimal personal data; no scores; no swipe feed; interest never named on a lock-screen notification (in the app, the one who is interested glows: D-65).
2. **All rules between two people live in the database** (SQL functions), not in the app. The app only asks and shows. Do not move a rule into the app.
3. **Never ask for or store** the Supabase secret key or database password.
4. The owner is new to servers: give **one step at a time, in plain words**, and ask for the exact words of any error.
5. Update [[Development_History]], [[Feature_Tracker]] and [[Decision_Log]] at the end of every work session.
6. Ask the owner for approval before a substantial change to existing documentation (see [[Technical_Writing_Standard]]).

## 7. Key facts at a glance

- Code: plain HTML, CSS and JavaScript in `www/` (no build step). The Android app is the same `www/` wrapped by Capacitor 8.
- Server: Supabase (Postgres and sign-in). Free plan for the pilot.
- Database setup: the numbered scripts `01` to `25` (steps 1 to 27) were run by hand, in order (the full table is in [[Database_Documentation]]). **From step 28 (D-105), database changes are migrations** in `supabase/migrations/`, run by Supabase when the pull request is merged into `main` (owner guide: `docs/MIGRATIONS.md`). The first scripts:

| Script file | Setup step | First used in app version |
|---|---|---|
| `supabase/01_foundation.sql` | step 1 (steps 2 and 3 need no SQL) | 0.5 |
| `supabase/02_wali_requests.sql` | step 4 | 0.6 |
| `supabase/03_paths.sql` | step 5 | 0.7 |

  Rule: say "script 03". Do not say "step 5" alone.
- Tests: `npm test` (41 unit tests), `npm run test:sql` (109 database checks), `npm run test:browser`, `npm run test:two-phones` (three simulated phones against the real SQL). Prerequisites and the expected results are in [[Release_Checklist]] section C2.
- Sign-in: a random ID such as `SK-XXXX-XXXX` and a password. No email, no phone.
- Version history: 0.1 (13 Nov) to 0.7.0 (16 Nov 2026). See [[Development_History]].
- **Delivery until v1.0: Android `.apk` only.** Claude delivers repackaged debug APKs (`tools/apk/repack.py`). GitHub Actions and iOS are not used until after v1.0 (owner decision, 18 Nov).
- **V1.0 = v0.8 plus v0.9** (owner decision, 7 Dec, D-46). Instructions for Claude Code sessions are in `CLAUDE.md` at the root of the repository.
