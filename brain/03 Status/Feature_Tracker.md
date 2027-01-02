---
title: Feature Tracker
type: status
baseline: v0.7.0
updated: 2026-12-21
---

# Feature Tracker (v0.7.0 baseline)

## Status labels

Definitions are in [[Glossary]] section 1. Short form:

| Label | Meaning in this file |
|---|---|
| **Planned** | No code exists. |
| **In Progress** | Code is being written now. (No row has this label at the baseline.) |
| **Partially Implemented** | Some behaviour exists. The note lists what is missing. |
| **Implemented** | The code has all the behaviour in the row. No test result is claimed. (No row has this label at the baseline.) |
| **Tested** | Implemented, and automated tests passed in Claude's workspace. This does **not** mean the owner ran it. |
| **Verified** | Tested, and the owner ran it on the real Supabase project or on a real phone and reported the result. The note gives the date. |
| **Blocked** | Work cannot continue. The note names the blocker and who can remove it. |

**Scope**: `real people` = works between two accounts. `sample people` = works only with the 12 made-up people on one phone. `n/a` = no other person is involved.

**Ver** = the app version where the feature first appeared.

All v0.6 and v0.7 features for real people are **Tested and not Verified**. The owner has not yet run script 02 or 03 on the real Supabase project. Source: owner report, 18 Nov (see [[Next_Steps]]).

## A. Learning and self-understanding

| Feature | Status | Scope | Ver | Notes |
|---|---|---|---|---|
| Seven lights, 21 lessons, 96 steps, 11 step types | Tested | n/a | 0.1 | Counted by script on 18 Nov. Draft content. **Not reviewed** by scholars or counsellors. |
| Seven lights revised from the owner's review: story pages, Qur'an and hadith passages (Arabic, translation, reference), pink terms, green and blue apology marks (D-98) | Tested | n/a | 0.12.0 | 8 multi-page stories, 5 passage steps. **Not reviewed** by scholars yet. Scholar and speaker tags: Planned. |
| Plain-English Hudaybiyyah story; lessons on jahez and caste (D-100) | Tested | n/a | 0.12.2 | 23 lessons. **Not reviewed** by scholars yet. Urdu: Planned. |
| Qur'an in the King Fahd Complex script (as on Quran.com), hadith in Scheherazade New, Urdu names in Nastaliq, all bundled (D-112) | Tested | n/a | 0.16.1 | 13 verses compared word for word with the Complex's text. **Not reviewed** by scholars yet. |
| 30 flashcards and Review (spaced repetition, no streaks) | Tested | n/a | 0.1 | |
| Private journal | Tested | n/a | 0.1 | Never used for matching. |
| Graded sliders (7 positions, phrased) | Tested | n/a | 0.3.1 | 3 sliders. |
| Weekend slider scene and blended sound | Tested | n/a | 0.3.1 | Sound was measured by a test. Nobody has listened to it. Source: earlier session record. |
| Guide card, mist, ripple, synthesised sounds, haptics | Tested | n/a | 0.3 | Switches for sound and motion. |
| Urdu | Planned | n/a | – | Only the seven light names are Urdu. The screens are English. |

## B. Profile and card

| Feature | Status | Scope | Ver | Notes |
|---|---|---|---|---|
| Two-part pseudonym picker | Tested | n/a | 0.2 | |
| Taaruf conversation (14 questions, 4 chapters) | Tested | n/a | 0.3 | Every question can be skipped. |
| Discovery card with per-line show and hide | Tested | n/a | 0.2 / 0.3 | Sensitive answers are off by default. |
| Introduction and requirements editor; prospect preview | Tested | n/a | 0.2 | |
| Photos for the person's own profile | Tested | real people | 0.8.2 | Me › My photo; script 06 and the two-phone walk (D-61). **Not yet run on the real server.** |

## C. Accounts and device security

| Feature | Status | Scope | Ver | Notes |
|---|---|---|---|---|
| Role choice (looking for a match / wali / already have an ID) | Verified | n/a | 0.4 | Owner report, 15 Nov. |
| ID `SK-XXXX-XXXX` and password create a real account | Verified | n/a | 0.5 | Owner report, 15 Nov. |
| Password encrypts on-device data; lock screen | Tested | n/a | 0.4 | No recovery, by design. |
| Admin console with Overview graphs (D-88) | Tested | n/a | 0.9.8 | Tabs: Overview, Cases, People, Approvals, Admins, Log, Pilot. |
| Admin roles and approvals (D-89) | Tested | n/a | 0.9.9 | Owner, independent moderator, dependent moderator, viewer. |
| Quick unlock: PIN or fingerprint (D-93) | Tested | Android only | 0.10.3 | Keystore-backed; 5 wrong PINs need the password; password change turns it off. |
| First-run questions: a PIN, then notifications (D-94) | Tested | Android only | 0.10.4 | Asked once each after the account is made, after signing in, and after the password unlock. Quick unlock has its own row in Me. |
| Required PIN on Android (D-95) | Tested | Android only | 0.10.5 | A whole screen asks every account without a PIN; change it in Me or the wali's Settings. No fingerprint offered. |
| Smart reports: your side, report a picture, report an answer (D-96) | Tested | n/a | 0.11.0 | Give your side once per warning or suspension, with up to 30 tagged messages (proven, or "could not be checked"); report a revealed picture (copy kept, faces hidden, admin removes) or a sealed answer of the seven lights (copy kept, optional end). Me › Messages from Sukoon. |
| Stronger new passwords (D-97) | Tested | Android and web | 0.11.1 | At least 8 characters (owner's minimum); common passwords, runs and the Sukoon ID refused. Old passwords keep working. |
| Storage limits before the pilot (D-97) | Tested | Server | 0.11.1 | Script 24: copies over 1 MB and photos only for pilot members and admins while invite only. |
| Bot check on new accounts only (D-99) | Tested | Android and web | 0.12.1 | Cloudflare Turnstile on the create-account screen; Edge Function `signup` creates the account. Sign-in never checked. Real Cloudflare check not yet run on a phone. |
| No screenshots of private screens; no Android data backup (D-101) | Tested | Android only | 0.12.3 | Conversation, introduction with photos, My photo, admin console, wali's shared copy. Real phone not yet checked. |
| The shared photo as a profile photo (D-103) | Tested | real people | 0.13.1 | Asked once after the seven lights; face at the top of the conversation, tap to see it large; Share photos switch with a note. Script 25 (step 28). Real phone not yet checked. |
| Two paths: learning only (unmarried or married) or the matrimonial service (D-104) | Tested | Android and web | 0.14.0 | First question "Why are you here?"; a learner has no Explore, card, wali or notices; married path: Tajdeed, Guftagu, Sulh ready, four lights Planned (outline in the plan doc). Script 27 (step 29). |
| Married path lights 4 to 7: Huqooq, Khandan, Qurbat, Tarbiyat (D-108) | Tested | Android and web | 0.14.1 | 12 lessons from the approved outline; 13 passages wait for a scholar's check. |
| Learners give woman or man; learner totals for admins (D-108) | Tested | Android and web | 0.14.1 | Admin › Overview › Learners: wives, husbands, unmarried women and men, new this week, joined matchmaking. Migration step 30. |
| Full-screen warning and suspension; suspension keeps learning open (D-92) | Tested | n/a | 0.10.2 | Yellow warning and red suspension screens with a falling sign and a countdown; live, at sign-in and by notification; sign-in stays open; Explore shows "closed for now". |
| Messages shared in a report (D-91) | Tested | n/a | 0.10.1 | Last 5/10/15 or from a point (timeline pointer); proven by fingerprints; admins read, viewers cannot; erased 90 days after the case closes. |
| Cases, warnings, suspensions for some days (D-90) | Tested | n/a | 0.10.0 | Both IDs and records in a case; warn either side; suspend 1 to 365 days or until lifted. |
| Private chat (end-to-end encryption, D-87) | Tested | n/a | 0.9.7 | Keys on the phones, locked messages, proof stamps for reports, the wali's locked copy. Server holds who and when, not what. |
| Sign in on another phone | Verified | n/a | 0.5 | Owner report, 15 Nov. The card returns. From 0.8.6 the locked copy brings back everything else too (below). |
| Locked copy of progress on the server; restored at sign-in after removing the app or on a new phone | Tested | n/a | 0.8.6 | D-69. Script 09 (12 SQL checks), unit tests, browser path test against an imitated server. Needs script 09 on the real server. |
| Several accounts on one phone: switch account, "Who is using the app?", remove an account from the phone | Tested | n/a | 0.8.6 | D-70. Unit tests and browser path test. |
| A new APK installs over the old one (same signing key, checked in the build) | Implemented | n/a | 0.8.6 | D-68. A branch build passed the check; installing over needs a real phone. |
| A lost server sign-in comes back on unlock; wali screen "Sign in again" | Tested | n/a | 0.8.4 | D-64. Owner bug report, 9 Dec. Two-phone walk covers both ways. |
| A back arrow on the first screens (welcome, key, wali); Android back does the same | Tested | n/a | 0.8.5 | D-67. Browser path test. |
| Profile row synced to the server | Verified | n/a | 0.5 | Owner report, 15 Nov. |
| Change password (server, phone lock and saved copy together) | Tested | n/a | 0.8.7 | D-72. Me › your key and wali Settings. Unit tests and the two-phone walk against an imitated server. Not yet tried on the real Supabase. |
| Sign out | Planned | n/a | – | The function exists in `server.js`. No button calls it. |
| Delete my account (in the app) | Planned | n/a | – | Today only through the Supabase dashboard. |
| Forgotten password with account recovery | Planned | n/a | – | The app erases only the phone. The server account stays as an orphan. |
| CNIC check on the phone, with a mark against repeat offenders (D-125, D-126) | In Progress | testers | 0.24.0 | The trial in the app: live camera, both sides read on the phone, nothing saved or sent (`tests/browser-cnic.mjs`, pretend camera). The owner read a real CNIC with 0.24.0 on a phone (2 Jan). Missing: more real cards, the server part. |
| The card check asks for the original: place, colour and the green to gold tilt, guided, on the flag (D-127 to D-129) | Tested | testers | 0.25.4 | The owner's original was not accepted by 0.25.0 (V-16); 0.25.1 refuses nobody until the limits are measured. Made-up cards only (`tests/card-original.test.mjs`, `tests/browser-cnic.mjs`). The limits need numbers from real cards and real copies. |
| CNIC training tool on the owner's computer: crop, cover, correct the reading, original or copy, edited text (D-130) | Tested | owner | none (tool) | Made-up cards only, on Linux. Not run on Windows. The app does not use the model yet. |
| Live selfie compared with the card or photos | Planned | n/a | – | Owner, 1 Jan: later, after thorough testing. |
| Checking a wali's identity | Planned | n/a | – | Owner, 1 Jan: later, after research. |
| 18+ gate | Partially Implemented | n/a | 0.7 | Exists: a self-declared tick in the "appear" sheet. Missing: any check of age. |
| Full consent screen, privacy policy, terms | Planned | n/a | – | |

## D. Wali

| Feature | Status | Scope | Ver | Notes |
|---|---|---|---|---|
| Wali role and home screen | Verified | n/a | 0.4 / 0.5 | Role switching: owner report, 15 Nov. |
| Wali home with four tabs (Events, Invite with swipe up, Notices, Settings); requests and families news glow in the centre | Tested | real people | 0.8.7 | D-71. Two-phone walk. Swipe up needs a real phone. |
| Invitation code the seeker passes on; WhatsApp share and copy | Tested | real people | 0.6 | The bug "no code shown" was fixed in 0.6. **The owner has not re-tested it.** |
| Wali accepts by code, sees wards, approves or declines | Tested | real people | 0.6 | |
| Wali sees no names: "Your son asks your approval to talk with a potential spouse" (D-53) | Tested | real people | 0.8.1 | Script 05 (8 SQL checks) and the two-phone walk. Was "only the names the seeker chose" (0.6). **Not yet run on the real server.** |
| Seeker's "Check now" brings the answer | Tested | real people | 0.6 | |
| Wali approval for **real paths** (request `ref` = path id) | Tested | real people | 0.7 | |
| No-wali declaration (situation, reason, 3 pledges) | Tested | real people | 0.4 local; 0.7 server | The reason is readable only by the author and the admin. |
| Other side told THAT there is no wali, never why | Tested | real people | 0.7 | |
| Transcript "send a copy to my wali" | Tested | sample people | 0.4 | Sample version. |
| A copy of the real conversation for my own wali, no names (D-59) | Tested | real people | 0.8.1 | Script 05 (14 SQL checks) and the two-phone walk. **Not yet run on the real server.** |
| Check that a wali is truly a relative | Planned | n/a | – | Cannot be checked today. |

The rule "a wali cannot read the conversation" is a restriction, not a feature. See [[Client_Requirements]] section C.

## E. Meeting real people (Explore)

| Feature | Status | Scope | Ver | Notes |
|---|---|---|---|---|
| Explore stays locked until the person completes all lessons of the Niyyah light (`lightLit(LIGHTS[0])` in `store.js`). From 0.13.0 "Unlock everything" works only for admins and testers (D-102) | Tested | n/a | 0.1 | |
| Appear in Explore (three ticks, recorded choice, can step out) | Verified | real people | 0.7 | Owner report, 7 Dec: two people used Explore against the real server. |
| See real people of the other gender with a plain-language comparison | Verified | real people | 0.7 | At most 60. No photos. Owner report, 7 Dec. |
| Secret interest, withdraw, 5 new interests in 24 hours | Tested | real people | 0.7 | |
| The person interested in me glows in Explore, listed first, until I answer (D-65) | Tested | real people | 0.8.5 | Script 08 (8 SQL checks) and the two-phone walk. Lock-screen notices still name nobody. |
| Mutual interest opens a path for both | Tested | real people | 0.7 | |
| Seven lights: in order, sealed, revealed only when both have sealed | Tested | real people | 0.7 | |
| "Take it further?" private until both say yes; a no closes the path for both | Tested | real people | 0.7 | |
| "You are both ready" end state | Tested | real people | 0.7 | The honest end of v0.7. |
| Close a path (either person, any time, no reason) | Tested | real people | 0.7 | Screen text: "step back". |
| Closed pair never reappears | Tested | real people | 0.7 | Owner decision, 18 Nov (D-28). The owner does **not** want opt-in rediscovery. The behaviour is not Verified. |
| Updates without pressing a button | Partially Implemented | real people | 0.7 | Exists: polling every 30 s and 20 s. Missing: push notifications. |
| Sample people (hidden for accounts unless switched on) | Tested | sample people | 0.1 | 12 sample people, 3 a day. |
| Exclusive mode when the conversation starts: both leave Explore, cannot reach others, other paths paused | Tested | real people | 0.8 | **Owner requirement, 18 Nov (D-29).** Enforced by database triggers (script 04). "Busy" is not shown to anyone (D-51). |
| Filters and dealbreakers in discovery | Planned | real people | – | |
| Pause discovery independent of learning | Partially Implemented | real people | 0.7 | Exists: the visible switch. Missing: a separate pause control and its test. |
| In a conversation the Explore tab becomes "Chat" with an unread count; one tap opens it; "Visible in Explore" hidden until it ends | Tested | real people | 0.8.8 | D-73. Two-phone walk. The server refusal is from script 04. |

## F. Conversation and decision

| Feature | Status | Scope | Ver | Notes |
|---|---|---|---|---|
| Chat screen: WhatsApp-style, 7 pinned topics, suggestions, notes, "talked through" | Tested | sample people | 0.3 | The real-people version is the next row. |
| Conversation between two real people: opens only after both yes and each wali condition; messages both ways; 7 pinned topics; "talked through" per person; either can end it; ends if a wali declines later | Tested | real people | 0.8 | Script 04 (65 SQL checks) and the two-phone browser walk. Polling every 5 s. **Not yet run on the real server.** |
| Encrypted conversation | Planned | real people | – | Blueprint Phase 3. |
| Reply to a single message; delete a message for everyone | Tested | real people | 0.8.1 | Script 05 (15 SQL checks) and the two-phone walk. D-57. **Not yet run on the real server.** |
| Ending with an optional reason and a share choice; a kind banner with hope for the other; "ended" notice (D-66) | Tested | real people | 0.8.5 | Script 08 (18 SQL checks); the two-phone walk checks the sheet and the banner after a block. Ending with shared words is checked in SQL only. |
| A guide line at each step; walis asked for patience (D-67) | Implemented | both | 0.8.5 | Wording by Claude; the owner may wish a scholar to check the verse references. |
| Notifications with sound that pop up over the screen (high-importance channel) | Implemented | real people | 0.8.5 | Needs a real phone to see. |
| Show or hide the password with an eye on every password box (D-75) | Tested | both | 0.9.0 | Browser check: the eye switches the box between hidden and shown text. |
| Every new message notifies again, with a count: "Someone messaged you (2)", "(3)" | Tested | real people | 0.8.9 | D-74. Script 10 (7 SQL checks) and unit tests. Delivery and the icon number need a real phone. The icon dot goes when the notification is cleared (Android). |
| In-app notices: someone is interested (no name, D-54), mutual interest, wali approval, mutual commit, new message, daily review | Tested | real people | 0.8.1 | Script 05 (9 SQL checks), unit tests and the two-phone walk (D-60). **Not yet run on the real server.** |
| Final question; both walis informed; families screen | Tested | sample people | 0.3 | Not real. |
| "Take this forward to our families?" for real people; each wali told without names (D-58) | Tested | real people | 0.8.1 | Script 05 (14 SQL checks) and the two-phone walk. **Not yet run on the real server.** |
| Real transcript sharing with both people's consent | Planned | real people | – | |
| Real photos with consent: faces only when both agree | Tested | real people | 0.8.2 | Script 06 (21 SQL checks) and the two-phone walk (D-61). Demo portraits removed. **Not yet run on the real server.** |

## G. Safety and operations

| Feature | Status | Scope | Notes |
|---|---|---|---|
| Report and block | Tested | real people | 0.8, inside the conversation. A report goes to the admin only; a block ends the conversation and closes the path. The other person is told only that it ended. **Not yet run on the real server.** |
| Admin screen: reports (deal with them), no-wali reasons, look a person up, suspend and lift, log of admin actions (D-63, D-76, D-77) | Tested | real people | 0.9.1 | Script 11 (49 SQL checks) and `tests/browser-admin.mjs`. Only admin IDs see the row in Me; the database checks every action. The owner becomes admin with `make_admin` in the SQL Editor. **Not yet run on the real server.** |
| Delete my account (Me › your key, and wali Settings); sign out of this phone; Erase everything also takes the card out of Explore (B-02, B-03 part) | Tested | both | 0.9.2 | Script 12 (15 SQL checks), `tests/browser-account.mjs`, a unit test that a vanished introduction is forgotten. Forgotten password still leaves the server account (needs a recovery code). |
| Unique chosen names; the server records which setup steps ran and the Admin screen names any missing (B-05, B-22) | Tested | real people | 0.9.3 | Script 13 (14 SQL checks), `tests/browser-names.mjs`, the admin walk checks the steps line. |
| Closed pilot: invitation codes (Admin › Invites), the promises (18+, free to marry, honest and kind, privacy read) kept on the server with a version, a privacy statement in plain words (Explore sheet and About), the no-wali pledges kept with a time (B-06, B-07, B-12) | Tested | real people | 0.9.4 | Script 14 (27 SQL checks), `tests/browser-pilot.mjs`, the two-phone walk accepts the promises. Does not stop one person making several accounts if they get several codes. |
| Explore shows each viewer a fair, different slice each day (B-20) | Tested | real people | 0.9.5 | Script 15 (8 SQL checks). |
| Admins add admins from the app (Admin › People › Make admin) (D-82) | Tested | real people | 0.9.6 | Script 16, `tests/browser-admin.mjs`. Removing an admin stays in the SQL Editor. |
| A suspension not lifted in 30 days ends in deletion; the date shows in Admin (D-83) | Tested | real people | 0.9.6 | Script 16 (`purge_due`). Runs nightly with Supabase Cron if switched on, and whenever an admin opens Admin. |
| Delete my account waits 14 days; signing in asks "Keep your account?" (D-84) | Tested | real people | 0.9.6 | Script 16, `tests/browser-account.mjs`. |
| A taken name is kept with a number ("Quiet River 2") (D-85) | Tested | real people | 0.9.6 | `tests/browser-names.mjs`. |
| Stars: a private star on an introduction; Explore order interest sent, starred, interested in me, the rest (D-86) | Tested | both | 0.9.6 | Script 16, `tests/browser-stars.mjs`. Sample people's stars stay on the phone. |
| Explore shows only people with similar non-negotiables | Planned | real people | – | Owner idea 12 Dec (D-86 backlog). |
| Explore step by step (D-102): look and star after light 1; appear, receive and answer interest after light 3; send interest after all seven | Tested | real people | 0.13.0 | Script 25 (step 27, 49 SQL checks), `tests/browser-light-steps.mjs`. Not run on the real server yet. |
| Seven dots on each card, one glowing ring when all seven lights are lit (D-102) | Tested | both | 0.13.0 | Sample people show the ring. |
| Mutual but waiting: the shared path opens by itself when both have lit all seven; notice "waiting" names the person; either may withdraw (D-102) | Tested | real people | 0.13.0 | Lock-screen words name nobody. |
| Testers: an admin marks a seeker as tester (Admin › People); only admins and testers see "Unlock everything" (D-102) | Tested | both | 0.13.0 | |
| Database changes reach Supabase by merging a pull request (migrations; baseline for steps 1 to 27) (D-105) | Tested | n/a | after 0.14.0 | `supabase/migrations/`, `docs/MIGRATIONS.md`, `supabase/tests/migrations_baseline.test.sql`. Not yet run on the live database. |
| Moderation and incident process | Planned | n/a | People, not code. |
| Retention and deletion policy and jobs | Partially Implemented | real people | Exists (0.8): `purge_ended_conversations()` deletes messages 30 days after a conversation ends; the admin runs or schedules it. 0.9.6: `purge_due()` deletes accounts 14 days after asking and 30 days after an unlifted suspension. Missing: policy text, other data. |
| Updates inside the app with patch notes: live update of the web files, or a new APK when the Android parts change (D-109) | Implemented | Android | 0.15.0: step 31 (23 SQL checks), Edge Function `release`, workflow "Publish an app update", `tests/update.test.mjs`, `tests/browser-update.mjs`. **Not tried on a phone yet**: needs the owner's setup (`docs/APP_UPDATES.md`) and 0.15.0 installed once by hand. |
| After the families meet: tell Sukoon how the rishta went (married → both on the married path; did not work out → optional reason, Explore again); asked by itself after 7 days (D-111) | Tested | real people | 0.16.0: step 33 (39 SQL checks), `tests/rishta.test.mjs`, `tests/browser-rishta.mjs`. Not run on the real server yet. |
| Plain English in all lessons, cards, guide lines and screens; quiz answers in varied places (0.16.2, D-113) | Tested | n/a | Unit tests and browser walks. Scholars have not checked the lessons. |
| Design polish: lesson sunrise, arch banners, seven-colour ring, pull-down sheets, Me in groups (D-114) | Tested | 0.17.0: `tests/design.test.mjs`, `tests/browser-design.mjs` |  |
| Report or block a person before any conversation (Explore and the shared path), and “If you need help” with helpline numbers (D-115) | Tested | real people | 0.18.0: step 34 (`supabase/tests/34_report_block_explore.test.sql`, 36 checks), `tests/browser-safety.mjs`. Not run on the real server yet. The helpline numbers were read from their sources, not called. |
| One family number from each person, after both chose their families; both open together (D-116) | Tested | real people | 0.19.0: step 35 (`supabase/tests/35_family_numbers.test.sql`, 24 checks), `tests/family-numbers.test.mjs`, `tests/browser-family-numbers.mjs`. Not run on the real server yet. |
| The living sky: eight times of day by the sun of the person's city, night colours, or one fixed time (D-117) | Tested | real people | 0.20.0: `tests/sky.test.mjs` |
| Settings: a gear on Me, a short list, a page for each part (D-118) | Tested | all | 0.21.0: `tests/browser-settings.mjs` and every other browser walk |
| Pink or blue border for a woman or a man (D-119) | Tested | all | 0.21.1, border only from 0.21.2: `tests/browser-stars.mjs`, `tests/browser-two-phones.mjs` |
| Short top of Explore; an open card fits the screen (D-124) | Tested | real people | 0.23.1: `tests/browser-rest.mjs` |
| Swipe between the cards of a lesson, with a stop and glowing buttons at the furthest card (D-122) | Tested | all | 0.21.3: `tests/browser-lesson-swipe.mjs`, `tests/browser-lessons.mjs` |
| Me about the person: picture and star, inbox that turns red for the team, own words, card and wali (D-120) | Tested | all | 0.22.0: `tests/browser-me.mjs`, `tests/browser-photos.mjs` |
| Three photos (main, from the side, another day), asked for when a person can send interest (D-120) | Tested | real people | 0.22.0: step 36 (`supabase/tests/36_three_photos.test.sql`), `tests/browser-photos.mjs`. Not run on the real server yet. |
| Verified person: photo taken in the app, liveness, compared on the phone | Planned | real people | Owner idea, 31 Dec, for later |
| A page for each light with its lessons as a series; the path keeps the place of the lesson last opened (D-123) | Tested | all | 0.22.1: `tests/light-page.test.mjs`, `tests/browser-light.mjs` |
| Seven-lights ring that opens into beads; resting on or holding a card enlarges it and shows more (D-121) | Tested | all | 0.23.0: `tests/light-string.test.mjs`, `tests/browser-rest.mjs` |
| Push or live updates | Implemented | real people | 0.8.3: script 07 (22 SQL checks), Edge Function `push` (unit tests), app opt-in, daily review reminder (D-62). **Cannot be tested here**: needs Firebase, a real phone and the Actions build. |
| Analytics | Planned | n/a | **Deliberately none.** Listed for completeness. This row is not a gap. |
| Play Store listing, private release signing key | Planned | n/a | The debug key is public. |
| iPhone | Partially Implemented | n/a | Exists: a web link. Missing: an App Store build. |

## H. Delivery and tests

| Item | Status | Notes |
|---|---|---|
| GitHub Actions: APK and web workflows | Partially Implemented | v0.3.0 was built there and worked (owner report, 18 Nov). From 0.8.3 the APK is built there again (D-55), with the Firebase settings from a secret. Run by hand. |
| Repacked APKs (0.3 to 0.7) delivered in chat | Partially Implemented | Checked by script. The 0.7.0 APK is not installed on any device. |
| Unit tests (46 of 46), SQL tests (109 + 65 + 60 + 21 + 22 checks), two-phone browser walk, smoke and path browser tests | Tested | Run in Claude's workspace, 8 Dec (v0.8.3). |
| Tests against the real Supabase | Planned | The owner runs these by hand. |
| Tests in CI | Partially Implemented | Exists: `npm test` only. |

## Summary count (v0.7.0, counted by script on 19 Nov)

The tables contain 72 rows (4 added and 1 removed on 8 Dec: the sample photo reveal went with the demo photos, D-61). One row ("Wali reads chat") moved to [[Client_Requirements]] on 19 Nov, because it is a restriction and not a feature.

| Label | Rows |
|---|---|
| Verified | 7 |
| Tested | 40 |
| Partially Implemented | 8 |
| Planned | 17 |
| Blocked | 0 |
| In Progress | 1 |
| Implemented | 1 |

Meaning: 5 rows have an owner report. 34 rows passed automated tests only. 28 rows are missing or incomplete (Planned, Partially Implemented, In Progress).
