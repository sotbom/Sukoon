# Sukoon 0.8.5: a way back, kinder endings, a glow, and a word at each step

The owner's requests of 9 Dec. Database: **step 10, `supabase/08_interest_and_parting.sql`**. Edge Function `push`: deploy again.

## What is new

1. **A way back from every first screen.** A back arrow on the welcome pages, the "your key" screen and the
   wali's first screen. Android's back button does the same. Choosing "I am looking for a match" by mistake no
   longer traps anyone, even after a restart. (Once an account exists, the role is fixed on the server, so
   the way back is only before that.)
2. **Walis are asked for patience.** The wali screens no longer say "you cannot read their messages".
3. **Ending a conversation, kindly (D-66).** "End the conversation" now asks, optionally, *why*, and whether the
   other person may read it (on by default). The other person sees a gentle banner, "… has ended the
   conversation", with the words if shared, and lines of hope. The words "no reason is passed on" are gone.
   A new notice: "… has ended your conversation". A block still never says it was a block.
4. **The person who is interested in you glows (D-65).** In Explore they come first, under "Someone is
   interested in you", glowing until you answer (interest back, or "Not for me"). Notifications on the lock
   screen still name nobody.
5. **A word at every step.** New guide lines: when someone is interested, when you answer, after you send
   interest, when it is mutual (Qur'an 30:21, where the word *sukoon* appears), before revealing faces, and
   when parting.
6. **Notifications with sound, popping up over the screen**, like a chat message: a new Android channel with
   high importance, used by the push function and by the 8 PM review reminder.

## Owner steps

1. Supabase › SQL Editor: run `supabase/08_interest_and_parting.sql`. It should end with
   "Sukoon step 10 is in place: interest glows in Explore, and a parting can carry a reason."
2. Supabase › Edge Functions › push: paste the new `supabase/functions/push/index.ts` and deploy.
3. GitHub › Actions › Build Android APK › Run workflow (once). Install. Turn notifications off and on once.

Until step 1 is run, the app still works: no glow, and endings carry no reason.
