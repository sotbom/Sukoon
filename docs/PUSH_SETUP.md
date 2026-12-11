# Notifications while the app is closed: setup (v0.8.3)

Do these steps once, in this order. **Never paste the two Firebase files into a chat, an issue or the repo.**
If a step shows an error, copy its exact words and send them to Claude.

## A. Firebase (already done if you followed the chat on 9 Dec)

1. console.firebase.google.com › **Create a project** › name `Sukoon` › Google Analytics **off** › Create.
2. **Add app › Android**. Package name exactly `app.sukoon.prototype` › Register app › **Download google-services.json**.
3. GitHub › your Sukoon repo › **Settings › Secrets and variables › Actions › New repository secret**.
   Name `GOOGLE_SERVICES_JSON`; value: the whole google-services.json file (open it in Notepad, copy everything).
4. Firebase › gear › **Project settings › Service accounts › Generate new private key**. This file is a real secret.
   Supabase › **Edge Functions › Secrets › Add new secret**. Name `FCM_SERVICE_ACCOUNT`; value: the whole file.

## B. Supabase

5. **SQL Editor**: run `supabase/07_push.sql`. Expected result:
   "Sukoon step 9 is in place: notifications while the app is closed are ready to send."
6. **Edge Functions › Deploy a new function › Via Editor**. Name it exactly `push`.
   Replace the sample code with the whole of `supabase/functions/push/index.ts` from this repo › **Deploy function**.
7. **Database › Webhooks › Create a new hook** (enable webhooks first if asked):
   - Name: `push_outbox_to_push`
   - Table: `push_outbox`; Events: **Insert** only
   - Type: **Supabase Edge Functions**; Edge Function: `push`; Method: POST; Timeout: 5000
   - HTTP Headers: press **Add auth header with service key**
   - **Create webhook**

## C. The app

8. GitHub › **Actions › Build Android APK › Run workflow** (branch `main`). After about 10 minutes, open
   **Releases › Latest demo build** and download `sukoon-demo-latest.apk` on the phone.
   This build is made by GitHub, with the same debug key, so it installs over 0.8.2.
9. On each phone: **Me › Turn on notifications** › Allow. A wali: **Tell me on this phone when there is news**.
10. Test with the app closed: send a message from the other phone. The lock screen should show only
    "Sukoon — Someone messaged you". At 8 PM a phone with notifications on shows "Your daily review is waiting".

## 0.8.5: sound and pop-up (do this once after merging 0.8.5)

Notifications now use their own Android channel, "Sukoon", with high importance, so they make a sound and pop up over the screen like a chat message.

1. **Edge Functions › push › Code**: replace all the code with the new `supabase/functions/push/index.ts`, then **Deploy**.
2. Install the 0.8.5 APK. Open Me and switch notifications **off and on again** once, so the phone makes the new channel.
3. If a phone still shows no pop-up: Android **Settings › Apps › Sukoon › Notifications › Sukoon** and check that "Pop on screen" and "Sound" are on. Some phones (Xiaomi, Oppo, Vivo) keep these off for new apps.

## What each notification says (fixed in `supabase/07_push.sql`, no names ever)

| Event | Who | Words |
|---|---|---|
| Someone is interested (not yet mutual) | the person | Someone is interested in you |
| Interest became mutual | both | You have a new mutual interest |
| Both said "take it further" | both | There is news on one of your shared paths |
| Your wali approved | the person | Your wali has answered |
| Both wish to take it to the families | both | There is news on one of your shared paths |
| Same, for each wali | the wali | There is news about the person you stand beside |
| A new request | the wali | You have a new request |
| A new message (at most one every 2 minutes) | the other person | Someone messaged you |
| Daily review (made on the phone, 8 PM) | the person | Your daily review is waiting |

## 0.8.9: every message notifies again, with a count (D-74)

1. **SQL Editor › New query**: paste the whole of `supabase/10_push_count.sql` › **Run**.
   Expected result: "Sukoon step 12 is in place: every message is announced again, with a count."
2. **Edge Functions › push › Code**: replace all the code with the new `supabase/functions/push/index.ts` › **Deploy**.
   (Without this step the words still get the count, but the app icon number does not.)
