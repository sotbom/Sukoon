# Sukoon 0.8.4 — a lost sign-in comes back

A fix, found by the owner while testing 0.8.3: a wali phone could not accept an invitation code.
It said "Create your key first (restart the app and choose a password)", and restarting did not help.

## What was wrong

The phone keeps two locks with the same password: the lock on the phone, and the sign-in to the server.
If the server sign-in ended (for example when the app closed just after renewing it), unlocking the phone
did not sign in to the server again. A wali has no Me screen, so there was no way out.

## What is new (D-64)

1. **Unlocking signs in again.** If the phone is no longer signed in to the server, the password that
   unlocks the app also signs in again (or creates the account, if it was made while offline).
2. **The wali screen offers "Sign in again"** with a password field, when it is not signed in.
   A wali who chose "Not now" gets a "Create my sign-in ID" button instead.
3. **One renewal at a time.** When several calls find the sign-in expired together, they share one renewal,
   and the new sign-in is saved at once. Seekers benefit too.

No database change. No new setup step.
