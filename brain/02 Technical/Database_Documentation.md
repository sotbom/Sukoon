---
title: Database Documentation
type: technical
baseline: v0.7.0
source: supabase/01_foundation.sql, 02_wali_requests.sql, 03_paths.sql (read in full)
updated: 2026-12-21
---

# Database Documentation

The database is **Supabase Postgres**. Steps 1 to 27 were made by the numbered scripts `01_foundation.sql` to `25_light_steps.sql`, which the owner pasted into Supabase → SQL Editor, in order. **From step 28 (21 Dec, D-105) every change is a migration** in `supabase/migrations/`: Supabase's GitHub integration runs each new file once, in name order, when its pull request is merged into `main`, and records it in `supabase_migrations.schema_migrations`. The first migration is a **baseline** that changes nothing and only checks that step 27 is there. `supabase/config.toml` holds only `project_id` (D-106: the integration needs it to find the project); it declares no functions or buckets, so the integration does not deploy Edge Functions. There is no rollback; each script and migration is written to be **safe to run twice** (`if not exists`, `create or replace`, `drop … if exists`). Owner guide: `docs/MIGRATIONS.md`.

Source: owner report, 15 Nov: the owner ran script 01. Unknown: scripts 02 and 03 have **not yet been confirmed run** on the real project. Source: automated test: all three scripts were tested on a local PostgreSQL 16 only.

## 1. Migration order

| Script | Adds | Needs |
|---|---|---|
| `01_foundation.sql` | `profiles`, `wali_links`, RLS, `accept_wali_invite()` | Supabase Auth |
| `02_wali_requests.sql` | `wali_requests`, `my_wards()`, `answer_wali_request()` | 01 |
| `03_paths.sql` | `profiles.visible`, `interests`, `paths`, `light_answers`, `path_choices`, `no_wali_declarations`, `path_waivers`, 12 functions, 3 constraints | 01 and 02 |
| `04_conversation.sql` | `conversations`, `messages`, `topic_marks`, `blocks`, `reports`; triggers for exclusive mode and for ending a conversation when its path closes; 8 functions for the app, `purge_ended_conversations()` for the admin | 01, 02 and 03. **If 03 is run again, run 04 again after it** |
| `05_family_notices.sql` | v0.8.1, part 1: `my_wards()` returns relation and gender instead of the chosen name; trigger `wali_requests_no_name` stores "a potential spouse" in every request and cleans old rows (D-53). Reply and delete for everyone: `messages.reply_to`, `messages.deleted_at`, constraint `messages_body_or_deleted`; functions `send_chat()`, `delete_message()`, `chat_since()` (D-57). The families question: `conversations.families_at`, table `family_choices`; functions `choose_family()`, `ward_news()` (for a wali); `chat_since()` also returns `family` (D-58). A copy for one's own wali: table `chat_receipts`; functions `share_receipt()`, `unshare_receipt()`, `my_receipts()` (for a wali); `chat_since()` also returns `receipt` (D-59). Notices: `my_notices()` (D-60), worked out from existing tables. Functions of 04 are not changed | 01 to 04. **If 04 is run again, run 05 again after it** |
| `06_photos.sql` | `photos` (one JPEG per person, as text), `photo_reveals`; functions `set_my_photo()`, `clear_my_photo()`, `my_photo()`, `photo_state()`, `reveal_photo()` (D-61) | 01 to 05 |
| `07_push.sql` | `push_tokens`, `push_outbox`; `save_push_token()`, `forget_push_token()`; triggers on interests, paths, path_choices, wali_requests, conversations and messages fill the outbox; `push_claim()` and `push_drop_token()` for the Edge Function `push` (service role only) (D-62) | 01 to 06; then deploy `supabase/functions/push` and add the webhook (docs/PUSH_SETUP.md) |
| `08_interest_and_parting.sql` | `explore_people()` (Explore with `admires`: interested in me and not answered, listed first); `parting_words`; `end_conversation_kindly(path, reason, share)`; `parting(path)`; `my_notices()` again with "ended" (D-65, D-66) | 01 to 07; run again after any rerun of 05 |
| `09_backup.sql` | `backups` (one locked copy per account: salt, rounds, iv, ciphertext; the server cannot read it); `save_backup()`, `my_backup()`, `forget_backup()`; only base64 accepted, at most about 3 MB; deleted with the account (D-69) | 01 to 08 |
| `10_push_count.sql` | `push_seen` (when each person last opened the app); `push_seen()`; replaces `_push()` (no 2-minute wait for messages) and `push_claim()` (adds the count: "Someone messaged you (2)"). D-74 |
| `11_admin.sql` | `admins`, `admin_log`; `reports.resolved_at/resolved_by/resolution`; `profiles.banned_at/ban_reason`; `make_admin()` and `remove_admin()` (SQL Editor only); `am_i_admin()`; `admin_overview()`, `admin_reports()`, `admin_resolve_report()`, `admin_no_wali()`, `admin_person()`, `admin_banned()`, `admin_ban()`, `admin_unban()`, `admin_actions()`, each checks `admins` first; triggers refuse interest, messages and Explore for a suspended person; a suspension sets `auth.users.banned_until` so Supabase refuses sign-in (D-63, D-76, D-77) | 01 to 10 |
| `12_account.sql` | `delete_my_account()`: withdraws interest, closes open paths, removes the person as anyone's wali, then deletes the `auth.users` row so everything of theirs goes by cascade (B-02) | 01 to 11 |
| `13_names_and_steps.sql` | unique index `profiles_handle_unique` on `lower(handle)` (earlier duplicates get " (2)" until the app picks a new name); `name_free()`; `schema_steps` and `setup_steps()` (B-05, B-22). Script 03 now stops with a clear message if 02 has not run | 01 to 12 |
| `14_pilot.sql` | `pilot_settings` (invite_only), `invites`, `pilot_members` (seekers already there on the first run are admitted), `consents`; `no_wali_declarations.pledged_at`; `pilot_status()`, `redeem_invite()`, `accept_terms()`; `declare_no_wali(category, reason, pledged)` replaces the two-argument one; trigger `profiles_visible_pilot` (promises, and an admission while invite-only); `admin_invites()`, `admin_create_invite()`, `admin_revoke_invite()`, `admin_set_invite_only()`; `admin_no_wali()` adds `pledged_at` (B-06, B-07, B-12). The test harness turns invite_only off for the older walks | 01 to 13 |
| `15_explore_rotation.sql` | replaces `explore_people()`: still 60 at most and admirers first; then the people I am interested in; then a shuffle seeded by viewer, person and the date in Pakistan (B-20) | 01 to 14 |
| `16_admins_deletion_stars.sql` | `admin_add_admin(sign_in)` (an admin adds an admin; logged `add_admin`); `profiles.delete_after`; `delete_my_account()` now closes everything at once and sets `delete_after` = now + 14 days; `my_deletion()`, `keep_my_account()`; triggers refuse Explore and interest while waiting; `purge_due()` deletes accounts 14 days after asking or 30 days after an unlifted suspension (logs `purge_suspended`), scheduled nightly with pg_cron where available; `admin_banned()` adds `purge_at`; table `stars` (no direct access), `star_person(id, on)`, `my_stars()`; `explore_people()` order: interested, starred, admires, daily shuffle (D-82 to D-86) |
| `17_private_chat.sql` | Private chat (D-87). `chat_keys` (each account's public key only; `set_chat_key(pub, replace)`, `my_chat_key()`, `chat_peer_key(path)`, `my_wali_key()`); `messages.sealed` and `messages.frank` (HMAC fingerprint for reports); constraint `messages_body_or_deleted` allows locked bodies up to 12,000 characters; `send_sealed()` (calls `send_chat()`, so every rule of 04, 05 and 11 still applies); `chat_since()` also returns `sealed`; `sealed_copies` with `share_sealed_copy()` and `my_sealed_copies()` (the copy for a wali, locked for the wali's key); `chat_settings.sealed_only` with trigger `messages_sealed` (plain messages refused) and trigger `chat_receipts_sealed` (old server-side copies refused). **First run only:** erases every message that is not locked, and every old `chat_receipts` row | 01 to 16 |
| `18_admin_console.sql` | The admin console (D-88): `admin_stats(weeks)` (per week, Pakistan time: new seekers, new walis, mutual introductions, conversations opened, reports made and dealt with; how conversations ended; average days to deal with a report; the oldest open report; counts only) and `admin_list()` (the admins, with sign-in ID and since when). Both check `_admin()` | 01 to 17 |
| `19_admin_roles.sql` | Admin roles (D-89): `admins.role` (owner, moderator = independent, dependent, viewer; admins already there become owners; `make_admin()` makes an owner; an admin added in the app starts as a viewer unless a role is chosen); `admin_log.proposed_by` and new actions (set_role, remove_admin, propose, approve, decline); table `admin_proposals`. Triggers enforce the roles for every admin function of 11, 14, 16 unchanged: `admin_log_roles` (viewer never; dependent only through an approval; managing admins owner only), `invites_roles`, `pilot_settings_roles`, `admins_new_role`. Functions `admin_me()`, `admin_add_admin_as()`, `admin_set_role()`, `admin_remove()` (always one owner left), `admin_propose()`, `admin_proposals_list()`, `admin_decide()` (owner or independent moderator, never the proposer; the action runs in the approver's name); `admin_list()` and `admin_actions()` also return roles and proposers | 01 to 18 |
| `20_cases.sql` | Cases and warnings (D-90): `profiles.banned_until` (end of a suspension for some days; empty = until lifted) with trigger `profiles_ban_until` (a new or lifted suspension clears an old end date); `_banned()` and `_who()` now time-aware; `admin_suspend(user, reason, days)` (1 to 365, or null; calls `admin_ban()` and sets `auth.users.banned_until` to the same day); table `warnings` with `admin_warn(user, message, report)`, `my_warnings()`, `seen_warning(id)`; push kind `warning` ("You have a message from Sukoon"); `_history(user)`; `admin_reports()` returns both people's history and the warnings in each case; `admin_person()` returns warnings; `admin_overview()` and `admin_banned()` count only running suspensions; `purge_due()` first ends suspensions whose days are over (log action `suspension_ended`), then deletes only suspensions until lifted after 30 days; proposals may be `warn` or `suspend` | 01 to 19 |
| `21_report_messages.sql` | Messages shared in a report (D-91): table `report_messages` (a readable copy of each shared message, kept with the report); `reports.shared_count`, `reports.shared_erased_at`; `_frank(fk, text)` (HMAC-SHA256 with pgcrypto, found in whatever schema holds it, `extensions` on Supabase); `report_with_messages(path, category, note, messages)` (calls `report_person()`, then proves each message against `messages.frank`; refuses a changed, unstamped, deleted or foreign message; at most 100); `admin_report_messages(report)` (logged as `read_messages`; a viewer is refused by `_guard_admin_log`, redefined); `admin_reports()` also gives `shared`, `shared_erase_at`; `purge_due()` first erases shared messages 90 days after a case is closed | 01 to 20 |
| `22_standing.sql` | A suspension keeps learning open (D-92): `admin_ban` (redefined: no `auth.users.banned_until`; sends a 'suspended' notification) and `admin_suspend` (redefined: no sign-in ban); clears `auth.users.banned_until` for everyone; `my_standing()` (suspended, since, until, deleted_after; never the reason or the admin); push kind 'suspended'; `push_text` words: warning "You got a warning", suspended "Your account is suspended temporarily". The guards of step 13 (no interest, messages or Explore while suspended) stay | 01 to 21 |
| `23_smart_reports.sql` | Smart reports (D-96): `reports.subject` (conversation, photo, answer), `reports.light`, `reports.evidence` (the copied picture or answer), `reports.evidence_erased_at`, four new categories (not_them, indecent, off_question, beyond_question); `warnings.kind` ('warning' or 'note') and `warnings.withdrawn_at`; tables `appeals` (one per warning, one per suspension, keyed by `profiles.banned_at`) and `appeal_messages` (tagged messages, `proven` true or false); `report_photo(path, category, note)`, `report_answer(path, light, category, note, end)`, `send_appeal(warning or null, body, messages)`; admin: `admin_appeals`, `admin_appeal_messages` (logged, no viewer), `admin_answer_appeal(appeal, kept/withdrawn/lifted, note)`, `admin_report_evidence` (logged, no viewer), `admin_remove_photo(report, note)`; push kind 'note'; redefines `my_warnings`, `my_standing`, `_history` (only standing warnings count), `admin_reports`, `admin_overview` (open_appeals), `admin_person`, `admin_propose`/`admin_decide` (answer_appeal, remove_photo), `purge_due` (erases sides and copies after 90 days) | 01 to 22 |
| `24_storage_limits.sql` | Storage limits before the pilot (D-97): `_may_store_more(user)` (pilot member, admin, or any seeker once invite_only is off); trigger `backups_size` refuses a locked copy over 1 MB (`_small_backup_cap()`) from anyone else; trigger `photos_pilot` refuses a photo from anyone else. Only the person's own saves are checked (the SQL Editor is not stopped); nothing stored is changed. Does not need 23 | 01 to 22 |
| `25_light_steps.sql` | Explore step by step with the lights (D-102): `profiles.lights` (0 to 7, only goes up, set by `set_my_lights`), `profiles.unlock_all` (counts only for admins and testers), tables `testers` and `light_settings` (`gate`), helpers `_light_gate`, `_may_unlock`, `_lights_of` (7 with the gate off, or for an unlocked admin or tester), `_open_waiting` (opens the shared path of a waiting mutual pair once both count seven); triggers `profiles_lights_insert` (a new row starts at 0, not unlocked, not visible) and `profiles_visible_lights` (visible after light 3); `my_access`, `set_unlock_all`, `admin_set_tester` (logged as 'set_tester'), `admin_lights`, `admin_testers`, `explore_list` (after light 1, visible or not; only people with 3+ lights; with their lights), `explore_people` (same list, older columns), `star_person` (after light 1), `express_interest` (answer after 3, send first after 7; mutual but waiting; push 'waiting'), `my_notices` ('waiting'). Run again after 03, 08, 15, 16 or 23 | 0.13.0 |
| `migrations/20261221000000_baseline_steps_1_to_27.sql` | The baseline (D-105): changes nothing; stops with "step 27 is missing" if 01 to 25 have not run, so nothing after it runs | 01 to 25 |
| `migrations/20261221000100_step_28_photo_profile.sql` (was `26_photo_profile.sql`) | The shared photo as a profile photo (D-103): `reveal_photo` (redefined: saying yes needs all seven lights sealed by both; withdrawing is always allowed; earlier agreements are kept); `photo_brief(path)` (has_mine, mine_agreed, revealed, their_at = when their photo last changed, only while both faces show; never the picture), so the conversation screen checks every 30 seconds without downloading the photo each time | 01 to 25 |
| `migrations/20261221000200_step_29_learners.sql` (was `27_learners.sql`) | People who come only to learn (D-104): `profiles_role_check` now allows `learner`; `become_seeker(gender)` (only a learner, only for themselves, sets the gender, not visible). Every rule between two people already asks for `seeker`, so a learner takes part in none. Marital status is never stored. | 0.14.0 |
| `migrations/20261221090000_step_30_learner_gender_and_counts.sql` | A learner's gender and path, and totals for admins (D-108): `profiles.learn_path` ('single' or 'married', only for a learner; the person may update it), `profiles.was_learner` (set only by `become_seeker`; a trigger refuses it on insert), `become_seeker(gender)` (redefined: keeps a gender already given, clears the path), `admin_learners()` (totals only). | 0.14.1 |
| `step2-check.html` | not a migration: a browser page the owner used to check sign-up and RLS | – |

Each script ends with a one-row success message ("Sukoon step N is in place…"). Script 03 ends with `notify pgrst, 'reload schema'` so the Data API sees new functions at once.

### Script, setup step and app version

Three numbers name the same work. Use the script file name first. Rule: say "script 03". Do not say "step 5" alone.

| Script file | Setup step (text in the success message) | First used in app version |
|---|---|---|
| `01_foundation.sql` | step 1 ("Sukoon step 1 is in place: profiles and wali_links are ready."). Steps 2 and 3 need no SQL. | 0.5 |
| `02_wali_requests.sql` | step 4 ("Sukoon step 4 is in place: wali requests are ready.") | 0.6 |
| `03_paths.sql` | step 5 ("Sukoon step 5 is in place: Explore, interest, the seven lights and “take it further” are ready.") | 0.7 |
| `04_conversation.sql` | step 6 ("Sukoon step 6 is in place: the conversation, block, report and exclusive mode are ready.") | 0.8 |
| `05_family_notices.sql` | step 7 ("Sukoon step 7 is in place: walis see no names; reply, delete for everyone, the families question, a copy for your wali, and notices.") | 0.8.1 (the 0.8.0 app also works with it) |
| `06_photos.sql` | step 8 ("Sukoon step 8 is in place: real photos, shown only when both agree.") | 0.8.2 |
| `07_push.sql` | step 9 ("Sukoon step 9 is in place: notifications while the app is closed are ready to send.") | 0.8.3 |
| `08_interest_and_parting.sql` | step 10 ("Sukoon step 10 is in place: interest glows in Explore, and a parting can carry a reason.") | 0.8.5 |
| `09_backup.sql` | step 11 ("Sukoon step 11 is in place: each person's progress is kept, locked with their password.") | 0.8.6 |
| `10_push_count.sql` | step 12 ("Sukoon step 12 is in place: every message is announced again, with a count.") | 0.8.9 |
| `11_admin.sql` | step 13 ("Sukoon step 13 is in place: the Admin screen is ready. Next: select public.make_admin('SK-XXXX-XXXX'); with your own ID.") | 0.9.1 |
| `12_account.sql` | step 14 ("Sukoon step 14 is in place: people can delete their own account.") | 0.9.2 |
| `13_names_and_steps.sql` | step 15 ("Sukoon step 15 is in place: chosen names are unique, and the server remembers which steps have run.") | 0.9.3 |
| `14_pilot.sql` | step 16 ("Sukoon step 16 is in place: invitation codes, the promises before Explore, and the no-wali pledges.") | 0.9.4 |
| `15_explore_rotation.sql` | step 17 ("Sukoon step 17 is in place: Explore shows a fair, different slice each day.") | 0.9.5 |
| `16_admins_deletion_stars.sql` | step 18 ("Sukoon step 18 is in place: admins can add admins, deletion waits 14 days, long suspensions end in deletion, and people can star.") | 0.9.6 |
| `17_private_chat.sql` | step 19 ("Sukoon step 19 is in place: chats are private. Messages are locked on the phones, and the server cannot read them.") | 0.9.7 |
| `18_admin_console.sql` | step 20 ("Sukoon step 20 is in place: the admin console has its Overview graphs and the list of admins.") | 0.9.8 |
| `19_admin_roles.sql` | step 21 ("Sukoon step 21 is in place: admins have roles (owner, independent moderator, dependent moderator, viewer), and proposals wait for approval.") | 0.9.9 |
| `20_cases.sql` | step 22 ("Sukoon step 22 is in place: admins can warn either person in a case, and suspend for some days or until lifted.") |
| `21_report_messages.sql` | step 23 ("Sukoon step 23 is in place: a report can share chosen messages, proven by their fingerprints.") |
| `22_standing.sql` | step 24 ("Sukoon step 24 is in place: a suspended person can sign in and keep learning; Explore and conversations stay closed to them.") |
| `23_smart_reports.sql` | step 25 ("Sukoon step 25 is in place: people can give their side of a warning or suspension, and report a picture or an answer.") |
| `24_storage_limits.sql` | step 26 ("Sukoon step 26 is in place: only pilot members and admins can store large copies and photos.") |
| `25_light_steps.sql` | step 27 ("Sukoon step 27 is in place: Explore opens step by step with the seven lights (look after 1, appear after 3, send interest after 7).") |
| `migrations/…_step_28_photo_profile.sql` | step 28 ("Sukoon step 28 is in place: the shared photo is a profile photo in the conversation.") | 0.13.1 |
| `migrations/…_step_29_learners.sql` | step 29 ("Sukoon step 29 is in place: people can come only to learn.") | 0.14.0 |
| `migrations/20261221090000_step_30_learner_gender_and_counts.sql` | step 30 ("Sukoon step 30 is in place: learners give woman or man and their path, and admins see the totals.") | 0.14.1 |
| `migrations/20261221120000_step_31_app_updates.sql` | step 31 ("Sukoon step 31 is in place: the app can offer updates with patch notes.") | 0.15.0 |
| `migrations/20261221130000_step_32_app_releases_service_role.sql` | step 32 ("Sukoon step 32 is in place: the release function can record app updates.") | 0.15.0 |
| `migrations/20261221140000_step_33_rishta_outcome.sql` | step 33 ("Sukoon step 33 is in place: after the families meet, each person can tell Sukoon how the rishta went.") | 0.16.0 |
| `migrations/20261227040000_step_34_report_block_explore.sql` | step 34 ("Sukoon step 34 is in place: a person can be reported or blocked from Explore.") | 0.18.0 |
| `migrations/20261227060000_step_35_family_numbers.sql` | step 35 ("Sukoon step 35 is in place: after both choose their families, each can share one family number.") | 0.19.0 |
| `migrations/20261231090000_step_36_three_photos.sql` | step 36 ("Sukoon step 36 is in place: three photos, one main and two from other angles.") | 0.22.0 |

If a result says `relation public.wali_requests does not exist`, script 02 was not run. Run 02 first, then 03.

## 2. Tables and relationships

```mermaid
erDiagram
  auth_users ||--|| profiles : "id"
  profiles ||--o| wali_links : "seeker_id (one wali per seeker)"
  profiles ||--o{ wali_links : "wali_id (a wali may have many wards)"
  wali_links ||--o{ wali_requests : "link_id"
  profiles ||--o{ interests : "from_id / to_id"
  profiles ||--o{ paths : "a_id / b_id"
  paths ||--o{ light_answers : "path_id"
  paths ||--o{ path_choices : "path_id"
  paths ||--o{ path_waivers : "path_id"
  profiles ||--o| no_wali_declarations : "user_id"
```

Deleting a row in `auth.users` **cascades** to `profiles` and from there to every other table (all foreign keys are `on delete cascade`, except `wali_id` and `closed_by`, which become null). This is the only way an account is deleted today (done by the owner in the Supabase dashboard).

### profiles (one row per account)
| Column | Type | Notes |
|---|---|---|
| id | uuid PK → auth.users | |
| role | text | `seeker` or `wali`; cannot be changed after creation (column not grantable for update) |
| handle | text | 3-40 chars; **no `<>&"` backtick, backslash or control characters**; **not unique** |
| gender | text | `woman` or `man` (binary only) |
| card | jsonb | must be a JSON **object**, ≤ 30,000 chars. Contains only what the person switched on: handle, age range, region, narratives, answers (display text), prefs (raw choices) |
| visible | boolean | default false; true = appears in Explore (from step 27 only after light 3) |
| lights | int | 0 to 7, lights lit on the phone, sent by the app (`set_my_lights`); only goes up (step 27) |
| unlock_all | boolean | "Unlock everything" is on; counts only for admins and testers (step 27) |
| created_at, updated_at | timestamptz | |

### wali_links (invitation from a seeker to a wali)
`id`, `seeker_id` (unique index → one wali per seeker), `code` (8-24 chars, unique), `relation` (≤40), `wali_id` (null until accepted), `status` (`invited`/`accepted`), `created_at`, `accepted_at`.

### wali_requests ("may I talk with <name>?")
`id`, `link_id`, `seeker_id`, `wali_id`, `about` (1-80 chars: the chosen name), `ref` (1-40; **for real people it is the path id**), `status` (`pending`/`approved`/`declined`), `created_at`, `answered_at`; unique (`seeker_id`, `ref`).

### interests (secret "I would like to be introduced")
PK (`from_id`, `to_id`), `created_at`, `withdrawn`. A withdrawn row **still counts** toward the daily limit. Nobody can read this table directly.

### paths (one path for each pair of people)
`id`, `a_id` (who was interested first), `b_id`, `status` (`open`/`closed`), `closed_by`, `closed_at`, `created_at`. Unique per unordered pair (`least/greatest`), so one path per pair, ever.

### light_answers
PK (`path_id`, `author_id`, `light`); `light` ∈ niyyah, aaina, guftagu, sulh, ghar, deen, ufuq; `body` 1-1200 chars. **Never updated or deleted by any function.** Stored as readable text.

### path_choices
PK (`path_id`, `user_id`); `further` boolean; one answer each, final.

### no_wali_declarations
PK `user_id`; `category` ∈ none, unsafe, blocking, other; `reason` 10-500 chars. **Only table in 03 with a read policy: own row.** The admin reads it through the Supabase dashboard (service role). The three pledges are checked in the app only and are not stored.

### path_waivers
PK (`path_id`, `user_id`): "I am going on without a wali" on one path. The other side learns only that it exists.

### conversations, messages, topic_marks (script 04)
`conversations`: PK `path_id`; `started_at`, `started_by`, `ended_at`, `ended_by`, `end_reason` ∈ closed, blocked, wali. One per path; it never reopens. `messages`: identity `id` (used for "since" polling), `path_id`, `author_id`, `body` 1-2000 chars, optional `topic` (one of the seven light ids). `topic_marks`: "talked through", per person and topic.

### blocks, reports (script 04)
`blocks`: (`blocker_id`, `blocked_id`), with the path. `reports`: reporter, reported, path, `category` ∈ disrespect, pressure, inappropriate, not_genuine, safety, other; `note` up to 1000 chars. **Only the admin reads both**, in the Supabase dashboard.

## 3. Access control (RLS and grants)

- RLS is **enabled on all tables**. `anon` and `authenticated` have all privileges revoked, then granted back only as follows:
  - `profiles`: select + insert; update only on `handle, gender, card, updated_at, visible`. Policies: read/insert/update **own row only**.
  - `wali_links`: select/insert/delete. A seeker reads/creates/removes own invitation; a wali reads only invitations they accepted.
  - `wali_requests`: select/insert/delete. Seeker reads/creates/withdraws own; wali reads those addressed to them; **only the wali answers, through a function**.
  - `no_wali_declarations`: select own.
  - `interests`, `paths`, `light_answers`, `path_choices`, `path_waivers`, and from script 04 `conversations`, `messages`, `topic_marks`, `blocks`, `reports`: **no policy at all** = no direct access; only the functions below can touch them.
- Functions are `security definer`, `set search_path = ''`, `revoke … from public, anon`, `grant execute … to authenticated`.

## 4. Functions

| Function | Who | What it does / enforces |
|---|---|---|
| `accept_wali_invite(code)` | wali account | Accepts by code, once; refuses self-acceptance by the same account; refuses non-wali roles |
| `my_wards()` | wali | Chosen names of people whose invitation they accepted |
| `answer_wali_request(id, approved/declined)` | wali | Only the addressed wali; may change the answer later |
| `discover()` | visible seeker | Up to **60** visible people of the other gender, ordered by sign-up time; excludes self and anyone with a path (open or closed); returns `interested` for own non-withdrawn interest |
| `express_interest(to)` | visible seeker | Both must be visible seekers of opposite gender; advisory lock per pair; **5 new interests / 24 h**; creates the path when mutual; returns `{mutual, path_id}` |
| `withdraw_interest(to)` | seeker | Marks withdrawn (not possible once a path exists) |
| `my_paths()` | seeker | My paths with the other's chosen name, gender and **card** |
| `seal_light(path, light, text)` | path member | Open path, valid light, 1-1200 chars, **in order**, once |
| `path_lights(path)` | path member | Per light: mine, and **theirs only if I have also sealed that light** |
| `path_state(path)` | path member | Counts, `my_further`, `peer_further` (only if both answered), `my_waiver`, `peer_wali` (approved/declined/none/null; only after both said yes) |
| `choose_further(path, yes)` | path member | Needs 7 lights from both; one answer; **no closes the path** |
| `end_path(path)` | path member | Closes for both, no reason |
| `declare_no_wali(category, reason)` | seeker | Stores/overwrites own declaration |
| `withdraw_no_wali()` | seeker | Deletes own declaration and **all** own waivers |
| `proceed_without_wali(path)` | path member | Needs a declaration and both "yes" |
| `_lights()`, `_my_path()` | internal | Not callable by the app |
| `conversation_state(path)` | path member | `state` ∈ waiting, ready, paused, open, ended, closed; `last_id` (newest message, for polling); `my_topics`, `peer_topics`; `end_reason` **only to the person who ended it** (a block is never announced). Ends the conversation first if a wali condition no longer holds |
| `start_conversation(path)` | path member | Needs an open path, both "yes", and **each person's wali condition** (own wali approved, or own no-wali waiver). Opens for both; **exclusive mode**: both become not visible. Refused if either is already in a conversation. Never reopens an ended one |
| `send_message(path, body, topic)` | path member | Conversation open; 1-2000 chars; topic one of the seven or none; at most 30 messages a minute |
| `messages_since(path, after_id)` | path member | Messages after an id, oldest first, max 500, each with `mine`. Still readable after the end, until purged |
| `mark_topic(path, topic, done)` | path member | "Talked through" on or off |
| `end_conversation(path)` | path member | Ends the conversation and closes the path |
| `block_person(path)` | path member | Records the block, ends the conversation, closes the path |
| `report_person(path, category, note)` | path member | Stores a report for the admin; 5 a day; does not block by itself |
| `purge_ended_conversations(days = 30)` | **admin only** | Deletes messages and topic marks of conversations that ended more than `days` ago. Can be scheduled with pg_cron (see the script) |
| `_wali_ok`, `_chat_allowed`, `_busy_path`, `_recheck` | internal | Not callable by the app |

**Triggers (script 04):** closing a path (any way) ends its conversation; while a person is in an open conversation, no light, choice or waiver can be added on their **other** paths, no interest can be sent to or from them, and they cannot switch `visible` back on.

## 5. State of a path

```mermaid
stateDiagram-v2
  [*] --> Interest: express_interest (secret)
  Interest --> Open: both interested -> path created
  Open --> Open: seal_light x7 each
  Open --> Closed: end_path / choose_further(no)
  Open --> WaliStep: both choose_further(yes)
  WaliStep --> Ready: wali approves OR no-wali waiver
  Ready --> Talking: start_conversation (exclusive mode)
  Talking --> Closed: end_conversation / block_person / end_path / a wali declines later
```

(The wali step is not a database column; it is derived from `wali_requests` and `path_waivers`. Since script 04 it is **enforced in the database** by `start_conversation` and re-checked on every conversation call.)

## 6. What is on the server vs only on the phone

| On the server | Only on the phone |
|---|---|
| Account, role, chosen name, gender, visible flag | Lessons progress, flashcards, journal |
| The card lines the person switched on | Everything not switched on, the full answers, the profile editor draft |
| Interests (secret), paths, sealed answers, choices | Photo choices (demo photos only) |
| Wali links/requests, no-wali declarations | Private notes, "talked through" ticks, sample-person chats |

## 6b. Test coverage (Tested, local database only)

`supabase/tests/07_push.test.sql`: 22 checks (it runs the 06 and 05 checks first): no direct access, tokens must look like tokens, who is told on each event, no interest notice when it becomes mutual, fixed nameless words, a row is sent once, at most one message notice in 2 minutes, a phone moving to another account, a gone phone removed.

`supabase/tests/08_interest_and_parting.test.sql`: 26 checks (it runs the 07, 06 and 05 checks first, then script 08 again): the person interested in me comes first and glows even past the first 60, nobody else glows, a withdrawn interest stops, an answer makes it mutual; ending with a reason, trimmed, at most 400 characters; the other reads it only when shared; strangers cannot end or read; a block never carries a reason and never says it was a block; "ended" notice for the other only.

`supabase/tests/09_backup.test.sql`: 12 checks (it runs the 08 chain first): no copy without an account, no direct reading, readable text refused, too few rounds refused, over 3 MB refused, read back exactly, replaced, one per account, another person can neither read nor remove it, removal, deleted with the account.

`supabase/tests/10_push_count.test.sql`: 7 checks (it runs the 07 chain first): every message is queued, the count (2), (3) in the words, no name, opening the app starts the count again, the table cannot be read directly, sign-in needed. The 07 check for "two quick messages" now expects two notices.

`supabase/tests/11_admin.test.sql`: 49 checks (it runs the 10 chain first, then script 11 again): a visitor, a seeker and a wali are refused every admin function; nobody can make themselves admin or write `admins`; `make_admin` by ID in any letter case; reports show IDs, names and notes; the no-wali reason; suspend (not oneself, not another admin, a reason required, not twice); a suspended person is out of Explore, cannot sign in, their interest is withdrawn and their path and conversation end; for the rest of their sign-in the database refuses messages, interest and Explore; dealing with a report; lifting a suspension; the log; removing an admin.

`supabase/tests/12_account.test.sql`: 15 checks (it runs the 11 chain first, then script 12 again): a visitor and a signed-out call are refused; after deleting, the sign-in, profile, locked copy, messages, interests and the shared introduction are gone, the other person stays, a report about them stays without them; a wali deleting frees the ward's invitation; nobody else is deleted.

`supabase/tests/13_names_and_steps.test.sql`: 14 checks (it runs the 12 chain first, then script 13 again): names in another letter case are refused, a person cannot take a taken name, `name_free()` ignores case and spaces and says only yes or no, every step is recorded, the table is not readable, and the clean-up keeps the first chooser's name and adds (2) to the later one.

`supabase/tests/14_pilot.test.sql`: 27 checks (it runs the 13 chain first, then script 14 again): no Explore before the promises or without an admission; an old version of the promises is refused; codes are not readable or makeable from the app; codes avoid confusable letters, work in small letters and with a dash, are used up, can be revoked; a wali needs no code; an admin is always admitted; with invite-only off the promises are enough; the owner in the SQL Editor is not stopped; the no-wali pledges are kept with a time (an older app is accepted without one).

`supabase/tests/15_explore_rotation.test.sql`: 8 checks: at most 60, the admirer first even if newest, my own interest stays listed, only the other gender, two viewers see different orders, one viewer the same order all day, newer people are no longer always left out, the date is in the seed.

`supabase/tests/16_admins_deletion_stars.test.sql`: about 40 checks (it runs the 15 chain first, then script 16 again): only an admin adds an admin, and it is logged; removing stays SQL Editor only; stars are private (no table access, no glow, no notification) and change the order; deletion waits 14 days, refuses Explore and interest while waiting, can be undone, and then deletes; a wali leaves the ward's invitation at once; a suspension is deleted after 30 days (not before, never once lifted) and logged.

`supabase/tests/17_private_chat.test.sql`: about 40 checks (it runs the 16 chain first, then script 17 again): keys only by their own account, a different key is never taken silently and a replacement is counted; a key is fetched only through a shared introduction; plain messages and malformed locked ones are refused; the server keeps only the locked bytes, the fingerprint and the topic; replies, delete for everyone and suspension still work; the copy for a wali reaches only that wali and can be taken back; the first run erases readable messages, a second run erases nothing. `harness.sh` turns `sealed_only` off for the older walks; the 17 test and `browser-two-phones.mjs` turn it on.

`supabase/tests/18_admin_console.test.sql`: 14 checks (it runs the 17 chain first, then script 18 again): only an admin reads the statistics or the list; 4 to 52 weeks; this week in Pakistan time; a new introduction, conversation and report are counted; the statistics name nobody and quote nothing; only admins are listed.

`supabase/tests/19_admin_roles.test.sql`: about 50 checks (it runs the 18 chain first, then script 19 again): make_admin makes an owner and the app adds a viewer; only an owner adds, changes or removes admins (the 0.9.6 call too); a viewer looks but cannot suspend, make codes or change the pilot; an independent moderator acts; a dependent moderator cannot act directly, proposes with a reason, cannot approve; an approval does the action with approver and proposer in the log; a decline changes nothing; a proposal is decided once; there is always one owner; purge_due still runs by itself.

`supabase/tests/20_cases.test.sql`: about 55 checks (it runs the 19 chain first, then script 20 again): a case gives both IDs and records; viewers and dependent moderators cannot warn directly; a warning needs words, only the two people of a case can be warned in its name, nobody warns themselves or an admin; the warned person gets a notification naming nobody, reads the warning without who wrote it or which report, and marks it seen (nobody else can); a 3-day suspension sets the same end on sign-in, says so in the log, is never deleted after 30 days, ends by itself (the person can come back to Explore), and `purge_due` tidies it with a log line; a suspension until lifted is still deleted after 30 days; lifting clears the end date; a dependent moderator's warning and 7-day suspension happen when approved.

`supabase/tests/21_report_messages.test.sql`: about 20 checks (it runs the 20 chain first, then script 21 again): the database makes the same fingerprint as the app (a fixed stamp and Urdu text, also checked in `tests/e2e.test.mjs`); a changed message, a message without its stamp, one from another conversation, a conversation not mine, a non-list and more than 100 are refused, and a refused report leaves nothing; three proven messages are kept; a viewer cannot read them, a dependent moderator and an owner can, with each side marked; every reading is logged; a deleted message cannot be shared, but a copy already shared stays; erased 90 days after the case is closed.

`supabase/tests/23_smart_reports.test.sql`: about 70 checks (it runs the 22 chain first, then script 23 twice): an answer is reported only once both sealed it, once while open, only by the two people, with its copy, and may end the path; a picture is reported only while shown, its copy kept and both faces hidden; a viewer cannot see the copy, a moderator can (logged); a dependent moderator proposes removing it and an owner approves, the owner of the picture gets a note that is not a warning; a side needs words, refuses a changed message, a message of someone else's conversation and more than 30; a message the server no longer has is kept unchecked; one side per warning and per suspension; viewers and dependent moderators cannot answer directly; a warning is withdrawn (no longer counts) and a suspension lifted by an approved proposal, each with a note; after 90 days sides, tagged messages and copies are erased.

`supabase/tests/22_standing.test.sql`: about 15 checks (it runs the 21 chain first, then script 22 twice): signed out, `my_standing` is refused; not suspended says only that; a 3-day suspension leaves sign-in open, sends the 'suspended' notification and brings the introduction to rest; the person reads since and until but never the reason; they can still save their locked copy of learning; they cannot appear in Explore or send interest, and Explore shows nobody; a suspension until lifted gives the deletion date; lifting clears it; running the script opens sign-in for someone suspended before.

`supabase/tests/24_storage_limits.test.sql`: 20 checks (it runs the 22 chain first, then script 24 twice): someone not admitted keeps a small copy but not one over 1 MB, and cannot add a photo; a wali keeps only a small copy; a pilot member and an admin keep large copies and photos; the 3 MB limit still holds; the owner in the SQL Editor is not stopped; once the pilot is open, any seeker keeps a large copy and adds a photo.

`supabase/tests/25_light_steps.test.sql`: 49 checks (it runs the 24 chain first, then script 25 twice): a new row starts with no lights, nothing unlocked, not visible; nobody changes lights or unlock directly or reads `testers` or `light_settings`; with no lights Explore shows nobody, no stars, no appearing; at light 1 a person who is not visible sees visible people with 3+ lights (not one who was visible before with one light) and stars; the number never goes down; at light 3 a person appears and cannot send first; a seven-light person sends; the other answers: mutual, waiting, no path, notices 'waiting' both sides, push 'waiting' naming nobody; withdraw and answer again; at light 7 the path opens once, the first one interested as `a_id`; testers: refused for a normal person and a wali, made by an admin, logged, unlock counts as seven, removed again; gate off counts everyone as seven.
`supabase/tests/26_photo_profile.test.sql`: 13 checks (it runs the 25 chain first, then step 28 twice): nobody can say yes before both sealed all seven lights, but withdrawing is allowed; an outsider cannot ask; one yes reveals nothing and the brief does not tell the other; both yes: the brief says so with a time and never carries the picture; a changed photo hides both faces and gets a new time; one switch off hides both; a closed introduction shows nothing and takes no new yes.
`supabase/tests/27_learners.test.sql`: 15 checks (it runs the step 28 chain first, then step 29 twice): a learner creates their own row; no other role; a learner cannot invite a wali, sees nobody and is seen by nobody in Explore, and cannot be shown interest; the role cannot be changed by hand; `become_seeker` needs woman or man, works once (a second call changes nothing), not for a wali, not without signing in.
`supabase/tests/28_learner_gender.test.sql`: 21 checks (it runs the step 29 chain first, then step 30 twice): a new row cannot claim `was_learner`; a seeker has no path; only single or married; a learner changes their own path; `admin_learners` is for admins only and counts wives, husbands, unmarried women and men, not given and new this week, with no names; `become_seeker(null)` keeps the gender given at the start, clears the path and sets `was_learner`; a different answer later is ignored; a learner with no gender is asked.

`supabase/tests/31_app_updates.test.sql`: 23 checks (it runs the step 30 chain first, then step 31 twice): `version_parts` orders 0.10.0 after 0.9.9; nobody with the publishable key or a sign-in can add a release; a release needs a file with its checksum, https only, a three-number version; a phone with the new Android parts gets a live update with only the notes it has not seen; an older APK gets the newest APK with every newer note; required when any newer release is; a bundle that needs Android parts the phone lacks, with no APK yet, offers nothing.

**`app_releases`** (step 31, D-109): `version` (key), `notes`, `native`, `web_url`/`web_sha256`/`web_bytes`, `apk_url`/`apk_sha256`/`apk_bytes`, `required`, `published_at`. Readable by everyone; written only by the Edge Function `release` (service role). **`app_update(p_version, p_native)`** returns null or `{version, kind: web|apk, notes[], required, url, sha256, bytes}`. Storage bucket **`app-updates`** (public, zip and APK only, 60 MB).

**`rishta_answers`** (step 33, D-111): one row per person and path: `answer` (`waiting`, `married`, `ended`), `reason` (`families`, `differences`, `changed_mind`, `other`, or none; only with `ended`), `answered_at`. Reached only through `rishta_outcome(path)`, `tell_rishta(path, answer, reason)` and `admin_rishta()` (totals). **`rishta_settings`**: `ask_after_days` (7) and `ask_again_days` (7), changed only in the SQL Editor. `conversations` gains `outcome` (`married` or `ended`) and `outcome_at`; `end_reason` may now also be `rishta` or `married`. Married needs both people; ended needs one. When both say married: both profiles become `learner` with `learn_path = married`, not visible; their other open paths close and interest in them is withdrawn.

`supabase/tests/33_rishta_outcome.test.sql`: 39 checks (it runs the 05 checks first, then step 33 twice): nothing before the families; not asked in the first days, asked after seven, again after "still talking"; the days can be changed; married needs both and moves both to the married path; ended needs one, keeps the reason private and closes the path; strangers kept out; admin totals without names; tables closed to the app.

**Reports and blocks without a path** (step 34, D-115): `reports.subject` may be `card` (`evidence` = the handle and card as they were, erased 90 days after closing); `report_card(person, category, note)`; `block_profile(person)` (uses `block_person` when there is a path); trigger `interests_blocked` refuses interest between a blocked pair; `explore_list` and `discover` leave blocked people out both ways.

`supabase/tests/34_report_block_explore.test.sql`: 36 checks (it runs the 05 checks first, then step 34 twice).

**`family_numbers`** (step 35, D-116): one locked box (`s1.…`, as in `messages`) per person and conversation. `family_number(path)` gives the other's box only beside mine; `give_family_number(path, box)` writes, corrects or (without a box, until both are there) takes it back. Trigger `conversations_erase_numbers` deletes both when `ended_at` is set.

`supabase/tests/35_family_numbers.test.sql`: 24 checks (it runs the 05 checks first, then step 35 twice).

**`photo_angles`** (step 36, D-120): the second and third photo (`slot` 2, 3); the main one stays in `photos`. `set_my_photo_at(slot, data)`, `make_main_photo(slot)`, `report_photo_at(path, slot, …)`; `my_photo` and `photo_state` give all three; `set_my_photo` and `report_photo` stay for older apps (slot 1). `express_interest` (from seven lights) and a new `reveal_photo` yes need all three. `light_settings.photos_first` is off only in the older local tests.
`supabase/tests/migrations_baseline.test.sql`: 3 checks: with step 27 the baseline passes twice and changes nothing in `schema_steps`; without step 27 it stops with "Sukoon baseline: step 27 is missing"; nothing is left changed. `harness.sh` loads 01 to 25, then every migration in name order.

`supabase/tests/01_02_foundation.test.sql`: 26 checks for scripts 01 and 02 as they stand after later steps: a person creates, reads and changes only their own profile and never their role; markup in a name refused; visitors read nothing; one wali at a time; only a seeker invites; nobody lists codes; only a wali accepts, once, in any letter case; a wali sees no name; requests store no name, go only to one's own wali, are answered only by that wali with approved or declined; removing the wali removes the requests.

`supabase/tests/06_photos.test.sql`: 21 checks (it runs the 05 checks first): only a JPEG of limited size, no photo for a wali, never in Explore, outsiders kept out, one agreement reveals nothing and is not told, both agreements reveal both faces, one withdrawal hides both, a changed photo needs a new agreement, a closed introduction shows nothing, and removal.

`supabase/tests/05_family_notices.test.sql`: 60 checks: `my_wards()` has no name, a request sent with a name is stored without it, an update cannot put a name back, and running the script again cleans old rows; a reply stays inside its conversation, only the author can delete, the text is erased on the server, the deleted ids reach the other phone, and nothing can be deleted after the end; the families question waits for seven marks, stays private, can be taken back until both say yes, then tells only that person's wali, without names; a copy goes only to one's own accepted wali, has no names, stops at the moment of sharing, hides deleted messages and can be taken back; notices say someone is interested but never who, give a name only once mutual, and tell nothing to outsiders.

`supabase/tests/04_conversation.test.sql`: 65 checks covering no direct access, the opening conditions (both yes, each wali condition), outsiders and walis kept out, exclusive mode, messages and topics, a wali declining later, report, block, ending, and the purge.

`supabase/tests/03_paths.test.sql`: 109 checks covering visibility rules, secrecy of interest, the daily limit and withdraw-proofing, ordering/sealing/reveal, privacy of "yes", closing, no-wali visibility (only author), wali answers, names/cards constraints. Scripts 01 and 02 are covered by earlier local checks (19 for 02) that were not kept as a file in this folder. Unknown: Claude did not re-run these checks (source: earlier session record).

## 7. Gaps and risks (database)

1. **No unique names.** Two people can choose the same `handle`.
2. **`discover()` returns only the oldest 60** eligible profiles, in a fixed order; with more than 60 candidates, newer people never appear to anyone.
3. **No photo table** yet. No audit log. No `deleted_at`. Conversation, report and block tables exist since script 04; the purge job exists but runs only when the admin runs or schedules it.
4. ~~No server-side tie between wali approval and the conversation~~ **Done in script 04.** Messages are stored readable by the admin during the pilot (no end-to-end encryption).
5. **Self-service wali:** `accept_wali_invite` cannot tell whether the wali is really a relative; a person could register a second account and approve themselves.
6. **One-person-one-account** is not enforced (no verification token).
7. **Plaintext**: `card`, `light_answers.body`, `no_wali_declarations.reason` are readable by whoever holds the service role (the owner/admin).
8. **No schema version table**, so it is impossible to ask the database "which scripts have been run?" Only the success messages tell. Suggest adding one.
9. **Gender is binary** `woman`/`man`; consistent with the opposite-gender matching policy, which the blueprint says must be decided with scholars/legal input (open decision #6).
10. **Assumption:** a free Supabase project pauses after a period of inactivity. Source: independent reviews, 13 Nov 2026 (the "about a week" figure comes from them). The official limit is **Unknown**. Action: read the Supabase pricing page.
