---
title: Client Requirements
type: product
baseline: v0.7.0
updated: 2026-11-19
---

# Client Requirements

"Client" = the product owner and founder. This page lists what the owner has **explicitly said or decided**, and what the blueprint says is a **MUST**, so that a new builder knows what is fixed. Each line carries a source and a status.

**Status** uses the labels in [[Glossary]] section 1 (Planned, Partially Implemented, Tested, Verified, Blocked). "Standing" = a rule for how to work, not a feature. Tested means automated tests passed in Claude's workspace. It does not mean that the owner ran the feature.

**Requirement text:** on 19 Nov the owner approved new wording for R2, R3, R7, R10, R14, R15 and R17 and for two lines in section B, so that each can be tested (review items Q-01 to Q-09 in [[Documentation_Review_Report_2026-11-18]]). The old wording is in that report. Text marked **[you decide]** needs an answer from the owner. Claude wrote the new wording from the code. It did not change the intent.

## A. Owner decisions (from chat, 13 to 18 Nov 2026)

| # | Requirement | Source | Status |
|---|---|---|---|
| R1 | The app shall be learning-first. Explore stays locked until the person completes all lessons of the Niyyah light (`lightLit(LIGHTS[0])` in `store.js`), or turns on the prototype control "unlock all". **From 0.13.0 (D-102):** Explore opens step by step: look and star after light 1, appear and answer interest after light 3, send interest after all seven; "unlock all" only for admins and testers. | 13 Nov, blueprint | Tested. The same rule applies to real people. |
| R2 | (a) The app shall unlock each lesson only after the person completes the previous lesson (`lessonUnlocked()`; Source: code). **[you decide]** Your words were "one light unlocked at a time". The code locks by lesson. Say if you also want the lights themselves to unlock in order. (b) The app shall provide a switch that turns off sound and a switch that reduces motion. When the device setting "reduce motion" is on, the app shall use a plain fade between screens. (c) The intent "soothing, Mimo/Brilliant-style steps" is in [[Project_Vision]]. | 13 Nov | Tested |
| R3 | The owner shall not invite a person who is not known to the owner until all items in [[Release_Checklist]] section B are complete. | 13 Nov, Claude's launch plan | Partially Implemented (see [[Next_Steps]]) |
| R4 | A person chooses a two-part pseudonym. The app collects minimal personal information. | 14 Nov | Tested |
| R5 | A conversation builds the profile (taaruf), one question at a time. | 14 Nov | Tested (14 questions) |
| R6 | After mutual interest: a shared set of seven lights, then a WhatsApp-style chat screen with the seven lights pinned, a final question, and information for both walis. | 14 Nov | Partially Implemented. Tested for sample people only. Real people stop at "You are both ready". |
| R7 | On first start, the app shall ask whether the person is looking for a match or is a wali. The app shall store the answer as `profiles.role`. After creation, the role shall not change. Source: code. The database blocks a later change: the column cannot be updated ([[Database_Documentation]] section 2). | 14 to 15 Nov | Verified for role choice and role switching (owner report, 15 Nov) |
| R8 | Sliders are graded, not binary. The weekend slider has a blended sound and a picture. | 14 Nov | Tested |
| R9 | A transcript is shared with a wali only if the seeker chooses to send it. The restriction on wali access is in section C. | 15 Nov | Partially Implemented. Tested for sample people only. The conversation between real people is not built. |
| R10 | The system shall not mark a path as ready for conversation until, for each of the two people, one of these is true. (a) The person's wali has approved the request for this path (`wali_requests.status = 'approved'`). (b) The person has made a no-wali declaration and a no-wali waiver for this path. A person may make a declaration only if adding a wali is impossible or too risky. The person gives a reason and three pledges. "Too risky" is the judgement of the person, recorded in the reason. **Today the app applies this rule in the screens only. The database does not yet enforce it (see B-11 in [[Bugs_and_Known_Issues]]).** | 15 Nov | Tested for real people. Not Verified. The database does not enforce the rule yet. |
| R11 | When a person goes on without a wali, the other person and that person's wali are told **that** the person has no wali. They are never told why. | 15 Nov | Tested |
| R12 | Only the admin and the author can read a no-wali reason. | 15 Nov | Tested in the database. No admin screen exists yet. |
| R13 | The pilot uses Supabase. The owner's PC is for development only. | 15 Nov | Verified (account creation on the real project, owner report, 15 Nov) |
| R14 | The app shall not ask for an email address, a phone number or a CNIC number. The server shall store only the fields listed in [[Database_Documentation]] section 2. Test: inspect the sign-up request and the `profiles` table. | 15 Nov | Implemented (Source: code). Claude did not run this check on the real project. **Changes with D-125:** the phone will read the CNIC; the number still never reaches the server. |
| R15 | The app shall create a sign-in ID in the form `SK-XXXX-XXXX`. The person shall sign in with the ID and a password. The app shall encrypt the on-device state with a key from the password (AES-256-GCM, PBKDF2-SHA-256, 310,000 iterations). If the person forgets the password, the app shall offer only to erase the on-device data. Expected result: the erased data cannot be read. | 15 Nov | Tested. Sign-up and sign-in are Verified (owner report, 15 Nov). |
| R16 | CNIC verification is the owner's idea: photos, then verify, then store a hash, then delete the photos. The owner **skipped it for now** and will share more. | 15 Nov; 1 Jan 2027 | In Progress. The owner gave the direction on 1 Jan (D-125): read and checked on the phone, only "ok" and a hash on the server. |
| R17 | The app shall not simulate a response from a sample person unless the person turns on "Automatic sample responses" (default: off) or presses a "Prototype: simulate…" button. The app shall not simulate a response from a real person. Test: `tests/live.test.mjs`. | 15 Nov | Tested. Sample people are hidden for accounts unless switched on. |
| R18 | Give the owner step-by-step guidance. The owner is new to servers. | 15 Nov | Standing |
| R19 | "Make Explore and the seven lights work between two real people." | 16 Nov (sent 3 times) | Tested. Not Verified: the owner has not run it on the real server. |
| R20 | **Exclusive mode.** After the conversation has started (after the walis are involved), neither person appears in Explore and neither can reach anyone else. Both are marked busy. | 18 Nov | Planned (v0.9) |
| R21 | After a path is closed, the two people **never appear in each other's Explore again**. | 18 Nov | Tested |
| R22 | Android `.apk` only until v1.0. GitHub Actions and iOS come later. | 18 Nov | Standing |
| R23 | v1.0 = ready for a closed pilot (invited people, one city). | 18 Nov | Standing |
| R24 | Own-wali through a second account is acceptable but not preferred in the pilot. | 18 Nov | Standing. Revisit. |

## B. Blueprint MUSTs that shape the build (selected)

- No swipe feed. Limited daily suggestions (blueprint §7.3). Status: Tested. The server allows 5 new interests in 24 hours. Sample people: 3 a day.
- No scores or percentages. The app shows plain-language comparisons ("You both chose…"). Status: Tested.
- One-sided interest reveals nothing. Status: Tested.
- Simultaneous reveal of paired answers. Each person seals the lights in order. The server shows the other person's answer only when both have sealed that light. Status: Tested.
- **Photos, sample people:** the app shall hide photos in browsing and show them only after mutual and separate photo consent. Status: Tested.
- **Photos, real people:** the app shall not show a photo of a real person. Status: Planned.
- The wali sees only a **limited summary** (the names the seeker chose). The wali never sees the private journal, unrelated matches or conversations. Status: Tested.
- Sensitive answers (faith practice) stay off the card until the person switches them on. Status: Tested.
- The private journal is never matching input. Status: Tested.
- Exits are successes. Either person may close a path at any time with no reason. Status: Tested.
- **Adults only.** Before a person becomes visible, the app shall show three confirmations. The person must tick all three. One confirms that the person is 18 or older and free to marry. The app shall not check this fact. Status: Partially Implemented (the tick exists, no age check).
- **Exclusive introduction** (blueprint §8.2) is owner requirement **R20**. Status: Planned. Today a person can have several open paths. The blueprint also asks: the exclusivity is mutual, either person may leave without a veto, and no one is held indefinitely.
- Rediscovery after a breakup (blueprint §15 says opt-in): **the owner decided on 18 Nov: never** (R21). The current behaviour matches.
- **Launch gate** (blueprint §18): no matrimonial launch to real people without a security review of identity flows, accounts, conversation encryption, privacy permissions, abuse reporting and retention. Status: Planned. The review is not done.

## C. Restrictions and things the app must not do

**Restriction (owner decision, 15 Nov; this is the old line "Wali reads chat" from the Feature Tracker):**
- The system shall not give a wali access to the content of a conversation. Status: Tested for sample people. The conversation between real people is not built. The database design for the conversation must keep this rule.

**Not requirements (do not build without asking):** likes and swipes, public ratings, attractiveness ranking, pay-to-boost, AI scores of sincerity, taqwa or maturity, compatibility percentages, streak penalties, mandatory guardian reading of conversations, collecting parents' occupations, full addresses or exact incomes.

## D. Product rules as implemented (so tests can check them)

1. A person becomes visible in Explore only after three explicit ticks: 18 or older and free to marry; the people in the app are real; the card is kept on the server and can be withdrawn.
2. Explore shows **only visible people of the other gender**. It never shows the person's own card. It never shows a person with whom there is already a path. From 0.13.0 (D-102) a person may look from light 1 without being visible, and only people with three or more lights are shown.
3. An interest is invisible to the other person until both have sent one. Withdrawing an interest still counts in the limit of 5 new interests in 24 hours.
4. Mutual interest creates one path for the pair.
5. Each person writes the seven lights **in order, once, with no later edit**. The server returns the other person's answer **only when both have sealed that light**.
6. "Take it further?" needs all seven lights from both people. A yes is private until both say yes. A no, or closing the path, closes it for both with no reason.
7. After both yes, each person needs a wali's approval (through the wali's own phone) **or** a declared reason to go on without a wali. The other side is told only "approved", "declined" or "none".
8. When everything is in order, the app says "You are both ready. The conversation opens in the next version." (This is the screen text.)

## E. Open requirement questions

See [[Next_Steps]], section "Questions for the owner".
