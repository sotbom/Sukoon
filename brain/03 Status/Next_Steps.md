---
title: Next Steps and Roadmap to v1.0
type: status
baseline: v0.7.0
updated: 2026-12-31
---

# Next Steps

## 0. Do first (before more building)

| # | Action | Who | Why |
|---|---|---|---|
| 0.1 | ~~Compare the live folder with the zip~~ **Done 18 Nov. Owner report: identical. Claude did not check.** | – | Baseline confirmed |
| 0.2 | **Done (owner report, 7 Dec): 02 then 03 were run earlier, in order; a read-only check on 7 Dec showed all six markers true (wali_requests, answer_wali_request, paths, discover, interests.withdrawn, profiles_handle_plain).** In Supabase, open the SQL Editor. Run `02_wali_requests.sql` (if not yet run), then `03_paths.sql`. Expected result after 02: "Sukoon step 4 is in place: wali requests are ready." Expected result after 03: "Sukoon step 5 is in place: Explore, interest, the seven lights and “take it further” are ready." If a result says `relation public.wali_requests does not exist`, run 02 first. If any other error appears, stop and send the exact text to Claude. | Owner | Unlocks real testing |
| 0.3 | Two-phone test: follow the procedure in [[Release_Checklist]], section D. | Owner with two helpers (a woman, a man and a wali phone) | Proves v0.7 on the real server. Report the exact words of any error. |
| 0.4 | **Done (owner report, 7 Dec): the app runs on the owner's device and two people could use Explore.** Install the 0.7.0 APK on the test phones. Expected result: the app opens with the welcome screen. Me shows "Sukoon prototype 0.7.0. Working title." | Owner | The APK has never been installed on a device. |
| 0.5 | ~~Put the Supabase scripts under a table of script, step and version~~ **Done 19 Nov.** The table is in [[START_HERE]], [[Database_Documentation]] and [[Glossary]] section 4. | Claude | Avoid order mistakes |

## Roadmap to v1.0

**Definition of v1.0 (confirmed by owner, 18 Nov):** *the build that is ready for a closed pilot of invited people in one city or community, with every item of the blueprint's launch gate satisfied for that size*. It is **not** a public launch. Until v1.0, testing is done with the owner's friends role-playing; real volunteer women are approached **after** v1.0.

**Order change, 7 Dec (D-50):** the real conversation was built first, as **v0.8**, with report and block inside it. The safety items below (except report and block) move to **v0.9**, and the remaining conversation items (final question, transcript, notifications) follow.

### v0.8: "The conversation" (built 7 Dec, Tested, not yet Verified)
1. Real conversation with the seven pinned topics, opened only after both "yes" and both wali conditions; ends if a wali withdraws. **Tested.**
2. Exclusive mode (D-29, D-51). **Tested.**
3. Report and block inside the conversation. **Tested.**
4. Purge of ended conversations after 30 days. **Tested** (the admin runs or schedules it).
5. **Owner:** run script 04 in Supabase, install the 0.8.0 APK on two phones, and walk the conversation (open, write both ways, end; then a second pair: report and block).

### v0.8.1 to v0.8.3: owner's new items (added 8 Dec, D-56)
**v0.8.1 (repacked APK, no new Android code)**
1. Walis see no names: "Your son asks your approval to talk with a potential spouse" (D-53). **Tested** (script 05).
2. Reply to a single message; delete a message for everyone (not only for oneself) (D-57). **Tested** (script 05).
3. When all seven lights are talked through: each person is asked "take this forward to our families?". If both say yes, both walis are told (D-58). **Tested** (script 05).
4. Chat receipt: a person may share their own chat with their own wali. The wali screen does not mention this until something is shared (D-59). **Tested** (script 05).
5. In-app notices: someone is interested (no name, D-54), mutual interest, wali approval, mutual commit, new message, daily review cards (D-60). **Tested** (script 05).
6. **Owner:** merge PRs 6 to 9 in order, run script 05 once, install the 0.8.1 APK on two phones and a wali phone, and walk: reply, delete, the families question, a copy for the wali, and the notices.

**v0.8.2: real photos.** Each person uploads their own photo; demo photos removed; a face shows only when both agree (D-61). **Tested** (script 06). **Owner:** merge PR 10 after PRs 6 to 9, run script 06, install the 0.8.2 APK, add a photo on two phones and reveal.

**v0.8.3: notifications while the app is closed.** Firebase push, built by GitHub Actions (D-55, D-62). A new message shows only "Someone messaged you". **Implemented** (script 07 and the Edge Function are tested here; delivery needs a real phone). **Owner:** follow `docs/PUSH_SETUP.md` steps 5 to 10.

**v0.8.4: fix for a lost sign-in (D-64).** A wali phone could not enter a code. **Implemented**. **Owner:** merge, build the APK with Actions, then re-test the wali code.

**v0.8.5: a way back, kinder endings, a glow, guidance, sound (D-65 to D-67).** **Implemented**. **Owner:** run `supabase/08_interest_and_parting.sql` (step 10), redeploy the `push` function, build the APK, then turn notifications off and on once.

**v0.8.6: keep data across updates and accounts (D-68 to D-70).** **Tested** (script 09, unit and browser tests). **Owner:** merge, run `supabase/09_backup.sql` (step 11), build the APK with Actions, uninstall the old app **one last time** (builds 3 and 4 have a different key), install, sign in. From then on: install each new APK over the old one.

**v0.8.9: repeated message notifications with a count (D-74).** **Tested**. **Owner:** merge, run `supabase/10_push_count.sql` (step 12), redeploy the `push` Edge Function (Edge Functions › push › Code: paste the new `supabase/functions/push/index.ts` › Deploy), build the APK. Then send three messages to a phone with the app closed: it should sound each time and read "(2)", "(3)".

**v0.8.7: the wali's home and change password (D-71, D-72).** **Tested**. No SQL change. **Owner:** merge, build the APK with Actions, install over the old app, then on the wali phone: wait for a request (it glows in the middle), try Notices, swipe up on Invite, and change the password in Settings.

**v0.8.8: the messenger tab (D-73).** **Tested**. No SQL change. **Owner:** merge after 0.8.7, build the APK, then during a conversation: the Explore tab says "Chat" with a red count; one tap opens the chat; Me shows "Explore is paused".

**v0.9.0: the password eye (D-75).** **Tested**. No SQL change. **Owner:** merge, build the APK, install over the old app, then tap the eye on the lock screen.

**v0.9.1: the Admin screen (D-63, D-76, D-77).** **Tested**. **Owner:** merge after 0.9.0, run `supabase/11_admin.sql` (step 13), then in the SQL Editor run `select public.make_admin('SK-XXXX-XXXX');` with your own ID, build the APK, open Me › Admin.

**v0.9.2: delete my account and sign out (D-78).** **Tested**. **Owner:** merge after 0.9.1, run `supabase/12_account.sql` (step 14), build the APK, then try Me › your key › Sign out of this phone, sign in again, and (with a spare test account) Delete my account.

**v0.9.3: unique names and setup steps (D-79).** **Tested**. **Owner:** merge after 0.9.2, run `supabase/13_names_and_steps.sql` (step 15), build the APK; Admin shows "The server has run every setup step".

**v0.9.4: the closed pilot (D-80).** **Tested**. **Owner:** merge after 0.9.3, run `supabase/14_pilot.sql` (step 16), build the APK. Testers already signed up keep their place. For each new tester: Admin › Invites › Make a code, and send it to them yourself.

**v0.9.5: Explore rotation, texts, tests (D-81).** **Tested**. **Owner:** merge after 0.9.4, run `supabase/15_explore_rotation.sql` (step 17), build the APK. Then v0.9 is complete; the next step toward V1.0 is the two-phone test on the real server ([[Release_Checklist]] D) and the owner decisions D-77 to D-81.

**v0.9.6: the owner's answers to D-77 to D-81 (D-82 to D-86).** **Tested**. **Owner:** merge after 0.9.5, run `supabase/16_admins_deletion_stars.sql` (step 18), build the APK. Then try: Admin › People › look up an ID › Make admin; Star someone from their introduction and see "Starred by you" in Explore; with a spare test account, Delete my account, then sign in again and choose "Keep my account". Optional: in Supabase › Integrations › Cron, switch Cron on and run step 18 again, so that deletions happen every night by themselves (otherwise they happen when an admin opens the Admin screen).

**v0.9.7: private chat (D-87).** **Tested** (SQL 17, `tests/e2e.test.mjs`, the two-phone walk with locked messages). **Owner:** merge after 0.9.6 (PR 24), run `supabase/17_private_chat.sql` (step 19), build the APK, install it on **every** test phone (seekers and walis) and open the app once on each, so each sends its key. Old test messages on the server are erased on the first run; the phones keep their own copy. Then send a message, and in Supabase › Table Editor › messages check that `body` starts with `s1.` and cannot be read. An older app is told "Please update Sukoon".

**v0.9.8: the admin console (D-88).** **Tested** (SQL 18, `tests/browser-admin.mjs`, `tests/browser-pilot.mjs`). **Owner:** merge, run `supabase/18_admin_console.sql` (step 20), build the APK, then Me › Admin controls: Overview shows the counts and six weekly graphs; Cases, People (with the no-wali reasons), Admins (add one by ID), Log, Pilot. On a computer browser the tabs become a side bar.

**v0.9.9: admin roles and approvals (D-89).** **Tested** (SQL 19, `tests/browser-admin.mjs`). **Owner:** merge, run `supabase/19_admin_roles.sql` (step 21; you and every admin already there become owners), build the APK. Then Admin controls › Admins: add a helper with a role, or change one; a dependent moderator's proposals wait in Approvals.

**v0.10.0: cases, warnings and suspensions for some days (D-90).** **Tested** (SQL 20, `tests/browser-admin.mjs`). **Owner:** merge, run `supabase/20_cases.sql` (step 22), build the APK. Then Admin controls › Cases: each case shows the reported person and the reporter with their sign-in IDs and records, and Warn and Suspend for each (1, 3, 7, 14, 30 days, or until lifted). A warned person sees "A message from Sukoon" the next time they open the app.

**v0.10.1: messages shared in a report (D-91).** **Tested** (SQL 21, `tests/e2e.test.mjs`, `tests/browser-two-phones.mjs`, `tests/browser-admin.mjs`). **Owner:** merge, run `supabase/21_report_messages.sql` (step 23), build the APK. Then in a test conversation: shield › Report › choose Last 5 or From a point (drag the pointer, or tap a message), send; in Admin controls › Cases press "Read the shared messages".

**v0.10.2: full-screen warning and suspension; a suspension keeps learning open (D-92).** **Tested** (SQL 22, `tests/standing.test.mjs`, `tests/browser-admin.mjs`). **Owner:** merge, run `supabase/22_standing.sql` (step 24; it also lets anyone suspended before sign in again), build the APK. Then with a second test account: Admin controls › Cases or People › Warn: the other phone turns light yellow with the warning in the middle. Suspend for 3 days: it turns red with a countdown, "Continue to learning" goes back to the path, and Explore says "Explore is closed for now". With that app closed, the phone shows the notification instead.

**v0.10.3: quick unlock with a PIN or fingerprint (D-93).** **Tested** (`tests/quick.test.mjs`, `tests/browser-quick.mjs` with a stand-in Keystore; the real Keystore only runs on a phone). **Owner:** merge, build the APK (it adds the Keystore plugin), install, then Me › Signed in as … › Quick unlock with a PIN: type your password, choose 4 digits twice, and try "Also use my fingerprint". Close the app fully and open it: the PIN pad or the fingerprint check opens it. No SQL step.

**v0.10.4: the PIN and notifications are asked for during setup (D-94).** **Tested** (`tests/browser-quick.mjs`). No SQL step. **Owner:** merge, build the APK, install over the old app. Then open the app with your password: "Open Sukoon faster?" appears (choose 4 digits twice), then "Turn on notifications?" (press it, then Allow on Android's question). Me now has its own row "Set a PIN to open Sukoon" (or "Quick unlock is on"). On a new test account, both questions come straight after "Lock my app".

**v0.10.5: the PIN works on the phone and is required (D-95, B-43).** **Tested** (`tests/quick.test.mjs`, `tests/browser-quick.mjs`). No SQL step. **Owner:** merge, build the APK, install over the old app, open it with your password: "Set your PIN" fills the screen; choose 4 digits twice, then "Turn on notifications?". Close the app fully and open it: the PIN pad opens it. On the wali phone: the same screen, then Settings › Change your PIN.

**v0.10.6: a smoother first PIN screen (B-44).** **Tested** in a browser only. No SQL step. **Owner:** merge, build the APK, install, and on a new test account tap the PIN quickly: each tap shows a dot at once, and "Saving your PIN…" shows while it is kept.

**v0.11.0: smart reports: your side, report a picture, report an answer (D-96).** **Tested** (SQL 23, `tests/standing.test.mjs`, `tests/browser-smart-reports.mjs`, `tests/browser-admin.mjs`). **Owner:** merge, run `supabase/23_smart_reports.sql` (step 25), build the APK. Then with two test accounts on a shared path: open a sealed answer › Report this answer; after both reveal faces › Report this picture; in Admin controls › Cases: Read the answer, See the picture, Remove this picture. Warn the other account: its yellow screen has "Give my side" (also in Me › Messages from Sukoon); send a side with a tagged message, then in Cases › Sides waiting: Read the tagged message, Withdraw the warning. Suspend it for 3 days: the red screen has "Give my side"; then Lift the suspension from the side.
**v0.11.1: stronger new passwords and storage limits before the pilot (D-97).** **Tested** (`tests/password-rules.test.mjs`, `supabase/tests/24_storage_limits.test.sql`). **Owner:** merge, run `supabase/24_storage_limits.sql` (step 26, after step 25), build the APK. Then try to make a new account with the password `pakistan123`: it is refused. **Next (item 4 of the security review):** Cloudflare Turnstile on sign-up and sign-in. The owner creates a free Turnstile widget and turns on CAPTCHA protection in Supabase; Claude then adds the check to the app.

**v0.12.1: a bot check only when an account is created (D-99).** **Tested** in a browser with a stand-in for Cloudflare; the real check needs a phone. **Owner:** follow `docs/SIGNUP_CHECK_SETUP.md`: add the secret `TURNSTILE_SECRET`, deploy the Edge Function `signup` with Verify JWT off, merge, build the APK, install on every test phone, create one new test account, and only then switch off "Allow new users to sign up" in Supabase. No SQL step.

**v0.12.2: plain-English Hudaybiyyah story; new lessons on jahez and caste (D-100).** **Tested.** **Owner:** merge, build the APK, read Aaina 3, Niyyah › Caste and Ghar › Jahez; field-test again with a basic English reader. Scholars to check the new passages and the caste wording. A person who already finished Niyyah must do the caste lesson before Explore opens again. **Later:** Urdu for the whole app; more local issues (watta satta, wedding costs, inheritance, cousin marriage, remarriage).
**v0.12.3: no screenshots of private screens; no Android backup of app data (D-101).** **Tested** (unit) and the Android build on GitHub. No SQL step. **Owner:** merge, build the APK, install. Then try a screenshot in a conversation (it should be black or refused) and on a lesson (it should work as before). Open Recent apps while in a conversation: the Sukoon card should be blank.

**v0.13.0: Explore step by step with the seven lights (D-102).** **Tested** (`supabase/tests/25_light_steps.test.sql`, `tests/light-steps.test.mjs`, `tests/browser-light-steps.mjs`). **Owner:** merge, run `supabase/25_light_steps.sql` (step 27, after step 26), build the APK and install it on **every** test phone (an older app does not tell the server its lights, so its person disappears from Explore until it is updated). Then: (1) a new account with light 1 sees Explore and can star, but cannot send interest; (2) at light 3 "Visible in Explore" appears; (3) from an account with all seven, send interest to the light-3 account; answer it there: both see "waiting"; (4) finish the lessons on the light-3 account: the shared path opens. In Admin › People, look up a tester's ID and press Make tester: they see "Unlock everything" in Me. **Confirm Claude's readings in D-102** (who may withdraw; light 3 = Guftagu). If you ever run 03, 08, 15, 16 or 23 again, run 25 again after it.
**v0.13.1: the shared photo works like a profile photo (D-103).** **Tested** (`supabase/tests/26_photo_profile.test.sql`, `tests/browser-two-phones.mjs`, `tests/browser-smart-reports.mjs`). **Owner:** merge, run `supabase/26_photo_profile.sql` in the SQL Editor (step 28, after step 27). Expected result: "Sukoon step 28 is in place: the shared photo is a profile photo in the conversation." Build the APK and install it on two phones. Then: after the seven lights, each phone is asked once about the photo; in the conversation, turn on "Share photos" on both phones; each sees the other's face at the top and can tap it; turn it off on one phone and both faces disappear.

**Database changes through GitHub (D-105).** **Tested** (local database, `supabase/tests/migrations_baseline.test.sql`). Steps 28 and 29 are now migrations: **do not paste `26_photo_profile.sql` or `27_learners.sql` any more** (they moved). **Owner (21 Dec):** step 28 was already there; PR 44 merged but step 29 did not arrive, so `supabase/config.toml` was added (D-106). The integration had not been switched on until after PR 45 (D-107); merge the next pull request, then check that step 29 appears. From now on every database change arrives as a migration file in a pull request.

**v0.14.0: two paths, learning only or the matrimonial service (D-104).** **Tested** (`supabase/tests/27_learners.test.sql`, `tests/learners.test.mjs`, `tests/browser-learners.mjs`). **Owner:** merge, run `supabase/27_learners.sql` in the SQL Editor (step 29, after step 28). Expected result: "Sukoon step 29 is in place: people can come only to learn." Build the APK and install it. Then: erase or use a new phone, choose "I am here to learn" › "I am married": the path starts with Tajdeed and has no Explore tab; in Me › Why you are here, change path; as an unmarried learner, press Start looking for a match. **Next:** edit the outline of lights 4 to 7 in the plan doc (https://claude.ai/artifact/E15HBPwthTGjDtSv4gPrGY), then Claude writes one light per version (0.14.1 to 0.14.4). Confirm Claude's choices listed in D-104. **Later:** count learners in the admin overview; review reminders for learners; maybe lessons for walis.

**v0.14.1: the married path complete; learners give woman or man; learner totals (D-108).** **Tested** (`supabase/tests/28_learner_gender.test.sql`, `tests/learners.test.mjs`, `tests/browser-learners.mjs`, `tests/browser-lessons.mjs`). **Owner:** merge; Supabase runs step 30 by itself (`supabase/migrations/20261221090000_step_30_learner_gender_and_counts.sql`). Check: `select step from public.schema_steps order by step desc limit 1;` shows 30. Build the APK and install. Then: as a married learner, read Huqooq to Tarbiyat; as an admin, open Admin › Overview and scroll to Learners. **Scholars:** check the 13 new passages (An-Nisa 4:4, Ash-Shura 42:38, Al-Isra 17:23, At-Tahrim 66:6; Bukhari 13, 55, 56, 893, 5997; Muslim 1437, 1469; Abu Dawud 2578; Tirmidhi 1919) and the closeness lesson (Qurbat 3).

**v0.15.0: updates inside the app, with patch notes (D-109).** **Tested** (`supabase/tests/31_app_updates.test.sql`, `tests/update.test.mjs`, `tests/browser-update.mjs`). **Owner, before merging:** follow `docs/APP_UPDATES.md` steps 1 to 4 (make a token; deploy the Edge Function `release` with Verify JWT off; add the secret `RELEASE_TOKEN` in Supabase and `SUKOON_RELEASE_TOKEN` in GitHub). Then merge: Supabase runs step 31, and the workflow "Publish an app update" builds and publishes 0.15.0 by itself. Install 0.15.0 by hand **one last time** on each phone (Releases › Latest demo build). From then on, each version with a `release-notes/<version>.md` reaches phones by itself. **Before the Play Store:** remove the APK path (Play forbids it).

**v0.16.0: how the rishta went, after the families met (D-111).** **Tested** (`supabase/tests/33_rishta_outcome.test.sql`, `tests/rishta.test.mjs`, `tests/browser-rishta.mjs`). **Owner:** merge; Supabase runs step 33 by itself and the update reaches phones by itself. Then with two test accounts in a conversation that reached the families: "Tell Sukoon how it went" shows; say married on both phones (both move to the married path), or "It did not work out" on one. **Owner to confirm** Claude's choices in D-111 (married needs both; one person can end it; four reasons or none; walis not told; asks after 7 days). To ask sooner while testing: `update public.rishta_settings set ask_after_days = 0;` in the SQL Editor.

**v0.16.1: Quran.com style Arabic (D-112).** **Tested** (`tests/arabic.test.mjs`, browser lessons walk). No database change. **Owner:** merge; the update reaches phones by itself. Then open Niyyah 1 (Ar-Rum 30:21) and Niyyah › Four reasons people marry (a hadith), and look at the Urdu names on the journey. Scholars still have to check every passage (V-05).
**v0.16.2: words refined in every lesson and on the screens (D-113).** **Tested** (unit tests and browser walks). **Owner:** read the lessons on a phone. (Decided 27 Dec: nobody is asked to accept the privacy text again.) Scholars still have to check the lessons.
**v0.17.0: design polish (D-114).** **Tested** (`tests/design.test.mjs`, `tests/browser-design.mjs`, and every other browser walk except `browser-quick`, V-11). No SQL step, no new APK. **Owner:** merge; the phone offers the update by itself. Then look at: the sunrise at the foot of a lesson, going back from a screen, pulling a sheet down by its handle, the ring in Explore, and Me.
**v0.18.0: report and block before a conversation, and a help page (D-115).** **Tested** (`supabase/tests/34_report_block_explore.test.sql`, `tests/browser-safety.mjs`). **Owner:** merge after 0.16.1, 0.16.2 and 0.17.0 (a phone never goes back to a lower number); Supabase runs step 34 by itself. Then with two test accounts: open the other person in Explore, tap the shield, report and block; both are gone for each other, and Admin › Cases shows the card. **Call each helpline number once before real testers join** (Me › If you need help). This is the first piece of the owner's pick of 27 Dec, "All four groups, in order": https://claude.ai/artifact/8Tt13v4TnhU4gxV7LiyuSV

**v0.19.0: one family number each (D-116).** **Tested** (`supabase/tests/35_family_numbers.test.sql`, `tests/browser-family-numbers.mjs`). **Owner:** merge after 0.18.0; Supabase runs step 35 by itself. Then with two test accounts that both said yes to their families: each gives a number in the conversation; both open together.

**v0.20.0: the living sky (D-117).** **Tested** (`tests/sky.test.mjs` and the browser walks). No SQL step, no new APK. **Owner:** merge after 0.19.0. On a phone, open the app at different hours; check that the clock at the top of the screen stays readable at night, and tap the sun or moon on the path to keep one time of day.
**v0.21.0: Settings like Struct (D-118).** **Tested** (`tests/browser-settings.mjs` and every other browser walk). No SQL step, no new APK. **Owner:** merge; the phone offers the update by itself. Then tap the gear on Me, open each part, and go back with the phone's own back button.
**v0.21.1: pink or blue for a woman or a man (D-119).** **Tested** (`tests/browser-stars.mjs`, `tests/browser-two-phones.mjs`). No SQL step, no new APK. **Owner:** on two phones, one woman and one man, open Explore and a conversation and check the colours. The mark on the profile card in Me comes with 0.22.0.
**v0.21.3: swiping in lessons (D-122).** **Tested** (`tests/browser-lesson-swipe.mjs`, with real touches in a phone-sized browser). No SQL step, no new APK. **Owner:** in a lesson, swipe right to go back and left to go forward; swipe left on the newest card and on a note, and look at the glow; then try the phone's own back gesture from the edge of the screen.
**v0.22.0: Me about you, the inbox, three photos (D-120).** **Tested** (`supabase/tests/36_three_photos.test.sql`, `tests/browser-me.mjs`, `tests/browser-photos.mjs`). Supabase runs step 36 by itself on merge; no new APK. **Owner:** open Me, tap the camera and add three photos, watch the picture turn; with a test account that has all seven lights and no photos, send interest and see the app ask.

**Backlog (owner idea, 31 Dec, not for now):** a verified person: one photo taken inside the app with a liveness check, compared on the phone with the other photos (see also the research on unique people).
**v0.22.1: a page for each light (D-123).** **Tested** (`tests/browser-light.mjs`). No SQL step, no new APK. **Owner:** on the path, scroll down and tap a lit lantern, repeat a lesson, and check that you come back to that lesson.
**v0.23.0: the ring of lights comes alive (D-121).** **Tested** (`tests/light-string.test.mjs`, `tests/browser-rest.mjs`). No SQL step, no new APK. **Owner:** in Explore, stop on a card for a second, then hold another with your thumb; check that the movement is smooth on your phone. **Open question:** the "musts" ticked in the lessons are not on the card, so a card shows only what the person wrote under "What matters most to me".
**v0.23.1: shorter top of Explore (D-124).** **Tested** (`tests/browser-rest.mjs`). No SQL step, no new APK. **Owner:** hold a card in Explore and check that all of it can be seen.

**CNIC training tool (D-130, `docs/CARD_TRAINING.md`).** **Owner:** run it on Windows, first with made-up cards, then with about 30 originals and 30 copies from people who agreed, and send only `model/result.txt`. **Then:** put the model in the app, downloaded only when a card is checked.

**CNIC check, trial in the app (0.25.4, D-125 to D-129).** The owner read a real CNIC with 0.24.0 (2 Jan). 0.25.0 adds the signs of an original card, **Tested** on made-up cards only. The owner's original was not accepted by 0.25.0 and the torch stayed on (V-16); 0.25.1 repairs the torch and refuses nobody for now. **Owner:** in Settings › Prototype controls › Check my card, try the original, then a colour copy of it, and send "Copy numbers" for both. **Then Claude:** set the limits, then the server part. See `docs/CARD_CHECK.md`.

**v0.12.0: the seven lights revised, with story and passage pages (D-98).** **Tested** (`tests/lessons.test.mjs`, `tests/browser-lessons.mjs`). **Owner:** merge, build the APK, and read through the lessons (Me › prototype controls › unlock all helps). Then have scholars check every Arabic passage, translation and reference, and the seerah stories. No SQL step. **Later task:** tags for scholars and speakers on the profile (needs a database change).

**Backlog (owner idea, 12 Dec, not for now):** show in Explore only people whose non-negotiables are the same or similar to mine, so each person's Explore fits them (D-86). Needs a clear list of which answers count as non-negotiable, and the owner's yes on how strict "similar" is.

**v0.9 continued with the Admin screen inside the app (D-63, re-confirmed D-76):** reports, no-wali reasons, ban and unban, all checked by the database.

### v0.9: "Safe enough for family testers" (was v0.8)
1. Self-service **delete my account**; **sign out**; hide card when erasing; fix the forgotten-password orphan (B-02, B-03). **[you decide]** Suggested expected result for delete: after the person confirms, the system deletes the row in `auth.users`, the dependent rows go by cascade (see [[Database_Documentation]] section 2), and the person cannot sign in again.
2. **Report and block**; simple **admin view** (reports, no-wali reasons, ban) (B-01, B-13).
3. **Unique names** (B-05); **schema version table** (B-22).
4. Full **consent and 18+ screen**, short privacy statement in plain language (B-06).
5. **Invite codes for the pilot** (admit only invited people) (B-06, B-07).
6. Decide and apply the **wali-policy** (B-04) and store pledge acknowledgement (B-12).
7. Fix stale texts (B-30, B-31); put tests for scripts 01/02 into `supabase/tests`; run all tests on the real Supabase by hand.
8. Add `discover()` rotation/pagination (B-20).

### Later conversation items (were v0.9)
1. Real two-person **conversation** with the seven pinned topics, enforced by the database: only after both "yes" **and** both wali conditions; either wali withdrawing closes it.
2. **Notifications/live updates** (Realtime or push) (B-21).
3. **Transcript sharing** with informed consent of both; wali sees nothing else.
4. **Final question** and "both walis informed" for real people.
5. **Exclusive mode** (owner requirement, 18 Nov, D-29): when the real conversation starts (after both wali conditions are met), both people leave Explore, cannot reach anyone else, and are marked busy. Enforced in the database. Details pending: other open paths, busy marker, lapse, re-appearing (follow-up questions below).
6. Decide **encryption for the conversation** (E2EE now or later; blueprint Phase 3) and **retention** (default: purge closed-path answers after 30 days).

**Scope change, 7 Dec (D-46):** V1.0 = v0.8 plus v0.9. The v0.10 and v0.11 items below move to 1.x releases after V1.0.

### v0.10: "Faces and language" (now 1.x)
1. ~~Real photos with mutual consent~~ Built in 0.8.2 (D-61). Still to do: access expiry and reporting a photo, per blueprint §8.3.
2. **Urdu** for the whole UI (the content is two data files plus screens).
3. Replace demo portraits and the placeholder name if a final brand is chosen.
4. Accessibility pass (screen reader, contrast).

### v0.11: "Trust" (now 1.x)
1. **Content review** by a scholar and a marriage counsellor; **fiqh review** of the no-wali route.
2. **Identity route** (CNIC/NADRA or alternative), once the owner shares direction and the research in [[Learning_and_Research]] is done.
3. **Independent security review** (accounts, privacy permissions, device vault, conversation).
4. **Lawyer**: privacy policy, terms, retention, Pakistani law.
5. **Moderation plan** with named people.
6. Private release signing key; Play closed testing (adult-only listing).

### v1.0: "Closed pilot launch"
All blueprint launch-gate items true for the pilot size; owner's go decision; Release checklist passed ([[Release_Checklist]]).

## Owner answers (18 Nov 2026)

| # | Question | Owner's answer |
|---|---|---|
| 1 | Upgrade for computer access? Live folder identical to the zip? | Will upgrade to Pro soon. **Live folder identical to v0.7.0; nothing changed** |
| 2 | Has the GitHub APK pipeline run? | A GitHub repo exists; **v0.3.0 was built with it and worked**. Since 0.4 Claude's repacked debug APKs are used; **no GitHub Actions until v1.0.0**; **APK only until v1.0.0**; an iOS pipeline is for later |
| 3 | v1.0 = closed pilot, invited people, one city? | **Yes** |
| 4 | Own-wali loophole acceptable in the pilot? | **Acceptable but not preferred; to be solved later** |
| 5 | After a path is closed, can the two people appear to each other again? | **No, never see each other in Explore again** (current behaviour stays) |
| 6 | Exclusive step? | **Yes**, and stronger than proposed: once the conversation has started (after the walis are involved), neither person appears in Explore nor can reach anyone else; they are marked busy |
| 7 (admin) | Who is the admin? | **Not answered.** Default stands: only the owner, via the Supabase dashboard |
| 8 | Two women to test first? | Cannot get real women now; **friends will make accounts and pretend** until v1.0; real women volunteer **after** v1.0 |

## Follow-up questions raised by these answers (none block v0.8)

1. ~~**Exclusive mode, other open paths:**~~ **Decided 7 Dec (D-51): paused, not closed.** when two people start their conversation, what happens to their other open paths (interests sent, paths in the seven lights)? Options: (a) close them politely, (b) put them on hold and restore them if the conversation ends, (c) leave them but block any new step. *(Suggested: (b) hold, so that no one is left without an answer because of another person's choice. The blueprint also warns not to leave anyone hanging.)*
2. ~~**"Busy" marker:**~~ **Decided 7 Dec (D-51): hidden only, shown to nobody.** is it only hidden from Explore, or shown to others as "busy"? *(Suggested: hidden only. Showing "busy" tells others that someone exists and is taken, which leaks information.)*
3. **Releasing exclusivity:** either person can end it at any time (blueprint: no veto). If one person goes silent, should it **lapse automatically after N days**, so that no one is kept in exclusive mode against their wish? *(Suggested: a gentle reminder at 14 days and release at 30 days unless both confirm.)*
4. **After exclusivity ends**, are both people visible again automatically, or must each switch "Visible" on again? *(Suggested: not visible until each switches it on; blueprint §8.2.)*
5. **Admin:** confirm "only the owner, through the Supabase dashboard, for now". The owner did not answer on 18 Nov. **The default stands.**
6. Because testers will be **friends pretending**, do they need to know that the owner may read the pilot data? *(Suggested: yes, tell them. The app already says that the server holds shared answers.)*

## Remaining open questions from the earlier list

Answer one by one. Each line gives the suggested default, where one was suggested. The word "default" means: Claude will build it this way unless the owner says otherwise.

1. **Unique names.** Should two people be unable to choose the same name? Default: yes.
2. **Forgotten-password recovery code.** Should the app give each person a recovery code at sign-up? Default: yes.
3. **Retention.** How long does the server keep data? Default: purge the answers of a closed path after 30 days. Delete an account at once when the person asks.
4. **Server can read cards and shared answers in the pilot.** Does the owner accept this for the pilot? Default: yes. (Source: [[Database_Documentation]] section 7.)
5. **Scholar and counsellor reviewers.** Who reviews the lessons, and when? No default.
6. **CNIC direction.** What does the owner want for identity verification? No default. This is the blocker of the Blocked row in [[Feature_Tracker]].
7. **Final name.** "Sukoon" is a working title. No default.
8. **Urdu.** Which screens first, and when? No default (planned for v0.10).
9. **Budget.** What monthly cost can the pilot carry? No default. Claude's figure for a paid Supabase plan (about US$25 a month) is an **Assumption** from third-party pages on 13 Nov. Read the official pricing page before you decide.

## Open owner decisions added on 19 Nov

10. ~~**Who builds the APK?**~~ **Decided 7 Dec: option B, the script is in `tools/apk/` (D-49).** `repack.py` is not in the project folder. It exists only in Claude's workspace. Option A: the owner asks Claude each time. Option B: add the script to the project. See [[Release_Checklist]] A4.
11. **Review rule.** [[Technical_Writing_Standard]] now says Claude asks for approval before substantial documentation changes. Confirm this rule.
