---
title: System Architecture
type: technical
baseline: v0.7.0
updated: 2026-11-19
---

# System Architecture

## 1. The big picture (simple words)

There are **two places** where information lives:

1. **On each phone.** The learning app, lessons, flashcards, journal and the person's own answers. When a password is set, all of it is **encrypted** with that password.
2. **On the server (Supabase).** Only what must be shared between people: the account, the chosen name, the gender, the card the person chose to show, the interests, the seven written answers, the "take it further" choices, the wali invitations and requests, and the no-wali declarations.

The phone **asks**; the database **decides**. Every rule between two people is inside the database as a function.

```mermaid
flowchart LR
  subgraph Phone[Phone - Android app or web link]
    UI[Screens www/js/screens]
    ST[store.js state] --> VA[vault.js AES-256-GCM]
    LV[live.js real people] --> SV[server.js]
    SP[shared-path.js rules + stages]
  end
  SV -- HTTPS + publishable key + person's token --> SUP
  subgraph SUP[Supabase]
    AU[Auth: ID-as-email + password]
    API[Data API PostgREST]
    DB[(Postgres + RLS + functions)]
    AU --> DB
    API --> DB
  end
  GH[GitHub Actions] -- builds --> APK[Debug APK]
```

## 2. Client (the app)

- **Plain HTML, CSS, JavaScript modules, no framework, no build step.** Everything is in `www/`.
- `index.html` loads `js/app.js`, which handles start-up, the hash router, the tab bar, the mist transition, the Android back button.
- **State:** one object `S` in `js/store.js`, saved to `localStorage` under `sukoon.state.v1`; when a password exists, saves go through `js/vault.js` (AES-256-GCM, key from PBKDF2-SHA-256 with 310,000 rounds, random salt; key never stored). Forgotten password = local data cannot be recovered. **From 0.8.6:** each sign-in ID has its own box (`sukoon.vault.v1:<ID>`, `sukoon.vault.data:<ID>`; the list in `sukoon.accounts`, the open one in `sukoon.active`; 0.8.5 boxes move there on first start, D-70), and `js/backup.js` keeps a locked copy of the same box on the server (`09_backup.sql`, D-69): sent when the app goes to the background and every 5 minutes if changed; restored at sign-in on a phone without that account. The session and the notification token are left out of the copy.
- **Quick unlock (0.10.3, D-93):** `js/quick.js` with `js/screens/quickui.js`. With the password just typed, `vault.keyBytes()` gives the vault key's 256 bits (PBKDF2 deriveBits, checked against the box). Fingerprint: the bits are kept by the Keystore plugin behind a biometric check (`setData` with BIOMETRY_CURRENT_SET; a new fingerprint cancels it). PIN: a random device secret is kept by the Keystore (`setData`, no biometric); the bits are locked with PBKDF2(PIN + device secret, 200,000 rounds) in `sukoon.quick.v1:<ID>`; 5 wrong PINs delete both. A password change, signing out, removing the password or erasing the account turns it off. With it on, returning after 5 minutes in the background locks the app. Not offered in a browser (no Keystore).
- **Server calls:** `js/server.js` uses plain `fetch` to Supabase's sign-in and data endpoints (no library). Sign-in ID `SK-XXXX-XXXX` is turned into a placeholder address `sk-xxxx-xxxx@<placeholder domain>.invalid`; nobody ever sees or receives mail there.
- **Real people layer:** `js/live.js` calls the database functions, **cleans** every text from another person (`peerFrom`), and **mirrors** the result into the same shapes the screens already used for sample people: `S.people['u-<uid>']`, `S.shared['u-<uid>']`, `S.live.peers`. Real ids start with `u-` (`isLive(id)`).
- **Rules and stages:** `js/shared-path.js` holds the staged logic (what to show next); for real people it only **mirrors** server state (`mirror()`), and it refuses to simulate anything for them.
- **Content as data:** `js/content/journey.js` (curriculum), `taaruf.js` (profile questions), `together.js` (seven shared questions), `people.js` (12 sample people, comparison logic), `names.js`, `brand.js`.
- **Look and sound:** `css/app.css` (tokens at top), `js/art.js` (all graphics as SVG), `js/sound.js` (all sounds synthesised, no audio files), `js/guide.js`.
- **Security in the client:** text from other people is shown with `textContent` only (no HTML), after cleaning; the database also rejects `<>&"` backtick, backslash and control characters in names.
- **Updates from the server:** polling only (30 s / 20 s / manual).

## 3. Server (Supabase)

- Postgres with **Row Level Security on every table**. Direct table access is minimal; most access goes through `security definer` functions with `set search_path = ''` and explicit `grant execute to authenticated`; the `anon` (not signed-in) role gets nothing.
- Authentication: Supabase Auth with email+password where the "email" is the placeholder; **Confirm email is off**, anonymous sign-ins off. Source: owner report, 15 Nov (see the server setup log in the project notes).
- Details of tables and functions: [[Database_Documentation]].
- No Edge Functions, no Storage buckets, no Realtime, no cron jobs are used in v0.7. Source: code (no code references them). From 0.8.3 the Edge Function `push` sends notifications; from 0.12.1 the Edge Function `signup` creates every new account after a Cloudflare Turnstile check (D-99), and Supabase's own sign-up is off. From 0.15.0 (D-109) the Edge Function `release` (called only by the GitHub workflow "Publish an app update", with a token) puts app updates in the public Storage bucket `app-updates` and records them in `app_releases`; `www/js/update.js` asks `app_update()` on opening and installs a live update (`@capgo/capacitor-updater`, no Capgo cloud) or a new APK.

## 4. Build and delivery

- **Android:** GitHub Actions workflow (`.github/workflows/build-apk.yml`) runs `npm test`, copies the Capacitor runtime, creates the Android project with `npx cap add android`, applies icons/splash from `android-overlay/`, builds a **debug APK** signed with the public debug key in `android-overlay/debug.keystore` (named in `build.gradle` by `tools/configure-android.mjs` and checked after the build since 0.8.6, D-68), and publishes it to Releases. Source: owner report, 18 Nov: the pipeline built v0.3.0 and worked; since 0.4 it has not been used, and it will not be used until v1.0 (decision D-25).
- **Web:** `deploy-web.yml` publishes `www/` to GitHub Pages. Unknown whether it is enabled (not needed until after v1.0).
- **APKs Claude delivered for 0.3-0.7** were produced by **replacing the web files inside an earlier APK and re-signing** (script `repack.py`), because Claude's workspace has no Android SDK. They were verified by script and the owner installed earlier ones; the **0.7.0 APK has not been installed on a device by anyone yet**. This is a stop-gap; the GitHub build is the proper route.
- **Preview:** a hosted web preview artifact (no service worker, placeholder portraits) exists for quick viewing.

## 5. Data flow: two people meet (v0.7)

1. A (woman) and B (man) each tick three boxes → `PATCH profiles.visible = true` (after `pushProfile` refreshes the card).
2. `discover()` returns the other gender's visible cards, excluding people with whom there is already a path.
3. B presses interest → `express_interest(A)`: inserts `interests` row (secret). If A already pressed, a `paths` row is created in the same transaction (with an advisory lock so simultaneous presses still find each other).
4. Each writes the lights with `seal_light`; `path_lights` returns the other's text only for lights both sealed.
5. `choose_further(yes/no)`; `path_state` exposes the other's choice only once both answered.
6. Wali: seeker creates a `wali_requests` row whose `ref` is the path id; the wali answers via `answer_wali_request`. Or `declare_no_wali` + `proceed_without_wali`.
7. `end_path` closes the path for both people.

## 6. Security model (current)

| Protected well | Weak or missing |
|---|---|
| Rules enforced in the database, not trusted from the phone | Server/admin can read cards, sealed answers and no-wali reasons (plaintext; stated honestly in the app) |
| Interest secrecy, reveal-after-both, privacy of "yes" (Tested: 109 SQL checks) | No identity verification; 18+ and "free to marry" are self-declared |
| Another person's text can't become markup | Open sign-up; no abuse reporting, blocking or admin tooling |
| Device data encrypted with password | Anyone can register a second account as "wali" for themselves |
| `anon` role denied everything | Names are not unique (impersonation by look-alike names) |

Full list in [[Bugs_and_Known_Issues]].

## 7. Testing architecture

- `tests/*.test.mjs` (Node's built-in runner): rules, cleaning of another person's card, stage logic, slider bands, features.
- `supabase/tests/03_paths.test.sql` + `harness.sh`: builds a **local Postgres** with a stand-in `auth` schema, loads scripts 01-03, then runs 109 checks (must run on a freshly built database).
- `tests/supabase-shim.mjs`: a stand-in for Supabase's web interface that forwards each request to the local Postgres with the right role and user id.
- `tests/browser-two-phones.mjs`: Playwright with three browser sessions (a woman, a man, her wali) against the shim; walks the whole v0.7 flow and fails on any JS error or refused call.
- `tests/browser-smoke.mjs`, `tests/browser-path.mjs`: the on-device journey and samples in headless Chrome at phone size.
- Limit: none of these touches the **real** Supabase project, and CI runs only `npm test`.

## 8. Planned architecture not yet built (from the blueprint)

End-to-end encrypted conversation; server-side identity verification events; an anti-duplicate uniqueness token; an audited admin/trust-and-safety process; encrypted storage for any third-party contact; retention/deletion jobs. See [[Next_Steps]].
