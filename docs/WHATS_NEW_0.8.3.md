# Sukoon 0.8.3 — notifications while the app is closed

Setup, step by step: [PUSH_SETUP.md](PUSH_SETUP.md). The rules are in `supabase/07_push.sql` (setup step 9);
the Edge Function `supabase/functions/push` only delivers what the database decided.

## What is new (D-62)

1. **Me › Turn on notifications** (a wali: "Tell me on this phone when there is news"). Android asks for permission.
2. Notifications for: someone is interested, mutual interest, both said "take it further", your wali answered,
   both wish to take it to the families, a new request or news for a wali, and a new message.
3. **No names and no message text, ever.** A new message shows only "Someone messaged you". The words are fixed
   in the database for each kind.
4. **Daily review reminder** at 8 PM, made on the phone.
5. Tapping a notification opens Me › Notices (or Review). A wali's tap opens the wali home.
6. **The APK is now built by GitHub Actions** (D-55), so the old demo files are gone from it.

## Not yet

- The Admin screen (v0.9, first item).
