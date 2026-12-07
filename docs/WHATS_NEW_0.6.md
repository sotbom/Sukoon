# Sukoon 0.6 — a real wali, on a second phone

## 1. The invitation now has a code

With an account (a key created while online), "Bring your wali in" no longer asks for a phone number.

1. Type what you call them, choose the relationship, press **Create the invitation**.
2. The card shows a ten-character **invitation code**, with **Send on WhatsApp** and **Copy the code**.
3. On their own phone the wali installs the app, chooses **I am a wali**, creates a key, and enters the code.
   It works once.
4. Press **Check now**: the card changes to "<name> has joined" and your request to talk with this
   person is sent to them.
5. The wali sees "<your name> asks your approval to talk with <their name>" and approves or declines.
   They can withdraw an approval later, which closes the conversation at your next check.
6. **Check now** again brings their answer in.

Without an account the step can still be played on one phone, under "Prototype: play the wali on this
phone". Removing your wali in Me cancels the code.

The wali never sees your card or your messages here: only your chosen name and the other person's.

## 2. Nothing answers by itself any more

**Me → Prototype controls → Automatic sample responses** is off by default. With it off:

- Expressing interest waits; a sheet offers "Prototype: simulate their interest".
- "Take it further?", their wali's approval and the final question each wait, with "Simulate yes" and
  "Simulate no" under "Prototype: simulate…".
- In the chat nothing replies until you press "Prototype: simulate a reply".

Switch it on to get the old behaviour for demos. The other person is still fictional either way;
only the wali is real so far.

## Database

Run `supabase/02_wali_requests.sql` once in the SQL Editor. It adds the wali's list of the people
they stand beside, the requests table and its rules. Checked on a local PostgreSQL as a seeker, two
walis and another seeker: 19 checks.

## Tested

- `npm test` 29 of 29; both browser tests pass, including the invitation code, the request and the
  wali's answer against imitated server replies.
- **Not tested: two real phones against the real project.** That is the next check.
