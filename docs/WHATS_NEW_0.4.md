# Sukoon 0.4 — the doors before the path

Built from the owner's decisions of 15 November 2026. Still one phone and no server: the other
person, both walis and every reply are simulated and labelled.

## 1. "Who is holding this phone?"

The first screen offers two roles.

- **I am looking for a match** leads to the welcome and the path, as before.
- **I am a wali** opens the wali's home: a field for the invitation code, a sample of what a
  request looks like, and what approving does and does not mean. A wali makes no profile.
  Invitations need the server, so the code field explains that and does nothing yet.

People who already had the app are taken to be looking for a match and never see this screen.

## 2. A sign-in ID and a password

Straight after the welcome the app shows a random sign-in ID (for example `SK-7Q4M-K2XD`) and asks
for a password. No email, no phone number.

- The password encrypts everything the app keeps on the phone (AES-256, key derived from the
  password; details at the top of `www/js/vault.js`). The readable copy is deleted.
- After a restart the app is locked. A wrong password is refused.
- **A forgotten password cannot be recovered.** "I forgot my password" offers only to erase and
  start again.
- **Me** shows the ID and lets you lock now or remove the password.
- "Not now" skips it in this prototype. On the real service this step is the sign-up and cannot
  be skipped.

Limits, stated plainly: the lock protects what is stored on the phone. It does not protect an
unlocked phone in someone else's hands while the app is open. And it cannot cover what you share
with another person (your card, your seven answers, your messages): on the real service those are
held by the server under its access rules.

## 3. When a wali is not possible

A wali is required for everyone. On the wali step there is now one narrow door, **I cannot
involve a wali**:

1. Choose your situation and write your reason.
2. Give three pledges: that you are free and able to marry if this goes well, even without your
   family's approval; that if your family objects later you will face it yourself; and that you
   understand the other side will be told.
3. Press **I take this responsibility**.

- The reason is read only by the person who wrote it and the service's admin. In this prototype
  there is no admin, so it stays on the phone.
- The other person and their wali are told **that** there is no wali, never why. When the other
  person is the one without a wali, you see a card, "Before you talk", and must acknowledge it (or
  step back) before any conversation opens. Try it with *Prototype: simulate their wali* →
  *Simulate: they have no wali*.
- **Me → Proceeding without a wali** shows the declaration and lets you take it back, which closes
  any conversation that rested on it.

## 4. A copy of the conversation for the wali

A wali cannot read the conversation. The shield button at the top of the chat sends them a copy
of everything written so far. The wali's screen shows that copy, dated; anything written later is
not there until it is sent again. Both people are told at the start of the chat that either may
do this. A new wali sees nothing that was sent to the old one.

## Tests

- `npm test`: 29 of 29 (5 new: the declaration, what the other side is told, taking it back, the
  notice, transcripts).
- `tests/browser-path.mjs` now starts at the role choice and ends by locking the app, checking that
  nothing readable is stored, restarting, refusing a wrong password, and opening the wali's home.

## Not yet

- No server: the ID signs in to nothing, invitations do not travel, the admin does not exist.
- The wording of the pledges and of "Before you talk" is a draft for a scholar to review. Whether a
  woman may proceed without a wali at all is a fiqh question the app should not answer alone.
- The lock has not been reviewed by a security engineer.
