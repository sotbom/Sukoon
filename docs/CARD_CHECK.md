# The CNIC check on the phone (design)

Status: **In Progress** (D-125, D-126). The reading rules are written and tested on made-up cards. From 0.24.0 admins and testers can try it in
the app (Settings › Prototype controls › Check my card): nothing is saved or sent. The second test page read the owner's real card completely (1 Jan). Research and sources: https://claude.ai/artifact/Dk9Dd9JoKiMXCRiX2tD54v

## 1. What the owner decided (1 Jan 2027)

- The person takes a picture of both sides of their CNIC. The phone reads them, offline.
- An expired card is refused, with a request to renew it.
- The server receives only "ok" and a mark (a keyed hash) of the CNIC number. Never the number, a picture, a name or a date.
- The mark exists for one reason: to notice a repeat offender who makes a new account on any phone.
- In the app, the pictures must come from the live camera, never from the gallery. The test page may use gallery pictures.
- **Later, each needing its own work:** the live selfie, and checking a wali.

## 2. The steps

Rules: `www/js/cnic.js`. Each step answers `ok`, `no`, `unread` (take the picture again) or `unknown` (a kind of code
not seen before). Only `no` refuses a card, and it needs proof. With `unknown` the result is `partly`: the server part must send such a card to a person, never refuse it.

| Step | What is compared |
|---|---|
| number | 13 digits, in the 5-7-1 shape |
| gender | The letter on the card and the last digit (odd: man, even: woman). The letter may be unreadable |
| person | The card and what the person chose in Sukoon |
| adult | Date of birth: 18 or older |
| dates | Birth, issue and expiry are in a possible order |
| current | Not expired, by the day in Pakistan |
| code | The code on the back holds the CNIC number of the front |
| second | The number printed under the code is inside the code |

## 3. What is known about the cards, and what is not

| Card | Code on the back | Known |
|---|---|---|
| Older laminated CNIC | A long barcode (PDF417) | Public software can make such a code |
| Smart card, 2012 to August 2026 | QR code | The owner reports that it holds the CNIC number and the number under it. The owner's card confirms it: 26 digits, which are the CNIC (13), the number under the code (12) and one more digit, whose meaning is not known. One card only: others may differ |
| New card, from 14 August 2026 | QR code signed by NADRA | No public key was found, so the signature cannot be checked yet |

A code of a kind the app does not know gives `unknown`, never `no`. The code says `no` only when the back shows another CNIC, printed and also inside the code.
A person can therefore avoid that `no` with a made-up code, but gets `partly`, which a person looks at. More real cards are needed, above all a new one.

**The reader.** The first page used Tesseract. It read simple made-up cards, but on the owner's real card (1 Jan) it found neither
the number nor the dates. So 24 harder made-up cards were made: printed pattern, small print, Urdu lines, tilt, shade, glare and a
table behind the card. Cards read completely (every step `ok`):

| Reader, both offline and open source | Whole photo | Cropped to the four corners |
|---|---|---|
| Tesseract | 6 of 24 | 0 of 24 |
| **PaddleOCR, small models (Apache 2.0): chosen** | 0 of 24 | **24 of 24** |

- The corners were placed up to 2% of the card's width away from the right spot, like a finger would.
- Without the crop, PaddleOCR read a wrong number on 4 cards. So the page does not start until all four dots are moved.
- These are still made-up cards. Real ones will be harder.

## 4. What "ok" proves

It proves that the picture shows a card whose parts agree. It stops typing errors, invented numbers and careless fakes. Section 4b adds signs of a copy.
It does **not** prove that NADRA issued the card, or that it belongs to the person holding the phone:

- Anyone can make a QR code. A careful fake, with the same numbers in all three places, passes.
- A relative's genuine card passes, until there is a selfie check.

So the app may say "Card checked on this phone". It must never say "verified by NADRA".

## 4b. Is it the original card? (0.25.0, D-127)

Rules: `www/js/card-original.js`. Many people keep colour copies for honest reasons, so a failure asks for the original and accuses nobody.

| Sign | What is compared | Stops |
|---|---|---|
| place | The number beside the date of birth, and the issue date beside the expiry date in the row below | A list on paper |
| colour | The picture is not grey | Black and white copies, ink on white paper |
| shine | 28 small pictures while the card is tilted. Squares of the card that turn from one clear colour to another | Colour copies, screens |

**Why the tilt should work.** The owner reports a flag and a map on both sides that turn from green to gold (2 Jan 2027). The EU's
register of documents lists, on the front of the card issued from 2012, an ink that "shifts from gold to green depending on the angle
of view" and a hologram-like mark: https://www.consilium.europa.eu/PRADO/EN/PAK-BO-02001/index.html

**What is not known.** Whether the laminated cards before 2012 and the cards made since August 2026 have the same marks: no
published description was found. A card with a code we do not know is never held to `place` or `shine`.

**Results, on made-up cards only.** Squares that changed (the limit is 10): originals 25 to 62, flat copies 0 to 3, glossy copies 0 to 5.
Real ink may be fainter, and no real card or copy has been measured. The limits are first guesses: set them from "Copy the test numbers".

**How often a genuine card may be refused.** Not known yet. In a 2025 contest for telling real ID cards from copies, the best trained system
turned away about 9 of 100 genuine cards when set to miss 5 of 100 fakes (https://arxiv.org/html/2507.20404v1). So this must never be the only way in: after a few tries, a person should look.

**What still passes.** A fake made with colour-changing ink or film. A real card that belongs to someone else. A changed app.
**Left out:** the chip (a phone cannot be relied on to read it), marks that need ultraviolet light, tiny print and printing dots (ordinary phone cameras do not show them reliably).

**0.25.1, V-16.** 0.25.0 did not accept the owner's original card, and we do not know yet which sign failed. Until the limits are set from real
originals and copies, `original` is only said on the screen and refuses nobody. The test numbers now also give the tilt with and without the torch,
the share of clear colour, and where on the card (6 by 4 squares) the small changes are.

**First numbers from a real card (2 Jan, 0.25.1; the message did not say which card, taken to be the original).** Read, in place and in colour; the
number at 39,78, birth 59,77, issue 36,88, expiry 59,88, the code from 71,21 to 86,42 (hundredths of the card). All 28 pictures followed, tilted
well (0.433), but only 4 squares changed (limit 10), 18 slightly, 11 of those in the top right corner. Only 7 % of the squares had a clear colour,
so most of the card was not judged at all. 0.25.2 adds `swing` and a 12 by 8 map: how far each square's colour moves sideways, pale print
included. On made-up cards the map finds the marks, but the counts of originals and copies overlap, so it decides nothing yet.

**0.25.3 (D-128): guided, and only the flag.** The owner: look only at the flag, at the top right; ask for a lean to the left, right, top and bottom;
show each step with a small animation. This replaces the film, the counting of squares, `swing` and the map above.
`card-tilt-worker.js` follows the card live (next to the reader, which is busy with the front). A side counts when the card leans about 20 degrees
that way in 3 pictures; the sides may come in any order, and one may be skipped. Moving the phone instead of the card does the same. Then the
flag's colour on each side is compared with the others (`flag`), and so are three other places on the card (`others`).
Made-up cards, 3 of each: originals 0.114 to 0.135, flat copies 0.009 to 0.014, glossy copies 0.009 to 0.017, held still: not read. First limit: 0.04,
and 1.5 times the other places. The made-up ink is strong; real ink may move less, so nobody is refused yet.

**The owner's original with 0.25.3.** Flag 0.045, other places 0.004, 0.010 and 0.021: the flag did turn, and is above the first limit. It was not
accepted only because two sides had enough pictures and three were wanted; the card was lost in 49 of 101 pictures. The share of colour was 19 %
(57 % the time before), not far above the limit of 12 %: watch this one.

**0.25.4 (D-129): the card lies flat and the phone moves.** The owner: the phone should tilt, not the card, and the frame should have the shape the
card has from there. `seenFrom(side)` gives that shape (28 degrees aside, at 1.35 card widths), and the follower looks for the card there when it
has lost it. `left` now means that the phone is at the left. A side counts from about half of that angle. Two sides are enough to say yes, three to
say no. Made-up cards that jumped straight to each side, 4 of each: originals 0.065 to 0.080, copies 0.004 to 0.005.

## 4c. A trained model that is downloaded only when needed (owner's idea, 2 Jan 2027)

**Changed by the owner the same day (D-130):** the model learns the whole card, front and back, and is trained only on the owner's own computer,
so no picture is sent to us. The tool is built: [CARD_TRAINING.md](CARD_TRAINING.md). Running its model in the app is not built. The points below are the
first assessment; the privacy point about sending cut-outs is replaced.

- **Fits well:** the model replaces the guessed limits of 4b. The phone asks our server for it, checks its SHA-256, keeps it, and runs it with the
  ONNX Runtime that is already in the app. A better model needs no new APK.
- **Size (estimate):** EfficientNetV2-B0 has about 7 million weights: about 7 MB at 8 bits, 28 MB at 32.
- **Pictures:** one study added a new country with five people's cards and under 100 pictures (wrongly refused or passed: 2.1 % and 5.3 %), but on
  top of a large base of ID cards from other countries (arXiv 2409.06842). Starting plan, our own guess: 30 to 50 originals for a first try,
  each with a colour print, a laminated copy and a picture on a screen, on several phones; a few hundred cards before it may refuse anyone.
  Whole cards must be kept apart between training and testing.
- **Privacy:** never collect whole cards. Small pieces with the personal fields blacked out can train a model (arXiv 2508.11716, 64 x 64 points:
  8.6 % wrong with the fields hidden in part, 17.9 % fully hidden, 4.0 % not hidden). So the phone would cut out only the flag and the map, during
  the tilt, show them to the volunteer, and send them only after a clear yes. No number, name, date, face or code.
- **Licence:** the public sets and models must be checked before use; several are for research only.
- **Limit:** anyone can take the model out of the app, and a changed app can lie about its answer. The report needs the one-time challenge and the
  app check of section 5 all the same. An encrypted report alone does not prove it.

## 5. Sending "ok" so that it is hard to copy

A key inside the app can be taken out of the app, so encrypting each "ok" is not enough alone. Planned:

1. The server gives a random challenge that works once, for one account, for a few minutes. An old "ok" cannot be sent again.
2. All steps are reported together, signed by a key made in that phone's Android Keystore.
3. Google **Play Integrity** reports whether the app and phone look genuine, tied to the same challenge. It sends a token to Google,
   allows 10,000 checks a day, and its "installed from Play" answer needs the Play Store.

What remains possible: a skilled person with a changed app can still send "ok" for an invented card. Only a check by NADRA closes that.

## 6. The mark

| | A. Send the number for a moment | B. Blinded (OPRF, RFC 9497): **chosen** |
|---|---|---|
| The server sees the number | Yes, while it makes the mark | Never |
| A changed app can send an invented number | Yes | Yes |
| The secret key | On the server | On the server |
| Tried | – | Same number, same mark, with a different message each time; about 12 ms |

- A plain hash is not safe: there are so few possible CNIC numbers that one graphics card can try them all in minutes.
- The key lives in the secrets of an Edge Function, never in the database, the app or this repository. Someone who steals **both** the
  database and the key can still find the numbers. If the key is lost, every mark becomes useless.
- The number of requests for each account is limited, or the function could be used to test numbers.
- **A match never bans anyone by itself.** It goes to an admin, because a card can be misread or misused by someone else.
- To settle before the server part: how long a mark stays after a suspension, deletion when a person leaves in good standing, and how
  a person can object. The privacy statement and `TERMS_VERSION` change with it.

## 7. The test page

`tools/card-test/` builds one HTML file that reads a real card in a browser. Its rules forbid any network connection, it saves nothing,
and its report holds only ticks, lengths and shapes (every digit is written as 9): no number, name or date.

    cd tools/card-test && npm install && node build.mjs card-test.html

Never commit a picture of a real card, and never ask anyone to send one.

## 7b. In the app (0.24.0)

- `www/js/screens/cnic.js` (camera and results), `www/js/card.js` (starts the reader), `www/js/card-worker.js` (reads, away from the screen), `www/js/card-reader.js` (PaddleOCR).
- **Live camera only.** There is no way to choose a picture. Someone can still photograph a printed card or another screen.
- **What is read stays in the worker.** The screen receives only the steps. Closing the screen forgets everything. Screenshots are blocked.
- **The reader is in the APK,** not in `www/`, or every live update would carry about 16 MB. `tools/configure-android.mjs` puts it in
  `assets/card-reader/` and writes a `MainActivity` that serves it at `./card-reader/`. A change of the reader needs a new `nativeVersion`.
- **Speed.** The reader starts while the instructions are read; the front is read while the card is turned over; number-shaped lines come first.
  On the test computer a card took about 4 seconds from the first picture to the result. The owner's phone took 24 seconds with the test page; the app has not been timed on a phone yet.
- Real reader, pretend camera: `CARD_READER=<folder> CARD_PICTURES=… CARD_AT=… node tests/browser-cnic.mjs` (see the file).

## 8. Do the digits show a family tree?

Not in a way the app can use. Several websites say the middle seven digits link to a family record, but that link is inside NADRA's own
database, and NADRA publishes no rule for it. Two relatives cannot be recognised from their numbers. What the digits do show: the first
is the region of registration, and the last is the gender. A separate family number is printed on the card; whether a daughter's card
and her wali's card can be compared that way is a question for the wali research.

## 9. Order of work

1. Real-card results: one card done. More are needed, above all one made since August 2026.
2. Camera screens in the app: done in 0.24.0, as a trial.
3. The server part: challenge, mark, admin review. A new migration with tests.
4. Later: selfie, wali, and asking NADRA about the signed QR code and its paid check.
