# Sukoon 0.2 — your words, your name, mutual face reveal

This update continues the supplied Sukoon interface and Capacitor app. It does not replace the learning path with the earlier native Java prototype.

## What was already there, and what was missing

The original **Me → My discovery card** displayed selected lesson answers, with age-band/region controls. The prospect introductions and hopes were hardcoded fictional biographies. There was no editor for your own equivalent introduction/requirements. “Choose another name” merely picked randomly from 14 × 14 words. Photo reveal was an informational placeholder.

## Try the new features

1. **Choose your name:** in welcome setup or **Me → Choose another name**. Search and select one of 64 adjectives and one of 96 elements (6,144 combinations before sample-name exclusions). Quiet Jasmine and Still Kinnow are supported. “Surprise me” remains optional; Cancel leaves the old name unchanged. Names used by the fictional sample prospects are reserved within this demo. Server-wide uniqueness is not implemented.
2. **Write your introduction:** **Me → My introduction & requirements**. Edit a short daily-life description, introduction, hoped-for life, essential requirements and flexible preferences. Each text field has an independent **Show on my discovery card** switch, off by default. Unsubmitted edits are retained as private drafts; Save applies the changes and selected visibility.
3. **Answer practical expectations now:** the same editor includes living arrangements, relocation, children, work/study, money, household work, online photos, family participation and faith at home. These update the same preferences as the learning path without marking lessons complete. Their visibility is controlled in **My discovery card**. Narrative requirements are discussion text, not automated hard filters.
4. **See yourself as a prospect:** **Me → See myself as a prospect**, or **Save & preview as a prospect**. Shows both an introductions-list card and the opened profile. Only approved fields appear. Journal, private drafts, demo portrait, name/contact identity data and hidden narratives are excluded. This is a preview, not online publication.
5. **Choose a demo face:** **Me → My demo photo**. Pick one of eight bundled stock portraits. No personal upload is enabled. The images are illustrative only; the pictured people are not Sukoon members or the fictional biographies.
6. **Try revealing faces:** enable **Me → Unlock everything** if needed. In Explore, express interest in a sample prospect who likes back (for example Quiet River or Steady Cedar), then open the shared space. In **Reveal faces, together**, agree to that introduction's request. Faces remain hidden. Expand **Prototype: simulate their response** and choose agreement or decline. Only mutual interest plus both demo permissions reveals the pair.
7. **Withdraw or change:** withdraw your permission, simulate their withdrawal, change/remove your own demo photo, or end the introduction. Relevant access is cleared. A grant for one introduction does not reveal photos to others. Changing the source photo resets every photo grant so it cannot silently replace an image already approved.

## What remains simulated

There is no second connected user, identity verification, real discovery publishing, server authorization or secure photo delivery. Stock images are bundled and can be inspected outside the interface. Hiding the image in the UI is not production access control. No screenshot/copy revocation guarantee is made. Existing written-answer exchange still uses prewritten sample replies.

Storage remains unencrypted localStorage, as in the supplied prototype. Use fictional test information. The existing local-state key and app ID are preserved, and new defaults are merged into old profiles without discarding lesson progress/journals. Upgrades still depend on installing with the same signing identity and app ID. The supplied public demo signing key is retained; it is not a production key.

## Build / tests

- `npm ci` uses the added lockfile; `npm test` runs state/privacy regression tests.
- `tools/configure-android.mjs` keeps Android's version aligned with package.json after `npx cap add android`.
- GitHub Actions now runs the state tests before wrapping/building. Existing APK artifact/latest-demo-release flow is preserved.
- Optional browser tests: install Playwright in your development environment, install its Chromium browser, then `node tests/browser-smoke.mjs`. `PLAYWRIGHT_MODULE` and `BROWSER_EXECUTABLE` can select an existing installation.
- The bundle's APK is a debug-signed testing build; use a private release signing key before production.

See VALIDATION_0.2.md for what was actually checked and DEMO_PHOTO_SOURCES.md for asset provenance.
