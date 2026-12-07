# Sukoon 0.5 — the first real connection to a server

The app now talks to a Supabase project. This is the foundation only: accounts and each person's
own profile. Everything between two people (Explore, the seven lights, wali approval, the
conversation) is still simulated on one phone.

## What is real now

- **Creating your key creates an account.** The sign-in ID and password from the "Your key to this
  app" screen are registered on the server, for a seeker or a wali. With no connection, the phone is
  locked as before and the account is created the next time you unlock while online.
- **What is sent:** your role, your chosen name, your gender, and your discovery card exactly as the
  prospect preview shows it. Nothing else. The journal, private notes, drafts and the reason for
  having no wali never leave the phone.
- **Sign in on another phone:** on the first screen, "I already have a Sukoon ID". Your name and
  card come back. Things that lived only on the old phone do not.
- **The session is encrypted** on the phone with everything else. Removing the password also signs
  you out of the server.

## How the "no email" sign-in works

Supabase signs people in with an email or phone number. The app pairs each ID with a placeholder
address (`sk-xxxx-xxxx@id.sukoon.invalid`) that can never exist or receive mail. Nobody sees it.
This needs "Confirm email" switched off in the Supabase project (Authentication, Sign In /
Providers, Email).

## Files

| File | What it is |
|---|---|
| `supabase/01_foundation.sql` | tables `profiles` and `wali_links`, with the access rules; run once in the SQL Editor |
| `supabase/step2-check.html` | a page that checks sign-in and those rules against the real project |
| `www/js/config.js` | the project URL and publishable key (both public by design) |
| `www/js/server.js` | sign-up, sign-in, session refresh, saving and reading your own profile |

## Tested

- The database script: on a local PostgreSQL with a stand-in for Supabase's sign-in, 23 checks as a
  seeker, a wali, another seeker and a signed-out visitor.
- On the real project: the owner ran `step2-check.html` on 15 Nov 2026, six of six passed.
- The app: `tests/browser-path.mjs` creates an account and signs in on a second "phone" against
  imitated server replies, and checks exactly which fields are sent.
- **Not tested: this build of the app against the real project.** That is the owner's next check.

## Not yet

Wali invitations by code between two phones (the table and the accept rule exist; the screens do
not), anything between two seekers, deleting an account from inside the app, changing a password.
