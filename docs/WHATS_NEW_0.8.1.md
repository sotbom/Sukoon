# Sukoon 0.8.1 — the owner's new items, part 1

All rules are in the database: `supabase/05_family_notices.sql` (setup step 7). The app only asks and shows.

## Before you test

Run `supabase/05_family_notices.sql` in Supabase > SQL Editor > New query (after 01 to 04). Expected result:
"Sukoon step 7 is in place: walis see no names; reply, delete for everyone, the families question, a copy for your
wali, and notices." Safe to run twice. If you ever run 04 again, run 05 again after it.

## What is new

1. **Walis see no names (D-53).** "Your son asks your approval to talk with a potential spouse." The wording comes
   from the wali's relation and the person's gender. The database stores no name in a request.
2. **Reply and delete for everyone (D-57).** Tap a message to reply to it (it is quoted above your reply). Tap your
   own message to delete it for everyone: the text is erased on the server and both see "This message was deleted."
3. **"Take this forward to our families?" (D-58).** After you have marked all seven lights talked through. Private
   until both say yes; then each wali who stands beside one of you is told, without names.
4. **A copy for your own wali (D-59).** From the chat's shield menu. No names; deleted messages stay hidden; you can
   update it or take it back. Walis are not told this is possible until something is shared.
5. **Notices inside the app (D-60).** Me › Notices, with a dot on the Me tab and a short message when something new
   arrives: someone is interested (never who, D-54), mutual interest, both said "take it further", your wali
   approved, both wish to take it to the families, a new message, and the daily review.

## Not yet

- Notices while the app is closed (v0.8.3, built by GitHub Actions, D-55).
- Real photos with mutual reveal (v0.8.2).
