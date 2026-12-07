---
title: Learning and Research
type: knowledge
baseline: v0.7.0
updated: 2026-11-18
---

# Learning and Research

## 1. Words explained simply (for the owner and any new reader)

| Word | Plain meaning |
|---|---|
| **APK** | The installable Android app file |
| **Capacitor** | Tool that wraps the web app in an Android shell |
| **GitHub Actions** | GitHub's free robot that builds the APK from the code |
| **Supabase** | The online service that holds accounts and the shared database |
| **Postgres / SQL** | The database and the language used to set it up |
| **Table** | A sheet of rows (like one spreadsheet tab) |
| **RLS (Row Level Security)** | A rule in the database: "this person may see only these rows" |
| **Function (RPC)** | A small program stored in the database; the app asks it to do things and it enforces the rules |
| **Publishable key** | The public key inside the app; harmless alone because the database rules protect data |
| **Secret key / database password** | Powerful keys that must **never** be shared or put in the app or this vault |
| **Migration / SQL script** | A file of database changes run once in the Supabase SQL Editor |
| **Polling** | The app asking "anything new?" every few seconds, instead of being told |
| **Push notification** | The server telling the phone "something new" |
| **E2EE (end-to-end encryption)** | Only the two people can read a message, not even the server |
| **Vault** | Our name for the on-device encrypted storage (password-locked) |
| **Hash / token** | A one-way fingerprint of something (planned for CNIC uniqueness) |
| **Wali** | The family guardian / elder involved in a marriage |
| **Taaruf** | Respectful introduction before marriage |
| **Light** | One of the seven stages of the learning path and of the shared questions |
| **Sealed** | Written and locked; the other person can't see it until they also seal theirs |
| **Shim** | A stand-in used in tests that imitates Supabase's web interface |
| **Playwright** | A tool that drives a real browser automatically in tests |

## 2. Research already done (13 Nov, in the launch plan; re-check before relying)

Sources were checked on 13 Nov 2026 by an earlier session. Prices and rules change.

- Google Play: new personal accounts need **12 testers for 14 days** before publishing; **dating/matchmaking apps must restrict minors** and meet child-safety standards. https://support.google.com/googleplay/android-developer/answer/14151465 · https://support.google.com/googleplay/android-developer/answer/16838200
- Android **developer verification** programme (sideloading rules tightening, global expansion due 2027). https://developer.android.com/developer-verification
- GitHub Actions allowances: https://docs.github.com/en/get-started/learning-about-github/githubs-plans · Cloudflare Pages: https://pages.cloudflare.com/ · Supabase plans (Assumption: the free tier pauses after a period of inactivity; "about a week" comes from independent reviews, 13 Nov 2026. The official limit is Unknown): https://supabase.com/pricing
- Pakistan: no comprehensive data-protection act in force (a bill pending for years); PECA 2016 applies. https://www.recordinglaw.com/world-laws/world-data-privacy-laws/pakistan-data-privacy-laws/
- Capacitor 8 requirements: https://capgo.app/blog/upgrade-capacitor-app-to-capacitor-8/

## 3. Research still to do (owner questions in [[Next_Steps]])

| Topic | Why | Who |
|---|---|---|
| **NADRA / identity verification** terms, eligibility, cost, what tokens can be issued | Needed for one-person-one-account and the owner's CNIC idea | Claude researches; owner decides |
| Pakistani law: privacy, cyber-crime, marriage-age and guardianship handling | Policy, terms | Lawyer |
| **Fiqh of wali** and of the no-wali route and pledges' wording | Core rule of the product | Scholars |
| **End-to-end encryption** choice and key recovery for multi-device | Chat privacy | Security engineer |
| Supabase: current free-plan limits, auth rate limits, whether the database can be backed up for free, region/latency for Pakistan | Pilot reliability | Claude |
| Push notification route for Android without a big stack | Replace polling | Claude |
| Photo safety and screenshot limits | Blueprint §8.3 | Claude + counsel |
| Competitor behaviour (Muzz, Salams-type apps, local biodata marketplaces) | Blueprint §21 lists examples | Claude |
| Evidence base for compatibility topics and for question wording bias | Blueprint §16 | Counsellor |

## 4. Technical lessons learned in this project

1. **Keep rules in the database.** Two-person rules (secrecy, ordering, reveal) cannot be trusted to a phone app.
2. **Test the database directly**, with several fake users, before the app depends on it; this caught real bugs (closed flag empty, limit bypass).
3. **Never put another person's text through HTML**; show it as text and limit characters in the database too.
4. **Idempotent scripts** (safe to run twice) suit an owner who runs SQL by hand.
5. **A friendly message for a missing step** (e.g., "Has step 5 been run?") saves a support round trip.
6. **Claude's workspace cannot reach the owner's server or Android tools.** Real confirmation always needs the owner to try it and paste the exact words of errors.
7. **Invisible characters** (line separators) can silently break code; write them as escapes.
8. Test data left behind makes SQL tests non-repeatable; build the test database fresh each time.

## 5. Learning path for a new maintainer (suggested reading order)

1. [[START_HERE]] → [[Project_Vision]] → [[App_Flow]].
2. `README.md` sections 1-3 to run it; `docs/WHATS_NEW_0.7.md`.
3. `www/js/shared-path.js` and `supabase/03_paths.sql` side by side: the heart of the rules.
4. `www/js/live.js` and `server.js`: how the app talks to the database.
5. `tests/browser-two-phones.mjs`: the best executable description of v0.7.

## 6. Source documents (outside this vault)

- *Marriage Preparation & Intentional Matchmaking: Blueprint v0.3* (12 Nov 2026): ~70 KB; sections 1-24 (principles §3, pillars §5, matching §7, journey §8, wali §9, identity §10, privacy/architecture §11, threat model §12, data model §13, state rules §15, roadmap §18, open decisions §19, warnings §20, existing form §24).
- *Spouse Assessment Form Question Audit* (13 Nov 2026): review of the 49 questions; each lesson step keeps `src` question numbers for traceability.
- Action for the owner: please place both files in the vault (for example in `05 Knowledge and Process/Sources`) so they are not lost; Claude had copies from earlier uploads.
