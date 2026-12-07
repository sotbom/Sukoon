---
title: Glossary
type: knowledge
baseline: v0.7.0
updated: 2026-11-19
---

# Glossary

Use one term for one concept. Technical names (in backticks) never change. Plain words for tools and services (APK, RLS and so on) are in [[Learning_and_Research]] section 1.

## 1. Status labels

Each label describes one feature in [[Feature_Tracker]].

| Label | Definition | How to check |
|---|---|---|
| **Planned** | No code exists for the feature. | Search the source. |
| **In Progress** | Someone is writing code for the feature now. | The current session log in [[Development_History]] names it. |
| **Partially Implemented** | Some of the required behaviour exists. The entry lists the missing behaviour. | The entry names what is missing. |
| **Implemented** | The code exists and has all the behaviour in the entry. No test result is claimed. | Read the code. |
| **Tested** | Implemented, and the named automated tests passed in Claude's workspace. | The entry names the tests. |
| **Verified** | Tested, and the owner ran the feature on the real Supabase project or on a real phone and reported the result. | The entry gives the date of the owner report. |
| **Blocked** | Work cannot continue. The entry names the blocker and the person who can remove it. | The entry names both. |

Rules:
- A feature that is Verified is also Tested and Implemented. Write only the highest label.
- "Tested" never means "Verified". All of v0.7 for real people is Tested and **not** Verified until the owner runs it.
- The standard has no label "Deferred". Use **Blocked** and name the blocker.
- Every feature has a **Scope**: `real people`, `sample people`, or `not applicable` (no other person is involved).

## 2. Source labels (how a fact is known)

| Label | Meaning |
|---|---|
| **Source: code** | Claude read the code or the SQL script. |
| **Source: automated test** | A test passed in Claude's workspace. |
| **Source: owner report (date)** | The owner said it. Claude did not check it. |
| **Assumption** | Claude thinks it is true. No evidence. Check before you rely on it. |
| **Unknown** | The answer could not be found. |

The symbols ✅ 🟨 ❓ 🧪 are no longer used in this vault. Use the words.

## 3. Terms

| Term (use this) | Meaning | Code name (do not change) | Do not use |
|---|---|---|---|
| **seeker** | A person with the role that looks for a match. | `profiles.role = 'seeker'` | user, member |
| **wali** | The family guardian who approves a request. A wali is an account with the role `wali`. | `profiles.role = 'wali'` | supporter (except when quoting the blueprint) |
| **person** | A human, when the role does not matter. | – | user, member |
| **real person** | A person with an account. | `auth.users` | – |
| **sample person** | One of the 12 made-up people that ship inside the app. | `PEOPLE` in `www/js/content/people.js` | fictional people, fictional samples, samples |
| **discovery card** (then **card**) | What a seeker chooses to show to others. | `profiles.card` | profile (for the card) |
| **visible** | The state in which a seeker appears in Explore. | `profiles.visible` | appear (except in screen text) |
| **interest** | One request to be introduced. It stays secret until both people send one. | `interests`, `express_interest` | introduction (except in the daily limit) |
| **introduction limit** | At most 5 new interests in 24 hours. | `express_interest` | – |
| **shared path** (then **path**) | The shared space of two people after mutual interest. | `paths` | introduction |
| **light** | One of the 7 stations: Niyyah, Aaina, Guftagu, Sulh, Ghar, Deen, Ufuq. The word covers the lesson light and the shared light question. Write "lesson light" or "shared light question" if the meaning is not clear. | `LIGHTS`, `light_answers.light` | station, chakra |
| **seal** | Write an answer once, in order, with no later edit. The other person sees it only when both have sealed that light. | `seal_light` | submit |
| **take it further** | The private yes or no after all seven lights. | `choose_further`, `path_choices.further` | – |
| **close a path** | End the path for both people, with no reason. | `end_path`, `paths.status = 'closed'` | end, step back, come to rest (except in screen text) |
| **no-wali declaration** | The saved category and reason of a seeker who cannot involve a wali. Only the author and the admin can read it. | `no_wali_declarations`, `declare_no_wali` | waiver (different record) |
| **no-wali waiver** | The choice, for one path, to go on without a wali. | `path_waivers`, `proceed_without_wali` | declaration (different record) |
| **wali request** | The question "may this seeker talk with this person?". For a real person its `ref` is the path id. | `wali_requests` | – |
| **wali approval** | The status `approved` of a wali request. | `wali_requests.status` | – |
| **conversation** | The planned two-person messaging feature for real people. Status: Planned. | not built | chat |
| **chat screen** | The existing screen where a seeker writes with a sample person. | `screens/together.js` | – |
| **sign-in ID** | The random ID in the form `SK-XXXX-XXXX`. | `SK-XXXX-XXXX` | username, account number |
| **vault** | The encrypted storage on the phone. | `www/js/vault.js` | – |
| **polling** | The app asks the server for news at fixed times. The server does not send news. | – | – |
| **admin** | The person who reads data with the Supabase dashboard. Today this is the owner. | service role (not used in the app) | – |

## 4. Script, step and version

Three numbers name the same work. Use the script file name first.

| Script file | Setup step (text in the success message) | First used in app version |
|---|---|---|
| `supabase/01_foundation.sql` | step 1 ("Sukoon step 1 is in place…"). Steps 2 and 3 need no SQL. | 0.5 |
| `supabase/02_wali_requests.sql` | step 4 ("Sukoon step 4 is in place…") | 0.6 |
| `supabase/03_paths.sql` | step 5 ("Sukoon step 5 is in place…") | 0.7 |

Rule: say "run script 03". Do not say "run step 5" alone.
