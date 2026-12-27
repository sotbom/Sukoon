---
title: Technology Stack
type: technical
baseline: v0.7.0
updated: 2026-11-19
---

# Technology Stack

| Layer | Choice | Version / detail | Why / note |
|---|---|---|---|
| App code | Plain HTML, CSS, JavaScript (ES modules) | no framework, no bundler, no TypeScript | Owner is not a developer; edit-and-run with no build step. All content is in data files |
| Routing | Hand-written hash router in `app.js` | `#name-id` | Works in Android WebView and as a web link |
| UI helper | `h()` DOM builder in `dom.js` | `html:` prop sets innerHTML before children are appended | Used with **text-only** values for another person's data |
| Local storage | `localStorage` key `sukoon.state.v1` | JSON | Behind `store.js` so it can be swapped |
| Device encryption | Web Crypto: AES-256-GCM, PBKDF2-SHA-256, 310,000 rounds | `vault.js` | Password-derived; no recovery |
| Quick unlock | `@capgo/capacitor-native-biometric` ~8.9.3 (Android Keystore, BiometricPrompt) | `quick.js` | PIN or fingerprint keeps the vault key on the phone; Android app only (D-93) |
| Native wrapper | Capacitor | `@capacitor/core, android, app, haptics` ^8.0.0; CLI ^8.0.0 | App id `app.sukoon.prototype`, name Sukoon; `webDir: www` |
| Backend | Supabase (managed Postgres + Auth + Data API) | free plan for the pilot | Project created with: Data API on, "automatically expose new tables" off, automatic RLS on |
| Auth | Supabase Auth, email+password with a placeholder email derived from the ID | Confirm email **off**; anonymous sign-ins **off** (Source: owner report, 15 Nov) | No real email or phone is collected |
| Database logic | SQL + PL/pgSQL functions (`security definer`) | Postgres version on the owner's Supabase project: **Unknown** (Claude did not read the project settings). Local tests use PostgreSQL 16. | Rules live here |
| Fonts | Lora (reading, display), Poppins (controls), Scheherazade New (hadith), Noto Nastaliq Urdu (Urdu names) | bundled in `www/fonts` | SIL Open Font License |
| Qur'an font | KFGQPC Hafs 3.0 | bundled in `www/fonts`, unchanged | King Fahd Complex licence: free to use and distribute, not to change or sell |
| Graphics | Hand-drawn SVG in `art.js` | no image assets except icons and 8 demo portraits | Lantern, arches, rosette avatars, scenes |
| Sound | Web Audio API, synthesised | `sound.js` | No audio files; pentatonic bell taps, singing bowl, ambience |
| Build (Android) | GitHub Actions: Node 22, Java 21 (Temurin), Gradle via Capacitor | `build-apk.yml` | Debug APK, public debug key |
| Build (web) | GitHub Pages workflow | `deploy-web.yml` | Optional |
| Tests | Node ≥ 22 built-in test runner; Playwright + Chrome; PostgreSQL 16 | see [[System_Architecture]] and [[Release_Checklist]] section C2 | Playwright is **not** in `package.json` (supplied by Claude's workspace) |
| Offline (web only) | Service worker `sw.js`, network-first, cache `sukoon-v0.7.0` | skipped inside the Android app | |

## Runtime requirements

- Node ≥ 22 only for tests and the Capacitor CLI (`engines` in `package.json`).
- To view locally: `python3 -m http.server 8080 --directory www` then open `http://localhost:8080` (script `npm run serve`). On Windows, any simple static server also works. Assumption: Python must be installed for `npm run serve`.

## Dependencies (`package.json`)

Runtime: `@capacitor/android`, `@capacitor/app`, `@capacitor/core`, `@capacitor/haptics` (all ^8.0.0). Dev: `@capacitor/cli` ^8.0.0. **No other third-party code**; Capacitor's runtime is copied to `www/js/vendor/capacitor-core.js` by the build (git-ignored).

## Environment facts that affect work

- The **Android SDK was never available to Claude**; the Gradle build only runs on GitHub. APKs sent in chat were repackaged by script.
- Claude's workspace cannot reach the owner's Supabase project; the owner runs real checks.
- Supabase project URL and the **publishable** key are in `www/js/config.js` (public by design; the database rules protect data). The secret key and database password are **never** shared with Claude and must not be written anywhere in this vault.

## Choices not made yet

Realtime/push method (Supabase Realtime vs polling vs Firebase push); end-to-end encryption protocol (E2EE) for the conversation; identity-verification provider; hosting for a production admin console; analytics (none planned: "do not add tracking").
