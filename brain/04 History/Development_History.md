---
title: Development History
type: history
baseline: v0.7.0
updated: 2026-12-11
---

# Development History

Times are the owner's timezone (Asia/Karachi) where known. Source: project notes, `docs/WHATS_NEW_*.md`, `docs/VALIDATION_*.md`, and the chat record. Every entry comes from those sources (Source: project notes and chat record) unless marked Assumption or Unknown.

## Timeline

| Version | Date (2026) | What was added | Tests recorded | Delivered |
|---|---|---|---|---|
| Blueprint v0.3 + Question Audit | 12-13 Nov | Founder's specification and review of the 49-question Google Form (inputs, not code) | – | uploaded by owner |
| **0.1** | 13 Nov | First prototype: seven lights, 21 lessons, flashcards + Review, journal, Explore with 12 sample people (3 a day), mutual interest, simultaneous answer reveal, guided chapters; Capacitor Android pipeline on GitHub Actions; web deploy workflow; launch plan | web app run end to end in headless Chrome | zip + hosted preview |
| **0.2** (made outside this project) | by 14 Nov | Two-part pseudonym names, introduction & requirements editor, prospect preview, mutual photo reveal with demo portraits | `tests/browser-smoke.mjs` | uploaded by owner as `sukoon-prototypev1.2.zip` |
| **0.3 / 0.3.1** | 14 Nov | Taaruf profile conversation (14 questions); sample-people path (seven lights → take it further → wali → chat screen with seven pins → final question → families); guide, mist, synthesised sounds; 0.3.1: graded sliders and the weekend scene/ambience | 20 → 24 unit tests; browser path test; sound measured | zip, APK (repacked) |
| **0.4** | 15 Nov | Role choice (match/wali); ID + password with on-device AES-256-GCM vault and lock screen; "I cannot involve a wali" route (reason + three pledges + notice to the other side); "send a copy to my wali" | 29 unit tests | zip, APK |
| **0.5** | 15 Nov | **First real server connection** (Supabase): sign-up creates an account; sign in on another phone; profile row; database script `01_foundation.sql` | tested with imitated server replies | zip, APK. **Owner confirmed** account creation, profile row, sign-in, role switching |
| **0.6** | 15 Nov | Real wali invitation code, accept/approve/decline on a second phone; `02_wali_requests.sql`; "Automatic sample responses" switch (off); fix for the missing invitation code | 19 local database checks | zip, APK |
| **0.7.0** | 16 Nov | **Explore and the seven lights between two real people**; `03_paths.sql`; polling; security hardening of another person's text; real-wali requests by path; no-wali declaration on the server; honest end state "You are both ready" | 41 unit tests; 109 database checks; three-session browser walk (woman, man, her wali) vs real SQL; smoke + path browser tests | zip, APK (repacked), hosted preview, updated project notes |
| **0.7.0 (repo)** | 7 Dec | No app change. Project put under git; vault moved into `brain/`; `CLAUDE.md`, `/update-brain` command and `tools/apk/repack.py` added; V1.0 scope decided (D-46 to D-49) | 41 unit tests and 109 database checks re-run in Claude's workspace: all passed. Browser tests not run | private GitHub repository |
| **0.8.0** | 7 Dec | **The real conversation between two people** (script 04, setup step 6): opens only after both yes and each wali condition; exclusive mode (out of Explore, other paths paused); messages with the seven pinned topics; "talked through" per person; end; **report and block**; ends if a wali declines later; purge after 30 days. App: chat screen for real people, new stage cards, Explore says when it is paused | 43 unit tests; 109 + 65 database checks; two-phone browser walk including the conversation, report and block; smoke and path browser tests. **Not run on the real server** | APK `Sukoon_v0.8.0_Debug.apk` (repacked from 0.7.0, debug key), 2 pull requests |
| **0.7.0 (server check)** | 7 Dec | No code change. Owner confirmed scripts 02 and 03 on the real Supabase and Explore between two people on a device | Read-only SQL check on the real server: 6 of 6 true (owner report) | – |

## What each owner message led to

- 13 Nov "APK or pipeline, flashcards, Mimo-style, chakras, security later, launch pipeline, server and cost" → 0.1 and the launch plan.
- 14 Nov zip + name autonomy + taaruf + wali + chat + final question + craft → 0.3.
- 14 Nov weekend slider idea → 0.3.1.
- 15 Nov "rows instead of columns… way forward… login… do I need a server" → pipeline answer; then decisions D-13 to D-19.
- 15 Nov "skip CNIC; tell me Supabase configuration" → server setup steps; owner supplied project address and public key; steps 1-3 confirmed.
- 15 Nov "invite code doesn't show; lessen simulated responses" → 0.6.
- 16 Nov (three times) "make explore and the seven lights work between two real people" → 0.7.0.
- 18 Nov "establish ProjectBrain; baseline audit" → this vault.
- 7 Dec "analyze, then take the project to GitHub on V1.0; work like Family-Safe-Cutter" → GitHub repository, `brain/` in the repo, D-46 to D-49.

## Bugs found and fixed along the way (selected)

- 0.6 invitation code missing; "Ask again" bounced back to declined.
- 0.7 (by tests) `closed_by_me` empty on open paths; withdraw freed the daily limit; markup risk in another person's name/card; a syntax error from invisible line-separator characters in a regex; several test-side selector issues.

## State of the work at the end of 0.7 (18 Nov)

- Everything above is built and Tested locally (Source: automated test).
- Unknown: the owner has not yet run scripts 02 and 03 on the real Supabase, nor installed the 0.7.0 APK (owner report, 18 Nov).
- Project notes live in two places: the Claude Project (`claude/server-setup-log.md`, `claude/decisions-and-field-test-pipeline.md`, `claude/prototype-0.1…`, `claude/prototype-0.3…`) and `docs/WHATS_NEW_*.md`. They are consistent with this vault as of 16 Nov; this vault is meant to replace them as the main record.

## Session log (add new rows at the bottom)

| Date | Session | What was done | Next |
|---|---|---|---|
| 18 Nov 2026 | ProjectBrain baseline | Audited v0.7.0 source (Claude's copy), wrote the 15 vault documents; computer link unavailable (free plan) | Owner: answer questions in [[Next_Steps]]; run SQL steps and the two-phone test |
| 18 Nov 2026 | Owner answers | Live folder confirmed identical to v0.7.0; v1.0 defined; APK-only and no GitHub Actions until v1.0; own-wali acceptable for now; closed pairs never reappear; exclusive mode required (D-29); friends will role-play testers | Run SQL 02/03 and the two-phone test; answer exclusive-mode follow-ups; then build v0.8 |
| 19 Nov 2026 | Documentation review applied | The owner approved the Technical Writing Standard review ([[Documentation_Review_Report_2026-11-18]]). Claude applied groups A, B, C, D and F and items L-03 and L-09. New files: [[Technical_Writing_Standard]], [[Glossary]]. New status labels (Planned … Blocked) in [[Feature_Tracker]]. New procedures in [[Release_Checklist]] (sections C2 and D). Decisions D-42 to D-45 | Owner: confirm the reading of the approval (D-44) and answer the [you decide] items; then run SQL 02 and 03 and the two-phone test |
| 8 Dec 2026 | New V1.0 items; walis see no names | PRs 2, 3 and 4 merged by the owner. The owner sent new V1.0 items (D-56) and chose on two cards: interest notice without a name (D-54) and GitHub Actions for builds from v0.8.3 (D-55). Built v0.8.1 part 1: script 05 and the app no longer show names to a wali (D-53). Tests: unit 44, database 182, browser and two-phone pass | Owner: run script 04, then 05; test 0.8.0 on phones. Claude: v0.8.1 part 2 (reply, delete for everyone) |
| 8 Dec 2026 | Reply and delete for everyone | PR 5 merged by the owner. v0.8.1 part 2: script 05 adds `reply_to`, `deleted_at`, `send_chat()`, `delete_message()` and `chat_since()`; the chat shows a quoted reply and "This message was deleted." (D-57). Tests: unit 45, database 197, browser and two-phone pass | Owner: run script 05 again after merging. Claude: v0.8.1 part 3 ("take it to our families?") |
| 8 Dec 2026 | "Take it to our families?" | v0.8.1 part 3: script 05 adds `family_choices`, `choose_family()` and `ward_news()`; the chat shows the question after seven lights, and the wali home shows "Your daughter and a potential spouse both wish to take this forward to the families" (D-58). Tests: unit 46, database 211, browser and two-phone pass | Claude: v0.8.1 part 4 (chat receipt to the wali) |
| 8 Dec 2026 | A copy for one's own wali | v0.8.1 part 4: script 05 adds `chat_receipts`, `share_receipt()`, `unshare_receipt()` and `my_receipts()`; the chat menu offers "Share a copy with my wali"; the wali home shows "Your daughter shared a copy of a conversation with you" and reads it without names (D-59). Tests: unit 47, database 225, browser and two-phone pass | Claude: v0.8.1 part 5 (in-app notices) |
| 8 Dec 2026 | Notices inside the app; 0.8.1 | v0.8.1 part 5: `my_notices()` in script 05; `www/js/notices.js` and the Notices screen (Me › Notices, dot on the Me tab, toast) (D-60). Version 0.8.1; `docs/WHATS_NEW_0.8.1.md`; 0.8.1 APK repacked from 0.8.0. Tests: unit 48, database 234, browser and two-phone pass | Owner: merge PRs 6 to 9, run 05, test 0.8.1 on phones. Claude: v0.8.2 (real photos) |
| 8 Dec 2026 | Real photos; 0.8.2 | Script 06 (`photos`, `photo_reveals`, 5 functions); `www/js/photo.js`; Me › My photo and "Reveal faces, together" on real shared paths; demo portraits and the demo flow removed (D-61). Version 0.8.2; `docs/WHATS_NEW_0.8.2.md`; APK repacked from 0.8.1. Tests: unit 43, database 254, browser and two-phone pass | Owner: merge PRs 6 to 10, run 05 and 06, test 0.8.2. Claude: v0.8.3 (push notifications) after the owner's go on the Firebase steps |
| 9 Dec 2026 | Notifications while the app is closed; 0.8.3 | Owner reported 0.8.2 installed with no errors, and chose the Admin screen inside the app (D-63). Built script 07 (`push_tokens`, `push_outbox`, triggers, `push_claim()`), the Edge Function `supabase/functions/push`, `www/js/push.js` (opt-in, token, 8 PM review reminder), the Actions step that adds `google-services.json` from a secret, and `docs/PUSH_SETUP.md` (D-62). Tests: unit 46, database 276, browser and two-phone pass. Delivery itself is not tested here | Owner: Firebase steps 1-4 (chat), then PUSH_SETUP steps 5-10. Claude: v0.9 Admin screen |
| 9 Dec 2026 | Wali sign-in fix; 0.8.4 | Owner merged PR 11, set up Firebase and the webhook, built the 0.8.3 APK with GitHub Actions, and reported that a wali could not enter a code ("Create your key first…"). Cause: the server session was lost and unlocking never signed in again. Fix (D-64): `reconnect()` in `server.js`, used on unlock and by a new "Sign in again" card on the wali screen; shared token renewal saved at once. Version 0.8.4. Tests: unit 53, browser and two-phone pass (with a new lost-sign-in walk) | Owner: merge, build 0.8.4, re-test the wali code. Claude: v0.9 Admin screen |
| 9 Dec 2026 | A way back, kinder endings, a glow; 0.8.5 | Owner merged PR 12 and sent new items: a back button (stuck at onboarding), patience for walis, a reason when ending, a glow for the interested person, guidance at each step, sound and pop-up notifications. Chose on a card: the interested person glows, by name, in the app (D-65). Built script 08 (`explore_people`, `parting_words`, `end_conversation_kindly`, `parting`, `my_notices` with "ended"), the parting sheet and banner, the glow, back arrows, new guide lines, and the Android channel (D-65 to D-67). Tests: unit 56, database 131 in the 08 chain, browser and two-phone pass | Owner: run script 08, redeploy the push function, build 0.8.5, test. Claude: v0.9 Admin screen |
| 10 Dec 2026 | Keep data across updates and accounts; 0.8.6 | Owner: an Actions APK will not install over the old app, uninstalling deletes all progress, and several accounts should be kept on one phone. Found that builds 3 and 4 were signed with random keys (certificate `5426d9b0…`, not `d0b031ad…`). Fixed the signing (D-68; a test build on the branch passed the new certificate check). Built script 09 (`backups`, `save_backup`, `my_backup`, `forget_backup`), `www/js/backup.js`, per-account boxes in `vault.js` with migration from 0.8.5, the "Who is using the app?" screen and "Switch account" (D-69, D-70). Tests: unit 65 (9 new), database 12 new checks for 09, browser path test with backup, restore and switching | Owner: merge, run script 09, build the APK, uninstall once more (last time), install, sign in |
| 11 Dec 2026 | Wali home redesign and change password; 0.8.7 | Owner: the wali UI is dull; when the son or daughter asks or takes it to the families it should glow in the centre; add tabs for events, invitation code (swipe up for new requests), notices or chat receipts, and settings (switch account, change password). Built `screens/wali.js` (four tabs, spotlight), `wali-events.js`, `password.js`, `vault.rekey`, `server.changePassword` (D-71, D-72). No SQL change. Tests: unit 71 (6 new), two-phone walk with the spotlight, Notices, Settings and a password change | Owner: merge, build the APK with Actions, install over the old app, and walk the wali phone |
| 11 Dec 2026 | Messenger tab and Explore switch during a conversation; 0.8.8 | Owner: during the conversation the Explore tab should be a messenger icon with an unread count that opens the chat, and "appear in Explore" must not be offered until the conversation ends. Built `openChatId`, `unreadCount`, `markRead` in `live.js`, the Chat tab in `app.js`, the paused row in Me (D-73). No SQL change: the server already refused it. Tests: unit 73 (2 new), two-phone walk with the tab, the count, one-tap open and the server refusal | Owner: merge after PR 15, build the APK, and try it during a conversation |
