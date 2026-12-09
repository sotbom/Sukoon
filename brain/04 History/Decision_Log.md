---
title: Decision Log
type: history
baseline: v0.7.0
updated: 2026-12-08
---

# Decision Log

Format: **ID · date · decided by · decision · reason · status**. "Owner" = the product owner. "Claude" = a decision made by the building assistant that the owner has not explicitly confirmed (flagged so the owner can overturn it). Newest decisions go at the bottom of each section.

## A. Decided by the owner (binding)

| ID | Date | Decision | Reason / context |
|---|---|---|---|
| D-10 | 13-14 Nov | The app is **learning first**; matching explored with sample people first; security hardening "later" | Owner's request; Claude added "later must mean before the first real stranger's profile" |
| D-11 | 14 Nov | Sliders are **graded in seven positions**, never binary; the weekend slider blends sound and picture | Owner's idea |
| D-12 | 14 Nov | Name autonomy: a person picks a two-part pseudonym; minimal personal information | Owner |
| D-13 | 15 Nov | **A wali cannot read the conversation**; the seeker may send a transcript on their own will | Privacy of the two adults |
| D-14 | 15 Nov | **Wali is mandatory**, except through a declared reason + testimony (three pledges) when a wali is impossible or too risky | Prevents raising hope and withdrawing at the last stage while not trapping people in unsafe families |
| D-15 | 15 Nov | The other side (and their wali) is told **that** someone proceeds without a wali, never why | Transparency without exposure |
| D-16 | 15 Nov | The no-wali **reason is readable only by admin and its author** | |
| D-17 | 15 Nov | **Supabase for the pilot; the owner's PC for development only** | Cost and simplicity |
| D-18 | 15 Nov | **Collect as little personal data as possible** | Principle |
| D-19 | 15 Nov | Login = **random ID + password**; the password also encrypts the on-device data; forgotten password = that data is lost | No email/phone |
| D-20 | 15 Nov | **CNIC verification skipped for now**; owner will share more later | Feature status: **Blocked**. Blocker: owner direction on CNIC verification (see D-42). |
| D-21 | 15 Nov | **Reduce/optional simulated responses** so real features can be tested | Fix for testing |
| D-22 | 15 Nov | Guidance must be **step by step**, plain words; owner is new to servers | |
| D-23 | 16 Nov | Next step is **Explore and the seven lights between two real people** | Became v0.7 |
| D-24 | 18 Nov | The live folder `D:\SukoonApp\sukoon-prototype` **is identical** to the v0.7.0 zip | Confirms the baseline |
| D-25 | 18 Nov | **Android `.apk` only until v1.0.0.** GitHub Actions is **not used** until v1.0.0; an iOS pipeline is for after v1.0. (GitHub v0.3.0 build worked; since 0.4 Claude delivers repackaged debug APKs) | Owner's focus |
| D-26 | 18 Nov | **v1.0 = the build ready for a closed pilot** of invited people in one city/community, with the launch gate satisfied for that size. Not a public launch | Owner confirmed |
| D-27 | 18 Nov | A person acting as their **own wali via a second account** is **acceptable in the pilot but not preferred**; to be solved later | Owner |
| D-28 | 18 Nov | After a path is closed, the two people **never see each other in Explore again** (current rule confirmed) | Owner |
| D-29 | 18 Nov | **Exclusive mode:** once the conversation has started (after the walis are involved), **neither person appears in Explore and neither can reach anyone else**; they are marked busy. Details (other open paths, busy marker, lapse, re-appearing) pending, see Next_Steps follow-ups | Owner; goes beyond blueprint §8.2, which also asks for mutual choice, no veto on leaving, and no indefinite holding |
| D-29b | 18 Nov | Until v1.0, tests use **friends role-playing**; real volunteer women are approached **after** v1.0 | Owner cannot recruit real women now |
| D-46 | 7 Dec | **V1.0 scope = v0.8 (safety) plus v0.9 (the conversation).** Real photos, Urdu, outside reviews (scholar, counsellor, lawyer, security) and the identity route move to 1.x releases. Owner choice on a decision card | Get a safe, usable V1.0 sooner; the reviews depend on other people |
| D-47 | 7 Dec | **The project moves to a private GitHub repository**, with the vault inside it as `brain/` (one master copy, versioned with the code). Pattern taken from the owner's Family-Safe-Cutter project. Owner: "proceed" | The vault had three copies that drifted apart (Obsidian copy older than the baseline) |
| D-48 | 7 Dec | **Work continues in Claude Code Projects** (beta), one branch and one pull request per task; the owner tests and merges | Owner is learning development and wants to explore the feature; the repo keeps everything if the tool changes |
| D-49 | 7 Dec | **`repack.py` is part of the project** (`tools/apk/`). Answers open owner decision 10 in [[Next_Steps]] (option B) | It existed only in the handoff package |
| D-50 | 7 Dec | **The real conversation comes before the rest of the safety work, with report and block built into it; it is v0.8.** Delete account, sign out, admin view and the rest follow. Owner choice on a decision card | Chat is where bad behaviour happens, so report and block come with it; testers are friends until v1.0 |
| D-51 | 7 Dec | **Conversation defaults:** messages readable on the server during the pilot (end-to-end encryption after v1.0); in exclusive mode other paths are **paused, not closed**, and "busy" is shown to nobody; messages of an ended conversation are purged after **30 days**. Proposed by Claude; owner said "go" to the plan that listed them | Answers follow-up questions 1 and 2 in [[Next_Steps]] and remaining question 3 for messages |
| D-52 | 7 Dec | **Claude's build choices for 0.8 (to confirm):** the conversation opens when either person presses "Open the conversation" (with a warning about exclusive mode), for both; it never reopens; ending or blocking closes the path; the reason for an end is told only to the one who ended it; a wali declining later ends it with nobody named; after it ends, each person must switch "Visible" on again | Keep each rule in the database and avoid telling anyone more than they need |
| D-53 | 8 Dec | **A wali is shown no names.** The request reads "Your son asks your approval to talk with a potential spouse", worded from the wali's relation and the person's gender. The database stores no name in a request and `my_wards()` no longer returns the chosen name. Owner request, 8 Dec. **Replaces the "only chosen names" part of D-09.** | Minimal personal data; the wali needs the relation, not the name |
| D-54 | 8 Dec | **A person is told "Someone is interested in you", with no name and no card.** Who it was stays secret until the interest is mutual. Owner choice on a decision card | Keeps D-30 (interest secret until mutual) while giving the explicit notice the owner asked for |
| D-55 | 8 Dec | **From v0.8.3 the APK is built by GitHub Actions**, because notifications while the app is closed need new Android code that the repack tool cannot add. Owner choice on a decision card. **Replaces the owner answer of 18 Nov "no GitHub Actions until v1.0.0".** | Needs the least setup from the owner |
| D-56 | 8 Dec | **V1.0 grows by v0.8.1 to v0.8.3** (owner request, 8 Dec): walis see no names; in-app notices; reply and delete for everyone; the "take it to our families?" step that informs both walis; a chat receipt a person may share with their own wali (walis are not told the option exists); real photos with mutual reveal (no demo photos); notifications while the app is closed, where a new message shows only "Someone messaged you". Claude's reading, to confirm: the other person is told at the start of the chat that either of them may share a copy with their own wali | Owner's own list of missing features |
| D-57 | 8 Dec | **Reply and delete in the conversation.** A reply points to one earlier message of the same conversation. A person can delete only their own message, only for everyone, and only while the conversation is open; the text is erased on the server and both see "This message was deleted." There is no "delete for me only". Owner request, 8 Dec; details by Claude | A deleted message must not stay readable on the other phone or the server |
| D-58 | 8 Dec | **"Take this forward to our families?" for real people.** Each person may answer once they have marked all seven lights talked through. The answer is private and can be taken back until both say yes; once both say yes it is final, both are told, and each wali who stands beside one of them (accepted invitation) sees "Your son and a potential spouse both wish to take this forward to the families", with no names and no messages. "No" is "part with respect", which ends the conversation as before. The conversation stays open after both say yes. Owner request, 8 Dec; details by Claude | Mirrors "take it further" (D-32) and the sample final question; walis learn only what they need |
| D-59 | 8 Dec | **A person may share a copy of their conversation with their own wali** (the wali who accepted their invitation). The wali reads the messages up to the moment of sharing, labelled "Your daughter" and "A potential spouse" (no names); messages deleted for everyone stay hidden; the copy can be updated or taken back, and it empties when the messages are purged. Walis are not told this is possible until a copy is shared. At the start of every conversation both people read "Either of you may share a copy with your own wali"; the other person is not told when a copy is shared. Owner request, 8 Dec; the notice to the other person is Claude's reading, to confirm | Replaces the 0.4 sample "send a copy"; keeps D-53 (no names) and "a wali cannot read the conversation" unless the person chooses |
| D-60 | 8 Dec | **Notices inside the app**, worked out by `my_notices()` from what is already stored (no new table): someone is interested (never who), mutual interest, both said "take it further" (the owner's "mutual commit"), my wali approved, both wish to take it to the families, the latest message from the other person. The daily review notice is made on the phone. Shown in Me › Notices, with a dot on the Me tab and a short toast; checked on opening, every minute, and on returning to the app. Old notices are kept quietly the first time. Owner request, 8 Dec; details by Claude | Push while the app is closed follows in v0.8.3 (D-55) |
| D-61 | 8 Dec | **Real photos, and no demo photos.** Each person adds their own photo (a JPEG of at most 640 pixels, made on the phone). It is stored as text in a database table that only functions can read, not in Supabase Storage, so no bucket setup is needed and the rules stay in SQL. A face is shown only inside an open introduction, when both have a photo and both agreed; the other's agreement is never shown on its own; one withdrawal hides both; changing or removing my photo withdraws every agreement. Photos never appear in Explore. The demo portraits and the demo flow are removed (owner: "no demo pics"). Owner request, 8 Dec; details by Claude | Minimal and testable; a pilot of about 200 people needs about 20 MB |
| D-62 | 9 Dec | **Notifications while the app is closed.** Firebase Cloud Messaging through a Supabase Edge Function `push`, called by a database webhook on `push_outbox`. Database triggers decide who is told what; the words are fixed per kind and name nobody (a message: "Someone messaged you"); at most one message notice every 2 minutes; an interest that makes it mutual sends only "mutual". The function trusts only the row id and claims the row in SQL, so a forged call cannot invent a notification. The daily review reminder (8 PM) is a local notification on the phone. Secrets: `GOOGLE_SERVICES_JSON` (GitHub Actions secret) and `FCM_SERVICE_ACCOUNT` (Supabase Edge Function secret), both set by the owner and never in the repo. Owner request, 8 Dec; owner went ahead 9 Dec; details by Claude | Notices must reach a person who is not in the app, without exposing anyone on a lock screen |
| D-63 | 9 Dec | **Moderation is an Admin screen inside the app**, visible only to admin accounts, every action checked by the database. Built first in v0.9. Owner choice on a decision card | The owner always has the phone; no hosting needed |
| D-64 | 9 Dec | **A lost server sign-in comes back with the app password.** Unlocking the phone signs in to the server again when the session is gone (or creates the account if it was made offline); the wali screen shows "Sign in again" (or "Create my sign-in ID" after "Not now"); token renewals are shared and saved at once. Owner bug report, 9 Dec; fix by Claude | A wali has no Me screen, so a lost sign-in left the phone stuck |
| D-42 | 19 Nov | **Feature status labels:** Planned, In Progress, Partially Implemented, Implemented, Tested, Verified, Blocked. The old label "Deferred" is replaced by **Blocked**, with the blocker named. Owner answer: "Yes use Blocked instead of Deferred" | The owner's Technical Writing Standard has no "Deferred". See [[Glossary]] section 1 |
| D-43 | 19 Nov | The owner's **Technical Writing Standard** becomes part of the vault: [[Technical_Writing_Standard]]. Owner answer: "Yes" | The same writing rules for every document and every session |
| D-44 | 19 Nov | The owner approved the review report [[Documentation_Review_Report_2026-11-18]] as follows: groups A, B, C, D and F applied; from group E only L-03 and L-09; group G not applied. **This is Claude's reading of an answer that listed the groups without edits. The owner should confirm.** Text marked [you decide] in [[Client_Requirements]] and [[Release_Checklist]] needs an answer | Owner message, 19 Nov |

## B. Decisions taken by Claude (not yet explicitly confirmed by the owner)

| ID | Date | Decision | Reason | Status |
|---|---|---|---|---|
| D-01 | 13 Nov | "Chakras" became **seven lights** with Urdu names (Niyyah, Aaina, Guftagu, Sulh, Ghar, Deen, Ufuq) and lantern imagery | Audience is practising Muslims; avoid religious distrust. One file to change | Owner has used the vocabulary without objection. Unknown: the owner has not confirmed it |
| D-02 | 13 Nov | No server until real profiles; one `www/` codebase for Android and web | Cost and risk | Superseded by D-17 for the pilot |
| D-03 | 13 Nov | Plain web code with Capacitor; no framework, no build step | Owner not a developer; Claude can edit directly | Active |
| D-04 | 13 Nov | **No scores/percentages**; comparisons as sentences; no streaks/hearts | Blueprint | Active (blueprint MUST) |
| D-05 | 14 Nov | Wali approval mandatory in the **path** (then refined by D-14) | Owner's later rule | Superseded |
| D-06 | 14 Nov | For a man, "wali" is worded as "the elder who will speak for your family" | Cultural fit | Unknown: the owner has not confirmed it |
| D-07 | 15 Nov | Sign-in ID is paired with a **placeholder email address** that cannot receive mail; Confirm email off | Supabase needs an email-shaped value; keeps the owner's "no email" rule | Active, confirmed working |
| D-08 | 15 Nov | **Rules between people live in database functions** (security definer), with Row Level Security; the app never decides a rule | A modified app cannot break the rules | Active |
| D-09 | 15 Nov | Wali never sees cards or messages; only chosen names | Consistent with D-13 | Names part superseded by D-53 |
| D-30 | 16 Nov | **Interest is secret; withdrawing still counts** toward the 5-per-24-hours limit | Stop "press and retract" to probe people | Active |
| D-31 | 16 Nov | **Lights are written in order, once, never edited**; the other's answer returns only when both sealed | Blueprint "simultaneous reveal" without trust in the app | Active |
| D-32 | 16 Nov | "Take it further?" private until both say yes; a "no" closes for both with no reason | Blueprint exits-are-successes | Active |
| D-33 | 16 Nov | A **closed pair never reappears** in Explore | Simplicity; avoids stalking by re-showing | **Confirmed by owner 18 Nov (D-28)** |
| D-34 | 16 Nov | Appearing in Explore needs **three ticks** (18+/free to marry; real people; card kept on the server, can withdraw); **nothing visible by default** | Consent, honesty | Active |
| D-35 | 16 Nov | **Sample people hidden for accounts** unless switched on | So real testing is not mixed with fiction | Active |
| D-36 | 16 Nov | **Polling, not push**, in v0.7 | Simplicity; free plan | Push planned for v0.8.3 (D-55, D-56) |
| D-37 | 16 Nov | Another person's text is **cleaned and shown only as text**; database rejects markup characters in names | Security | Active |
| D-38 | 16 Nov | The real conversation and the final question are **not built in v0.7**; the path ends with "You are both ready" | Keep each step small and testable | Active |
| D-39 | 16 Nov | The card includes **raw choices (`prefs`)** for items the person switched on, so comparisons work between real people | Needed for plain-language comparison | Active |
| D-40 | 16 Nov | Shared answers are stored **readable on the server for the pilot**, and the app says so | End-to-end encryption is expert work and later | Unknown: the owner has not accepted it (see [[Next_Steps]], remaining question 4) |
| D-45 | 19 Nov | **"Go" has a form:** the owner writes "go" and the date in this log before any real tester is admitted. **Proposed by Claude (review item I-05).** | A defined form | Owner to confirm |
| D-41 | 18 Nov | **Vault structure** and this audit made from Claude's copy of v0.7.0 because computer access needs a paid plan | | Baseline confirmed identical to the live folder (D-24) |

## C. Open decisions (no decision yet)

From the blueprint §19 and this audit:

1. Final brand/name. 2. Gender/religious matching policy (scholarly and legal input). 3. Supporter role rules per pathway (fiqh). 4. NADRA onboarding: eligibility, provider, cost, tokens. 5. Conversation encryption and multi-device key recovery. 6. Photo-sharing consent sequence and culturally appropriate exceptions. 7. Exclusivity rules (reminders, lapse). 8. Handling of sensitive disclosures (health, finance, divorce). 9. Retention and deletion by jurisdiction. 10. Third-party processors (verification, AI) and cross-border transfer. 11. Revenue and ownership structure. 12. Safety staffing and law-enforcement request policy. 13. How the own-wali loophole is finally solved (D-27: accepted for now). 14. Details of exclusive mode (D-29): other open paths, busy marker, lapse, re-appearing.

## D. How to add a decision

Add a row with the next free ID, the date, who decided, and the reason in one sentence. If it replaces an older one, mark the old one "Superseded by D-xx". Never delete rows.
