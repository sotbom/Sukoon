---
title: Project Vision
type: product
baseline: v0.7.0
sources: Blueprint v0.3 (12 Nov 2026), Question Audit, owner messages 13-16 Nov 2026
---

# Project Vision

Sources: the founder's **Blueprint v0.3** (a long specification the owner supplied), the **Spouse Assessment Form Question Audit** (review of the founder's original 49-question Google Form), and the owner's messages. Items marked MUST in the blueprint are the founder's requirements; PROPOSED/OPEN items are not decisions.

## The idea in plain words

Many practising, educated Muslims in Pakistan (and later India, Bangladesh and elsewhere) want to know a possible spouse's character, values, habits in conflict, faith practice and family expectations **before** families and traditional matchmaking take over, but have few respectful ways to do that. Existing processes lean on income, assets, looks, age and family status.

Sukoon helps a person:
1. **Understand themselves** first (the learning path).
2. **Describe themselves** in their own words and chosen answers (the "card").
3. **Meet people slowly and with consent**: mutual interest, then seven shared written questions, then (planned) a guided conversation with the family guardian informed.
4. **Decide well, including deciding "no"**. A respectful exit counts as a success.

**Mission** (blueprint §1): help people understand themselves before trying to understand a prospective spouse, learn the responsibilities of marriage, ask the right questions at the right time, and decide with privacy, dignity, free consent and suitable family or supporter involvement.

**Problem statement** (blueprint §2.3): how might we give Muslim adults a respectful, trustworthy, privacy-preserving way to prepare for marriage and assess meaningful compatibility, before attachment or family pressure makes hard decisions harder?

**Success** (blueprint §2.4): better-informed, more autonomous decisions, **not** engagement, matches or chat counts.

**Not a promise:** the app cannot certify character, sincerity, virtue, readiness, or marital success.

## The twelve non-negotiable principles (blueprint §3, shortened)

1. Self-understanding before searching.
2. Education, not certification.
3. Compatibility is not a moral ranking.
4. Values before visibility (no photos or full names at first).
5. Consent governs every step forward.
6. Pseudonymous to the public; accountable privately.
7. Least data, least privilege.
8. Family/wali involvement without coercion.
9. Honesty about what technology can know.
10. Exits are successes.
11. No marketplace of people (no swipe feed, ratings, pay-to-be-seen).
12. Security and psychological safety before growth.

## What the app must never become (blueprint §20)

A swipe feed with moral language; a hidden spiritual/maturity score; a mental-health or lie detector; a data-hungry biodata CV; a guardian-surveillance channel; a client-controlled "isVerified" flag; a "deleted after verification" promise that hides retained anti-duplicate data; a "fully private" claim when the server processes plaintext; a transcript model that pretends one person controls all copies; a marriage-success predictor; forced exclusivity.

## The "feel" the owner asked for (owner messages, 13-14 Nov)

- Learning like **Mimo or Brilliant**: short interactive steps, flashcards, no lives/streaks/leaderboards.
- A **soothing UI** with the feeling of **unlocking one chakra at a time** → built as **seven lights**, with lantern/light words instead of "chakra" (decision by Claude to avoid distrust among practising Muslims; owner has not objected; see [[Decision_Log]] D-01).
- Mist between screens, soft synthesised sounds, a guide with a sentence per stage; a weekend slider whose picture and sound blend from a quiet night with crickets to a lively gathering (owner's idea, 14 Nov).
- Sliders must **never be binary**: seven graded positions with words like "usually", "mostly", "almost always".
- "The best UI/UX designer" level of care.

## Where this is going (owner's stated direction)

- Pilot first, on Supabase, with the owner's PC only for development (15 Nov).
- Minimal personal data; login by random ID and password; the password also encrypts the data on the phone; forgotten password means that on-device data is lost.
- Identity verification through CNIC/NADRA was proposed by the owner and then set aside as **Blocked** ("skip it for now, I'll share something later", 15 Nov).

## Status of the vision vs the app at v0.7.0

| Vision element | Status in v0.7.0 |
|---|---|
| Learning path / self-understanding | Tested. The content is draft and **not reviewed** by scholars. |
| Qualitative self-description | Partially Implemented. The card is the person's own chosen answers and words. No AI summaries were built (deliberate). |
| Intentional discovery, values first | Tested for real people (v0.7, local tests only). Not Verified. |
| Staged, mutual conversations | Partially Implemented. Built: interest, seven lights, "take it further". Missing: the conversation itself. |
| Wali/supporter participation | Tested for a real wali on a second phone (local tests only). Role switching is Verified (owner report, 15 Nov). |
| Verified yet pseudonymous identity | Blocked. Blocker: owner direction on CNIC verification. |
| Private data architecture | Partially Implemented. The device vault is built. The server holds shared data in readable form for the pilot. |
| Safety (report, block, moderation) | Planned |

See [[Feature_Tracker]].
