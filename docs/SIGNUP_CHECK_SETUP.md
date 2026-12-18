# Bot check on new accounts: setup (0.12.1, D-99)

Sukoon asks Cloudflare Turnstile to check that a **person** is creating a new account. Signing in is never checked.
Most people see nothing; sometimes Cloudflare shows one box to tap.

How it works: in Supabase, ordinary sign-up is switched off. A new account is made only by the Edge Function
`signup`, which first asks Cloudflare whether the check passed. Then the phone signs in as usual.

You need the Turnstile **Secret Key** (from the Cloudflare dashboard › Turnstile › widget "Sukoon sign-in").
Never paste it into a chat, a file or GitHub. The **Site Key** is already in `www/js/config.js` (it is public).

Do the steps **in this order**. Step 7 is the only one that can lock anyone out, and it is undone by switching it back.

1. **Supabase › Edge Functions › Secrets › Add new secret.**
   Name: `TURNSTILE_SECRET`. Value: the Turnstile Secret Key. Save.
2. **Edge Functions › Deploy a new function › Via Editor.** Name it exactly `signup`.
   Replace the sample code with the whole of `supabase/functions/signup/index.ts` from this repo › **Deploy function**.
3. In the function's **Details** (or Settings), turn **Verify JWT** (also called "Enforce JWT verification") **off**, and save.
   Why: a person creating an account has no sign-in yet. The Turnstile check is the gate instead.
4. Merge the pull request, then **GitHub › Actions › Build Android APK › Run workflow**.
5. Install the new APK on **every** test phone (over the old app).
6. On one phone, create a **new** test account. Expected: "Account created, and locked with your password."
   If it says something else, send Claude the exact words.
7. Only now: **Supabase › Authentication › Sign In / Providers** (the name can differ a little): turn **Allow new users
   to sign up** **off**, and save. From now on, nobody can create an account without the check, even with the public key.
   People who already have an account sign in exactly as before.

Do **not** turn on Supabase's own "Enable CAPTCHA protection": it would also check every sign-in.

## If something goes wrong

- "The check that you are a person did not pass": the secret in step 1 is missing or wrong, or the widget in Cloudflare
  does not list the hostname `localhost` (the Android app) or `sotbom.github.io` (the web version).
- "The account could not be created (401 …)": Verify JWT is still on (step 3).
- Nobody can create an account at all and you need it quickly: turn **Allow new users to sign up** back on (step 7).
  Old app versions then work again without the check.
