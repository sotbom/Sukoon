# Updates inside the app, with patch notes (D-109)

From 0.15.0, Sukoon updates itself. Nobody needs to download an APK from GitHub any more, except once (step 6 below).

## How it works, in plain words

1. A new version gets a short text of what is new: `release-notes/<version>.md` (for example `release-notes/0.15.1.md`).
2. When that file is merged into `main`, the GitHub workflow **Publish an app update** runs by itself. It packs the
   app and sends it to Supabase (the Storage folder `app-updates`, and one row in the table `app_releases`).
3. The next time anyone opens Sukoon, a sheet shows **"A new version of Sukoon"** with the notes, and two buttons:
   **Update now** and **Later**.
   - **A live update** (most updates): the new app files download in a few seconds, Sukoon restarts, everything stays.
     No reinstall. If the new version ever fails to start, the phone goes back to the version before by itself.
   - **A new APK** (only when the Android parts change, for example a new plugin or permission): Sukoon downloads the
     APK and opens Android's installer. Android always asks the person to tap **Install**. The first time, Android
     also asks to **allow installs from Sukoon**.
4. **Me › Check for updates** (and **Settings › Check for updates** for a wali) asks at any time.

Each file is checked against its SHA-256 fingerprint before it is used, so a damaged or changed file is never installed.
Only the Edge Function `release` can add an update, and only with the secret token. The Supabase secret key is never
put in GitHub.

## One-time setup (owner)

Do steps 1 to 4 **before** merging the pull request for 0.15.0. Merging starts the first publish.

1. **Make a token.** A long random text, at least 32 characters, that nobody can guess. For example, in Windows
   PowerShell: `[guid]::NewGuid().ToString("N") + [guid]::NewGuid().ToString("N")`. Copy it. Do not send it to anyone.
2. **Deploy the Edge Function `release`.** Supabase › Edge Functions › **Deploy a new function** › **Via Editor**.
   Name: `release`. Replace the example code with the whole of `supabase/functions/release/index.ts`. Press **Deploy**.
   Then open the function's **Details** (or Settings) and switch **Verify JWT** (Enforce JWT verification) **OFF**,
   and save. Expected: the function `release` is listed.
3. **Give the token to Supabase.** Supabase › Edge Functions › **Secrets** › Add: name `RELEASE_TOKEN`, value: the token.
4. **Give the same token to GitHub.** GitHub › the repository › Settings › Secrets and variables › Actions ›
   **New repository secret**: name `SUKOON_RELEASE_TOKEN`, value: the same token.
5. **Merge the pull request.** Two things happen by themselves:
   - Supabase runs step 31 (the table `app_releases` and the Storage folder `app-updates`).
   - GitHub runs **Publish an app update**: it builds the 0.15.0 APK and sends it, with the web files, to Supabase
     (about 10 minutes). Expected: Actions › Publish an app update › a green tick; in the summary,
     "Sukoon update 0.15.0". In Supabase › Table Editor › `app_releases`: one row, 0.15.0.
6. **Install 0.15.0 by hand, one last time,** on each test phone: GitHub › Releases › **Latest demo build** ›
   `sukoon-demo-latest.apk`, installed over the old app (nothing is lost). Older versions cannot update themselves,
   because they do not have this feature yet. From 0.15.0 on, every phone updates itself.

If step 5 fails, open the failed run and read the red line. "The repository secret SUKOON_RELEASE_TOKEN is missing"
means step 4; "The release token was refused" means the two tokens are not the same; "The Edge Function release is
not deployed" means step 2. After fixing it: Actions › Publish an app update › **Run workflow**.

## Each new version (Claude does this in the pull request)

1. Raise `"version"` in `package.json` and `version` in `www/js/content/brand.js` (the same number).
2. Write `release-notes/<version>.md`: plain text, one short line at the top, then points starting with `- `.
   At most 4000 characters. It is shown to everyone exactly as written.
3. If the Android parts changed (a plugin added or updated, a permission, `capacitor.config.json`, anything in
   `android-overlay/` or `tools/configure-android.mjs`): raise `"nativeVersion"` in `package.json` by 1. Then a new
   APK is built and phones are asked to install it. Otherwise the update is live, in seconds.
4. For an update that must not be put aside (a safety fix): make the first line of the notes file `required: yes`.
   Then the sheet has no **Later** button.

The owner merges; publishing is automatic. To publish again by hand (or to build an APK as well), use
Actions › Publish an app update › **Run workflow** (tick "Build a new APK as well" if wanted).
The workflow **Build Android APK** still works as before, for a test APK of any branch.

## Limits

- Supabase free plan: 1 GB of storage. The function keeps only the newest 3 versions and the newest APK (about 28 MB from 0.24.0, which carries the card reader).
  Downloads count toward the free plan's 5 GB a month (an APK is about 28 MB from 0.24.0, a live update about 1 MB).
- **Before the Play Store:** Google Play does not allow an app to install its own APKs. Remove the APK path
  (`REQUEST_INSTALL_PACKAGES` in `tools/configure-android.mjs` and the `apk` branch in `www/js/update.js`), and update
  through the Play Store instead. Live updates of the web files are allowed by Play's rules and can stay.
- The app's files in the Storage folder can be downloaded by anyone who knows the address. They are the same files
  that are inside every APK; nothing secret is in them.
