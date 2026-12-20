---
title: App Flow
type: product
baseline: v0.7.0
updated: 2026-11-19
---

# App Flow (what a person experiences)

Screens are addressed by a hash route (`#journey`, `#lesson-niyyah-1`, `#person-u-<id>`, `#mutual-<id>` …). Source: `www/js/app.js` (routes), `www/js/screens/*`.

## 1. First opening

```mermaid
flowchart TD
  A[App opens] --> L{Locked with a password?}
  L -- yes --> LK[Lock screen: password, or 'I forgot' = erase local data]
  L -- no --> R{Role chosen?}
  R -- no --> WHY[Why are you here?<br/>To learn / The matrimonial service / I already have an ID]
  WHY -- to learn --> MAR[Are you married?]
  MAR -- not yet --> WL[Welcome: pick a name, no gender] --> J1[The seven lights, no Explore]
  MAR -- married --> WL2[Welcome: pick a name, no gender] --> J2[The married path: Tajdeed, Guftagu, Sulh, four lights coming]
  WHY -- matrimonial service --> RC[Who is holding this phone?<br/>I am looking for a match / I am a wali]
  RC -- looking --> W[Welcome: pick a name and gender]
  RC -- wali --> CK1[Create ID + password] --> WH[Wali home: enter invitation code, see wards, approve/decline]
  RC -- I already have an ID --> SI[Sign in: SK-XXXX-XXXX + password; card comes back from server]
  W --> CK2[Offered once: create your ID and password]
  CK2 --> J[Path: seven lights]
```

- **Two paths (0.14.0, D-104).** A learner has the tabs Path, Review, Journal and Me only (no Explore, card, wali, photo or notices). Me › Why you are here changes between the two learning paths, and lets an unmarried learner start looking for a match (asks woman or man; `become_seeker`, step 29). Whether a learner is married stays on the phone.
- Creating the ID makes a real Supabase account; the password also encrypts everything on the phone. "Not now" is allowed (prototype). Source: code (`gate.js`, `server.js`, `vault.js`).

## 2. The learning path (works with no server)

- **Tabs:** Path · Review · Explore (locked until all lessons of the Niyyah light are complete; from 0.13.0 it opens step by step: look after light 1, appear and answer after light 3, send interest after all seven, D-102; "unlock all" only for admins and testers) · Journal · Me.
- **Seven lights** in order, each with three lessons (21 total, 96 steps): Niyyah (intention), Aaina (seeing yourself), Guftagu (conversation), Sulh (repair), Ghar (home), Deen (faith together), Ufuq (horizon).
- Step types: read, breathe, flip (flashcards), choice, multi, sort, order, build (graded for factual/skill steps only); poll, scale, reflect (never graded). 30 flashcards feed **Review** (gentle spaced repetition; missing a day costs nothing).
- After the first lesson the **taaruf conversation** (14 questions, 4 chapters: Roots, Your days, The home ahead, Your own words) opens by itself and builds the **card**. Every question is skippable; each line on the card can be shown or hidden. The taaruf conversation opens after the first lesson. Explore opens later: after all lessons of the first light (Niyyah). The lesson order is checked by `lessonUnlocked()`; the Explore lock by `lightLit(LIGHTS[0])` (Source: code).
- **Journal** holds private reflections; never used for matching.

## 3. Meeting real people (v0.7, needs account + server)

```mermaid
flowchart TD
  X[Explore] --> V{Appear in Explore?}
  V -- three ticks --> P[People here: cards with plain-language comparison]
  P --> I[Show interest - secret]
  I --> M{Did they also?}
  M -- no --> S[Interest sent, waits; can withdraw]
  M -- yes --> MU[It is mutual: path opens for both]
  MU --> L1[Seven lights: write yours, sealed; theirs opens only when both sealed]
  L1 --> F[Take it further? private until both yes]
  F -- either no / close the path --> C[Path is closed, never reappears]
  F -- both yes --> WL{Wali step}
  WL -- wali approves on own phone --> RD[You are both ready]
  WL -- declared no wali + reason + 3 pledges --> RD
  WL -- wali declines --> AG[Ask again or step back]
  RD --> NXT[Conversation opens in the NEXT version - not built]
```

Details:
- The app **polls** (Explore every 30 s, Mutual every 20 s) and has "Check now"/"Look again" buttons. No push notifications.
- A person sees the other's **chosen name, age range, city, and the card lines they switched on**, never photos in this pilot.
- If the other person goes on without a wali, the app shows "X is proceeding without a wali" once and asks for acknowledgement. The reason is never shown.
- Sample people appear only if the person turns them on (Me → Prototype controls), or if there is no account.

## 4. Flow with sample people (practice mode; fully on-device)

Twelve sample people (`content/people.js`), three per day. Mutual interest → seven lights sealed together → take it further → name a wali (approval played on the same phone) → **WhatsApp-style chat screen** with seven pinned topics, suggested questions, private notes, "talked through" ticks → **final question** → families screen. Also: demo photo reveal with separate mutual consent, "send a copy to my wali" (transcript), "I cannot involve a wali" route. This exists to test the full intended experience; for real people it is **not yet connected**.

## 5. The wali's side

1. Wali chooses "I am a wali", creates an ID and password.
2. Enters the **invitation code** the person gave them (10 characters; passed by the person themselves, for example over WhatsApp).
3. Sees who they stand beside (chosen name only) and **requests**: "may X talk with <chosen name>?" with approve/decline (changeable).
4. Never sees a card, answers or messages. Source: code and SQL tests (the database returns only chosen names).

## 6. Me tab

My discovery card (what others see), My introduction & requirements editor, See myself as a prospect, Your key (ID/password; remove password), My wali, Visible in Explore (on/off), How it feels (sound, reduce motion), Prototype controls (unlock all, automatic sample answers, show fictional samples [screen text], erase everything), About this prototype.

## 7. Known flow gaps

- After a real path reaches "You are both ready", there is nothing further to do (by design for v0.7).
- No sign-out button for the server account, no delete-my-account, no report/block. See [[Bugs_and_Known_Issues]].
- "I forgot my password" erases the phone's data but leaves the server account (and a possibly visible card) behind.
