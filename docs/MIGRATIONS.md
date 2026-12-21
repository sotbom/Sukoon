# Database changes through GitHub (migrations, D-105)

From step 28 on, a change to the Supabase database is a **file in `supabase/migrations/`**. When a pull request
that adds such a file is **merged into `main`**, Supabase runs the new file on the live database by itself.
Nobody pastes it into the SQL Editor.

## What is in the folder

| File | What it does |
|---|---|
| `20261221000000_baseline_steps_1_to_27.sql` | Changes nothing. It only checks that step 27 is there (scripts `01_foundation.sql` to `25_light_steps.sql`, which were run by hand). If step 27 is missing it stops, and nothing after it runs. |
| `20261221000100_step_28_photo_profile.sql` | Step 28 (was `26_photo_profile.sql`): the shared photo as a profile photo (D-103). |
| `20261221000200_step_29_learners.sql` | Step 29 (was `27_learners.sql`): people who come only to learn (D-104). |
| `20261221090000_step_30_learner_gender_and_counts.sql` | Step 30 (0.14.1): a learner's gender and path, and the learner totals in Admin › Overview (D-107). |

The numbered scripts `01` to `25` stay where they are. Supabase never runs them: they are not in this folder.

## Supabase settings (once)

Supabase › Project Settings › Integrations › GitHub:
- **Working directory**: `.` (the `supabase/` folder is at the top of the repository).
- **Production branch**: `main`, with **Deploy to production** on.

There is no `supabase/config.toml` on purpose. Without it, Supabase runs only the migrations. It does not touch
the Edge Functions (`push`, and `signup`, which must keep "Verify JWT" off), the sign-in settings or the storage.

## Before the first merge (once)

In Supabase › SQL Editor, run:

```sql
select step, script from public.schema_steps order by step;
```

Expected: the last row is step **27** (`25_light_steps.sql`). If step 27 is missing, run the numbered scripts that are
missing first. If steps 28 or 29 are already there, that is fine too: both files are safe to run twice.

## What happens when the pull request is merged

1. Supabase reads the three files and sees that none has run yet (its list is `supabase_migrations.schema_migrations`).
2. It runs them in name order, each one all-or-nothing: the baseline (a check only), then step 28, then step 29.
3. It writes each file's name in its list, so it never runs that file again.

To check: run the query above again. Expected: steps **28** and **29** at the end.
If something fails, Supabase stops at that file, and that file changes nothing. Send the exact words of the error.

## Rules from now on

- A new database change = a **new file** in `supabase/migrations/`, named `YYYYMMDDHHMMSS_step_NN_what.sql`
  (a later date than every file before it), safe to run twice, with tests in `supabase/tests/`.
- **Never rename, edit or delete** a migration file after it is merged: Supabase stops if a file it ran is gone.
  To change something, add a new file.
- **Do not paste** a migration into the SQL Editor. (If it happens, no harm: the files are safe to run twice.)
- A new, empty database: run `01` to `25` by hand, then the migrations (the baseline stops until step 27 is there).
- Tests: `supabase/tests/harness.sh` loads `01` to `25`, then every migration in name order, the same way.
