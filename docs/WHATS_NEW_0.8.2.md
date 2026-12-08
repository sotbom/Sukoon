# Sukoon 0.8.2 — real photos, shown only when both agree

The rules are in the database: `supabase/06_photos.sql` (setup step 8). The app only asks and shows.

## Before you test

Run `supabase/06_photos.sql` in Supabase > SQL Editor > New query (after 01 to 05). Expected result:
"Sukoon step 8 is in place: real photos, shown only when both agree." Safe to run twice.

## What is new (D-61)

1. **My photo** (Me › My photo): add, change or remove a clear, recent photo of yourself. The phone makes it small
   (at most 640 pixels) before it is sent. Changing or removing it withdraws every agreement you gave.
2. **Reveal faces, together** on a real shared path: each person presses "Agree to reveal". A face appears only when
   **both** have a photo and **both** agreed. You are not told that the other agreed until both faces appear.
   Either person can withdraw, and the faces are hidden again at once.
3. A photo **never** appears in Explore, and a closed or blocked introduction shows no face.
4. **No demo photos.** The sample portraits and the demo photo flow are removed. Sample people have no photo.

## Not yet

- Notifications while the app is closed (v0.8.3, built by GitHub Actions, D-55).
