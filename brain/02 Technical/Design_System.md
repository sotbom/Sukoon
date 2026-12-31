---
title: Design System
type: technical
baseline: v0.7.0
updated: 2026-12-27
source: www/css/app.css (tokens at the top), www/js/art.js, www/js/sound.js, www/js/guide.js
---

# Design System

Working name of the look: **"Fajr sky"**: a pale lavender mist, deep indigo ink, brass accents, and seven pastel lights.

## 1. Principles (from the owner and blueprint)

- **Calm and unhurried.** Mist between screens, soft sounds, nothing flashing. Reduce motion and sound can be switched off (Me → How it feels). The app also respects the system "reduce motion" setting.
- **Reward effort, never rank people.** No hearts, lives, streaks, leaderboards, scores or percentages. Comparisons are sentences ("You both chose…").
- **Values before faces.** Geometric "rosette" avatars stand in for photos; photos only after separate mutual consent.
- **One thing at a time.** One question per screen; every sensitive question skippable.
- **Plain, warm, respectful voice.** The guide speaks like a kind elder; a sentence for each stage; no pressure, no moralising. Exits are phrased as "come to rest" / "step back respectfully".
- **Graded, not binary.** Sliders have seven phrased positions.

## 2. Colour tokens (`:root` in `app.css`)

| Token | Value | Use |
|---|---|---|
| `--mist` | #F4F2FA | page background |
| `--mist-2` | #ECE8F6 | soft panels |
| `--paper` | #FFFFFF | cards |
| `--ink` | #2B2850 | main text, primary buttons |
| `--ink-2` / `--ink-3` | #5C5980 / #6B678F | secondary / tertiary text (both at least 4.5:1 on `--mist`; checked by `tests/design.test.mjs`) |
| `--line` | #E2DEEF | borders |
| `--brass` / `-2` / `-deep` | #B48A48 / #D9BC84 / #8A672B | accents |
| `--ok`, `--ok-soft` | #2F8153, #E2F4E8 | positive |
| `--warm`, `--warm-soft` | #A9631A, #FCEFD9 | caution |
| `--rose-deep` | #B4475E | danger buttons |

### The seven lights (`art.js` palette: main / soft / deep)

| Light | Urdu | Meaning | Colour | Main | Deep |
|---|---|---|---|---|---|
| Niyyah | نیت | Intention | rose | #EC8A9B | #B4475E |
| Aaina | آئینہ | Seeing yourself | apricot | #F2A265 | #B5651F |
| Guftagu | گفتگو | Conversation | honey | #E6B93F | #94700F |
| Sulh | صلح | Repair | sage | #74C492 | #2F8153 |
| Ghar | گھر | Home | aqua | #58BFCB | #1F7F8B |
| Deen | دین | Faith together | peri | #7C97E8 | #3C56B0 |
| Ufuq | افق | Horizon | lilac | #AA8BE3 | #6A47B5 |

The path climbs from the bottom of the screen upward, one lantern per light, lit in order.

## 3. Typography

- **Lora** (serif, often italic): reading text, headings, the guide's voice. **Poppins** (sans): controls, labels. Both bundled (no network fonts in the app). Base 16 px, line-height 1.5.
- **Urdu**: the `.ur` class uses Noto Nastaliq Urdu, bundled from 0.16.1. Full Urdu UI is not built (only the names of the lights).
- **Arabic** (D-112): `--quran` (KFGQPC Hafs 3.0, the Quran.com style) is only for Qur'an verses, in the King Fahd Complex's own spelling: copy verses from its text, never retype them. `--arabic` (Scheherazade New) is for hadith and any other Arabic.

## 4. Layout

- Mobile first; `#app` max-width 480 px, centred on wider screens with a soft gradient backdrop. Tested at 390×844 and 320×640 (no horizontal overflow). No test exists for a desktop width, so the desktop layout is **Unknown**.
- Bottom **tab bar**: Path · Review · Explore (lock icon until unlocked) · Journal · Me. Hidden on inner screens.
- **Bottom sheets** (rounded 30 px top corners) for choices and confirmations; **toasts** for brief notes.
- Safe-area insets honoured (`--sat`, `--sab`); `--vvh` follows the keyboard.

## 5. Components (class names in `app.css`)

Buttons `.btn`, `.btn-primary`, `.btn-quiet`, `.btn-danger`, `.btn-link` (min height 54 px) · options `.opt` · person card `.pc` · sheet `.sheet` · tabs `.tab` · live/real-person blocks `.live-state`, `.quiet-details`, `.tg-row.sealed` (0.7) · fine print `.fineprint` · guide card.

## 6. Motion

- **Mist** (`#mist`): five soft clouds roll across on every screen change (200 ms before the swap); between two tabs it is thinner and quicker (`#mist.light`, 0.17.0). Replaced by a plain fade in "still" mode.
- **Ripple** where a finger lands on buttons/options; word-by-word question reveal; small horizon scenes; lantern lighting.
- Haptics through Capacitor on Android (light/medium).

- **Sunrise** (`sceneDawn()`, `.l-dawn`, 0.17.0, D-114): hills in the light's colour at the foot of a lesson. The sun climbs with `--p`, the share of steps done. Behind reading steps only the hills show; a step with its own scene hides it.
- **Sheets** close when the grip is pulled down, the same as a tap outside.
- Every `@keyframes` name must be used once: a second one silently replaces the first (tested).
- The names on the path sit under a pointed arch (`.j-arch`), like every other drawing.

## 6a. The living sky (0.20.0, D-117)

- `sun.js` works out the sun for the region in Me (no location permission; no region: the middle of Pakistan; "Outside Pakistan": usual hours on the phone's clock).
- `sky.js` holds the colours (`LOOKS`) and sets them as CSS variables on `<html>` every minute, blended between two times of day. `html.dark` in `app.css` holds the other night colours. `data-sky` names the time of day.
- Twice a day the writing changes between dark and light. That is one 4-second fade (a plain switch in Stillness).
- **Rules for new styles:** no fixed white, cream or lilac. Cards `--paper`, see-through white `rgba(var(--w), x)`, warm notes `--cream…`, main button `--btn` with `--on`, words on any filled colour `--on`. In drawings, `PAL.dk` is the fixed dark shade; `PAL.soft` and `PAL.deep` change at night.
- From noon to sunset no colour of the sky, writing or buttons may be blue (tested). The lights keep their own colours.
- Text must reach 4.5:1 at every minute (the faintest 4:1), tested.
- Setting `S.settings.sky`: `day`, or `twilight` … `midnight`, or `plain`. The last colours are kept in `localStorage` (`sukoon.sky`) so that opening at night does not flash white.

## 6b. Rows, Me and Settings (0.21.0, D-118)

- A screen with the class `set` uses the rows of `components/rows.js`: `row` (goes somewhere or does something), `switchRow`, `card` (a group with an optional title) and `foot` (a line under a card).
- A tile is a rounded square of 38 px with a white icon on the dark tone (`dk`) of one of the seven light colours. Tiles belong to lists of places; rows inside a page have none.
- The second line of a row that opens a page says what is chosen now.
- A new part of Settings is one entry in `PAGES` and one row on the first page, with the same name in `data-to`.

**Me (0.22.0, D-120).** Me shows the person, not a list: the picture with the star of the name behind it, the lights, the own words in the serif face, two tiles, then at most a few rows. Before adding a row to Me, look for its place in Settings, in the inbox or on the picture. Red (`--rose-deep`) on the inbox and on the tab means only one thing: the Sukoon team has written.

## 6c. Woman or man (0.21.2, D-119)

Pink `#E85D9C` for a woman, blue `#3F86E8` for a man, the same by day and night. A border only, never a dot. `genderEdge(g)` colours the border of a name card or a round picture, `genderSay(g)` is the word for a screen reader, `genderMark(g)` is the word inside the same border, for a screen about one person. Never use the colour without a word or a screen-reader label.

## 6d. Swiping between lesson cards (0.21.3, D-122)

- `lesson.js` makes each card once and keeps it (`views`), so an earlier card comes back with its answers, feedback and text. `idx` is the card on screen, `far` the furthest card reached with the buttons. A card that is off the screen stands still: its timers and sounds wait.
- Swipe right: back, first through a story's pages or a set of flashcards. Swipe left: forward, up to `far`. Beyond it the card pulls like elastic, a short message says what to do, and `.l-glow` marks the buttons for 2.6 seconds.
- A new kind of step says what it needs with `api.need('Choose an answer', '.opt')`. A step with pages of its own gives `api.onSwipe({ back, forward })`. A step whose choice is kept only by the button calls `api.changed()`, so a swipe cannot lose the change quietly.
- The slider, and a note being written, keep their own sideways movement.
## 6d. The page of a light (0.22.1, D-123)

- `#light-<id>` (`screens/light.js`): the lantern and name at the top, then each lesson as a card with its picture on alternate sides, joined by a dotted thread in the light's colour. Every new lesson needs one line in `content/about.js` (a unit test checks).
- `place.js` remembers the lesson or lantern last opened. A screen that lists lessons should open there, not at the newest lesson.

## 6e. The ring of lights, and resting on a card (0.23.0, D-121)

- `lightString(n, { centre })` in `light-string.js` draws the lights of a person. `play()` runs ring, string, beads, ring (7 seconds a turn); `settle()` closes it from wherever it is. Lit pieces have the colour of their light, the others `--unlit`.
- `watchRest(scroller, cards)` in `rest.js` gives one card attention: `.is-rest` (screen still for 0.9 second), `.is-held` (finger on it for 0.34 second), `.is-open` (its `.pc-more` part is open). It plays the `.ld` inside the card.
- The card on Me has the same ring without words, because the lanterns below it give the count.
- With "Reduce motion" the beads show at once and do not move.

## 6b. Story and passage pages (0.12.0, D-98)

- **Story** (`type: 'story'` in `journey.js`): pages turned one at a time. Each page can have a drawing (`spot` from `art.js`), a heading, text, a passage and labelled rows. "Next" turns the page, "Back a page" goes back; the last page shows the step's own button text.
- **Passage** (`type: 'verse'`, and `passage()` inside a read or a story page): a card with a tag (Qur'an, or Hadith in brass), the Arabic right to left in the `--quran` font (or `--arabic` for a hadith), the translation in italics and the reference. Every verse and hadith quoted must have all three.
- **Coloured marks:** `.pk` pink for Arabic terms and key phrases; `.hl-ap` green for an apology itself and `.hl-ac` blue for taking responsibility (`ap()` and `ac()` in `journey.js`).
- Drawings keep the rule of no faces or figures, so prophets and companions are never drawn.

## 7. Sound (`sound.js`)

All synthesised: D-major pentatonic bell taps, a singing bowl when a lantern is lit, mist whoosh, success tone; an **ambience engine** for the weekend slider that blends crickets/grasshopper/breeze (quiet end) into synthetic chatter (busy end) as the slider moves. Measured by test (present, quiet, no clipping, exactly silent when off). Nobody has listened to it, and the owner has not confirmed it. Source: earlier session record. Fallback plan: two licensed recordings cross-faded.

## 8. Accessibility (state)

Implemented (Source: code): `aria-live` on messages, `aria-label`s on inputs, `:focus-visible` outline, reduce-motion and sound switches, large tap targets. Unknown: the app was not tested with a screen reader. No high-contrast mode; contrast is measured for the text colours only; English only.

## 9. Brand

"Sukoon" (calm) is a **working title**; the blueprint says no brand is final. To rename: `www/js/content/brand.js`, `capacitor.config.json`, `www/manifest.webmanifest`, the `<title>` in `www/index.html`. App icon is a lantern; splash screens generated by `tools/make-assets.mjs` into `android-overlay/res`. Demo portraits (8) are stock images from Random User Generator, for the photo-reveal demo only (`docs/DEMO_PHOTO_SOURCES.md`); replace before any public release.

## 10. Rules when adding screens

1. Colours and spacing from tokens only. 2. Never put another person's text through `html:`; use text nodes. 3. Every new step type or screen must work with sound off and motion reduced. 4. No ranks, counts of "matches", or urgency language. 5. Sensitive items default to private.
