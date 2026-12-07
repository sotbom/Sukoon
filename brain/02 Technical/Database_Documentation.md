---
title: Database Documentation
type: technical
baseline: v0.7.0
source: supabase/01_foundation.sql, 02_wali_requests.sql, 03_paths.sql (read in full)
updated: 2026-11-19
---

# Database Documentation

The database is **Supabase Postgres**. Its structure is created by **three SQL scripts that the owner pastes into Supabase → SQL Editor, in order**. There is no migration tool, no version table and no rollback; each script is written to be **safe to run twice** (`if not exists`, `create or replace`, `drop … if exists`).

Source: owner report, 15 Nov: the owner ran script 01. Unknown: scripts 02 and 03 have **not yet been confirmed run** on the real project. Source: automated test: all three scripts were tested on a local PostgreSQL 16 only.

## 1. Migration order

| Script | Adds | Needs |
|---|---|---|
| `01_foundation.sql` | `profiles`, `wali_links`, RLS, `accept_wali_invite()` | Supabase Auth |
| `02_wali_requests.sql` | `wali_requests`, `my_wards()`, `answer_wali_request()` | 01 |
| `03_paths.sql` | `profiles.visible`, `interests`, `paths`, `light_answers`, `path_choices`, `no_wali_declarations`, `path_waivers`, 12 functions, 3 constraints | 01 and 02 |
| `step2-check.html` | not a migration: a browser page the owner used to check sign-up and RLS | – |

Each script ends with a one-row success message ("Sukoon step N is in place…"). Script 03 ends with `notify pgrst, 'reload schema'` so the Data API sees new functions at once.

### Script, setup step and app version

Three numbers name the same work. Use the script file name first. Rule: say "script 03". Do not say "step 5" alone.

| Script file | Setup step (text in the success message) | First used in app version |
|---|---|---|
| `01_foundation.sql` | step 1 ("Sukoon step 1 is in place: profiles and wali_links are ready."). Steps 2 and 3 need no SQL. | 0.5 |
| `02_wali_requests.sql` | step 4 ("Sukoon step 4 is in place: wali requests are ready.") | 0.6 |
| `03_paths.sql` | step 5 ("Sukoon step 5 is in place: Explore, interest, the seven lights and “take it further” are ready.") | 0.7 |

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
| visible | boolean | default false; true = appears in Explore |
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

## 3. Access control (RLS and grants)

- RLS is **enabled on all tables**. `anon` and `authenticated` have all privileges revoked, then granted back only as follows:
  - `profiles`: select + insert; update only on `handle, gender, card, updated_at, visible`. Policies: read/insert/update **own row only**.
  - `wali_links`: select/insert/delete. A seeker reads/creates/removes own invitation; a wali reads only invitations they accepted.
  - `wali_requests`: select/insert/delete. Seeker reads/creates/withdraws own; wali reads those addressed to them; **only the wali answers, through a function**.
  - `no_wali_declarations`: select own.
  - `interests`, `paths`, `light_answers`, `path_choices`, `path_waivers`: **no policy at all** = no direct access; only the functions below can touch them.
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

## 5. State of a path

```mermaid
stateDiagram-v2
  [*] --> Interest: express_interest (secret)
  Interest --> Open: both interested -> path created
  Open --> Open: seal_light x7 each
  Open --> Closed: end_path / choose_further(no)
  Open --> WaliStep: both choose_further(yes)
  WaliStep --> Ready: wali approves OR no-wali waiver
  Ready --> [*]: conversation not built yet
```

(The wali step is not a database column; it is derived in `path_state` from `wali_requests` and `path_waivers`, and enforced in the app's stages. When a conversation is built it must be enforced in the database too.)

## 6. What is on the server vs only on the phone

| On the server | Only on the phone |
|---|---|
| Account, role, chosen name, gender, visible flag | Lessons progress, flashcards, journal |
| The card lines the person switched on | Everything not switched on, the full answers, the profile editor draft |
| Interests (secret), paths, sealed answers, choices | Photo choices (demo photos only) |
| Wali links/requests, no-wali declarations | Private notes, "talked through" ticks, sample-person chats |

## 6b. Test coverage (Tested, local database only)

`supabase/tests/03_paths.test.sql`: 109 checks covering visibility rules, secrecy of interest, the daily limit and withdraw-proofing, ordering/sealing/reveal, privacy of "yes", closing, no-wali visibility (only author), wali answers, names/cards constraints. Scripts 01 and 02 are covered by earlier local checks (19 for 02) that were not kept as a file in this folder. Unknown: Claude did not re-run these checks (source: earlier session record).

## 7. Gaps and risks (database)

1. **No unique names.** Two people can choose the same `handle`.
2. **`discover()` returns only the oldest 60** eligible profiles, in a fixed order; with more than 60 candidates, newer people never appear to anyone.
3. **No conversation, photo, report or block tables** yet. No audit log. No `deleted_at`; no retention or purge job.
4. **No server-side tie between wali approval and any later "conversation open" action**, because no such action exists yet. Must be added with the conversation.
5. **Self-service wali:** `accept_wali_invite` cannot tell whether the wali is really a relative; a person could register a second account and approve themselves.
6. **One-person-one-account** is not enforced (no verification token).
7. **Plaintext**: `card`, `light_answers.body`, `no_wali_declarations.reason` are readable by whoever holds the service role (the owner/admin).
8. **No schema version table**, so it is impossible to ask the database "which scripts have been run?" Only the success messages tell. Suggest adding one.
9. **Gender is binary** `woman`/`man`; consistent with the opposite-gender matching policy, which the blueprint says must be decided with scholars/legal input (open decision #6).
10. **Assumption:** a free Supabase project pauses after a period of inactivity. Source: independent reviews, 13 Nov 2026 (the "about a week" figure comes from them). The official limit is **Unknown**. Action: read the Supabase pricing page.
