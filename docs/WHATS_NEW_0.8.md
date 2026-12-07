# Sukoon 0.8 — the real conversation, with block and report

0.7 ended honestly at "You are both ready". From 0.8, two real people can talk. The server holds every rule
(`supabase/04_conversation.sql`, setup step 6); the app only asks and shows.

## Before you test

Run `supabase/04_conversation.sql` in Supabase > SQL Editor > New query (after 01, 02 and 03). Expected result:
"Sukoon step 6 is in place: the conversation, block, report and exclusive mode are ready." Safe to run twice.
If you ever run 03 again, run 04 again after it.

## What two real people can now do

1. **Open the conversation.** It can open only when both said yes to "take it further" **and** each person's own
   wali approved, or that person declared they go on without one. Either person presses "Open the conversation";
   it opens for both.
2. **Exclusive mode.** While the conversation is open, both people are out of Explore, cannot send new interests,
   and their other introductions pause, exactly as they are. Explore says so. When it ends, each may appear again
   by choice.
3. **Talk.** A WhatsApp-style screen with the seven lights pinned at the top. A question picked under a light is
   sent with that light's name. New messages arrive by themselves: the screen asks the server every five seconds
   while it is open.
4. **Talked through.** Each person marks the lights they have talked through. The other sees the mark.
5. **Nobody else can read it.** Not a wali, not anyone in Explore. (The server can, during the pilot: see below.)
6. **End it, any time.** The other person is told simply that it has ended. It never reopens, and the two are not
   introduced again.
7. **Report and block.** From the shield button in the conversation. A report (a reason and an optional note) goes
   to the admin only. A block ends the conversation at once. The other person is told only that it has ended,
   never that they were blocked or reported.
8. **If a wali changes their mind** (or a no-wali declaration is taken back), the conversation ends and the path
   closes.

## Things to know

- **Messages are stored readable on the server** during the pilot (as the seven lights are). End-to-end encryption
  comes after v1.0.
- **Retention:** `select public.purge_ended_conversations();` in the SQL Editor deletes the messages of conversations
  that ended more than 30 days ago. It can be scheduled nightly with pg_cron (see the script).
- **Reports and blocks** are read in the Supabase dashboard: Table Editor > `reports`, `blocks`.
- **Not yet for real people:** the final question, "both walis informed", sending a copy of the conversation to a
  wali, and push notifications.

## Tests

- `npm test`: 43 unit tests (new: the conversation stages, and another person's message cleaned as text).
- `npm run test:sql`: 109 checks for script 03 and 65 for script 04.
- `npm run test:two-phones`: the whole walk, now including opening the conversation, messages both ways, a topic
  marked, Explore paused, a report with a block, and the other person told only that it ended.
