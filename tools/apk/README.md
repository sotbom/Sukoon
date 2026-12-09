# How APKs are built until v1.0 (`repack.py`)

**Why this exists:** Claude's workspace has no Android SDK. So Claude does not build the APK with Gradle. It takes an earlier APK, replaces the web files inside it (`assets/public/`), patches the version name, and signs it again with the same debug key. The result installs over the old app, because the signing key is the same.

**Limits:** it can change only web files (`www/`). It cannot change native code, Android resources or plugins, and it cannot remove files. **From 0.8.3 the APK is built by GitHub Actions** (D-55), because notifications need native plugins.

## What you need
1. Python 3 and the `cryptography` package (it was version 50.0.1 in the workspace that made the APKs).
2. The base APK: the last debug APK (for example `Sukoon_v0.7.0_Debug.apk`). APKs are not stored in git; keep them outside the repo or attach them to a GitHub Release.
3. The `www` folder of the new version (in this repo).
4. The debug keystore: `android-overlay/debug.keystore` in this repo. Its password is the standard debug password. It is written in `repack.py`. It is a public debug key, not a secret.
   - Certificate check: the SHA-256 of the signing certificate begins `d0b031ad`. If a new APK shows a different certificate, Android will refuse to update the app. Uninstall once and reinstall.

## Commands
```
python3 -I repack.py verify Sukoon_v0.7.0_Debug.apk
python3 -I repack.py <base.apk> <www folder> <debug.keystore> <out.apk> <old version> <new version>
python3 -I repack.py verify <out.apk>
```
Always run `verify` on the original APK first. If it accepts the original, its verdict on the new APK means something. Then give the owner the new APK and its SHA-256 checksum.

## Known status
- The 0.7.0 APK was checked by this script. **No one has installed it on a device yet** (owner report, 18 Nov).
- The script was added to the project on 7 Dec 2026 (it was only in the handoff package before).
