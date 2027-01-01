# The CNIC check on the phone (design)

Status: **In Progress** (D-125). The reading rules are written and tested on made-up cards. Nothing is in the app yet,
and nothing has been tried on a real card. Research and sources: https://claude.ai/artifact/Dk9Dd9JoKiMXCRiX2tD54v

## 1. What the owner decided (1 Jan 2027)

- The person takes a picture of both sides of their CNIC. The phone reads them, offline.
- An expired card is refused, with a request to renew it.
- The server receives only "ok" and a mark (a keyed hash) of the CNIC number. Never the number, a picture, a name or a date.
- The mark exists for one reason: to notice a repeat offender who makes a new account on any phone.
- **Later, each needing its own work:** the live selfie, and checking a wali.

## 2. The steps

Rules: `www/js/cnic.js`. Each step answers `ok`, `no` or `unread`. `unread` means "take the picture again". It never refuses a person.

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
| Smart card, 2012 to August 2026 | QR code | The owner reports that it holds the CNIC number and the number under it. No published source was found |
| New card, from 14 August 2026 | QR code signed by NADRA | No public key was found, so the signature cannot be checked yet |

A code of a kind the app does not know gives `unread`, never `no`. The next step is to run the test page (section 7) on real cards.

Reading results on 10 made-up cards, each in 6 kinds of picture (clean, tilted, small, glare, blurred, dark): the CNIC number was
right on 57 of 60 and the dates and QR code on all 60. The number under the code was right on about 55. No good card was refused
after the rules were corrected. Real cards have patterns, Urdu text and wear, so expect lower results.

## 4. What "ok" proves

It proves that the picture shows a card whose parts agree. It stops typing errors, invented numbers and careless fakes.
It does **not** prove that NADRA issued the card, or that it belongs to the person holding the phone:

- Anyone can make a QR code. A careful fake, with the same numbers in all three places, passes.
- A relative's genuine card passes, until there is a selfie check.

So the app may say "Card checked on this phone". It must never say "verified by NADRA".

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
and its report holds only ticks and lengths: no number, name or date.

    cd tools/card-test && npm install && node build.mjs card-test.html

Never commit a picture of a real card, and never ask anyone to send one.

In the app itself, use the phone's own reader (Google ML Kit, in the APK) and not these web libraries: they would add about 8 MB to
every update. That needs a new APK (`nativeVersion`).

## 8. Do the digits show a family tree?

Not in a way the app can use. Several websites say the middle seven digits link to a family record, but that link is inside NADRA's own
database, and NADRA publishes no rule for it. Two relatives cannot be recognised from their numbers. What the digits do show: the first
is the region of registration, and the last is the gender. A separate family number is printed on the card; whether a daughter's card
and her wali's card can be compared that way is a question for the wali research.

## 9. Order of work

1. Real-card results from the test page; correct the rules.
2. Camera screens in the app, with ML Kit.
3. The server part: challenge, mark, admin review. A new migration with tests.
4. Later: selfie, wali, and asking NADRA about the signed QR code and its paid check.
