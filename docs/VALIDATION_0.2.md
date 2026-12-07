# Validation — Sukoon 0.2.0

## Completed

- Nine Node regression tests pass: old-state migration, name catalog/combinations, discovery field allowlist, one-sided interest rejection, pending permission, per-prospect isolation, decline/retry/withdrawal, replacing a photo and removing/ending access.
- Headless browser interaction test passes at a 390 × 844 phone viewport: name select/cancel; introduction/requirements editing; explicit visibility; preview; reload persistence; private draft restoration; pending/declined/accepted/revoked photo states; independent permissions for two prospects; preservation of existing lesson and journal data. No JavaScript page errors were observed.
- Narrow 320px viewport check passed without page-level horizontal overflow.
- Name picker, introduction editor, prospect preview and revealed-photo layouts were inspected as rendered screenshots with fictional test content. Screenshots are internal QA, not part of the bundle.
- Clean `npm ci` succeeded using the committed lockfile.
- Android debug APK compiled successfully using Capacitor 8, Java 21, Gradle 8.14.3 and Android SDK 36. Packaging verification confirmed version 0.2.0 (code 2), the original app ID, and byte-for-byte agreement between all 44 bundled web assets and the final source. APK and deliverable ZIP integrity checks passed.

## Not claimed

No Android phone/emulator interaction test or hosted GitHub Actions run was performed. The web interactions were tested in a headless Chromium browser. This is not production security validation, identity verification, real multi-user consent or encryption testing. All photo grants are demo UI state; assets and localStorage remain inspectable. The image models are not members and do not endorse the fictional biographies.

The production version still needs an authenticated backend, per-recipient authorization, revocation/expiration, protected image delivery, safe upload/moderation, identity verification, local encryption and device testing. Hiding a previously displayed image cannot erase copies someone retained.
