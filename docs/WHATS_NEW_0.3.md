# Sukoon 0.3 — a card that writes itself, and a shared path to the families

0.3 keeps everything from 0.2 (two-part names, your introduction and requirements, the prospect
preview, mutual face reveal) and adds the three things asked for: a profile built by conversation,
a full journey with a prospect, and a calmer, more alive feel throughout.

Every other person is still fictional. Their replies are written samples, the wali's approval is
played on the same phone, and nothing is ever sent to anyone.

## 1. "Tell me about you" (taaruf)

After the first step on the path, the finish screen's button now leads into a short conversation
instead of back to the path. One question per screen, in the voice of a kind elder:

| Chapter | Questions |
|---|---|
| Roots | age range, home city, languages, the family that raised you (joint, nuclear, close-knit, spread across cities or overseas) |
| Your days | what fills your days, a few words about what you do, studies |
| The home ahead | work and study after marriage, where to live, moving for a spouse's work, children, married before |
| Your own words | how someone who loves you would describe you, an ordinary evening in the home you hope for |

- Tap an answer and it moves on by itself. Every question has **Not yet**.
- The last screen, **This is you, so far**, lists every answer with a switch: show it on the card or
  keep it back. Tap a line to change it. "Married before" is off until you switch it on.
- Answers given here and answers given inside lessons are the same answers (same options, same
  storage), so the path and the card can never disagree.
- Come back any time: **Me → Tell me about you**, the gold card on the path, or the card at the top
  of Explore. In **Me → My discovery card** every line has a pen that reopens just that question.
- "Later" always works. Nothing is locked behind it.

## 2. The shared path with a prospect

Express interest in someone who is interested too (with *Unlock everything* on, try Warm Shaheen or
Quiet River), then **Open your shared path**.

1. **Seven lights, together.** One written question under each light: Niyyah, Aaina, Guftagu, Sulh,
   Ghar, Deen, Ufuq. They are answered in order. You write, you seal, and only then do both answers
   open side by side, with one stated preference compared underneath and a line from the guide.
   A sealed answer cannot be edited.
2. **"Would you like to take this further?"** Asked after the seventh light. Your answer is private;
   the other person learns it only if theirs is also yes.
3. **Bring your wali in.** Name, relationship and mobile number. The request goes to the wali.
4. **The wali approves on their own screen.** In the prototype you open that screen yourself
   (*Prototype: open the wali's screen*). It shows who their ward has met, what they are approving
   and what they are not. They can approve, wait, or decline, and later withdraw.
5. **The conversation opens only when both walis have approved.** It looks and behaves like a chat:
   bubbles, a typing indicator, read ticks. The seven lights stay **pinned as a bar** across the top.
   Tap any of them at any time for a calming line, three questions you might ask (tapping one drops
   it into the message box), what you both wrote under that light, a private note, and a switch for
   **We have talked this through**.
6. **The final question.** When all seven are ticked: "Do you see them as your future spouse, and
   do you wish to move toward marriage?" Private again until both say yes.
7. **Both walis are told**, and the screen changes to what happens next: the families meet.

At every step there is a way to wait ("I need more time"), a way to step back respectfully, and a
labelled *Prototype: simulate…* control to see the other outcome (they say no, their wali declines).

**Me → My wali** shows the saved contact and lets you change or remove it. Either closes any open
conversation until the new wali approves.

## 3. How it feels

- **The guide.** A small lantern card with one sentence for the moment you are in: before the first
  light, while waiting, when a wali declines, before the final question, when it ends. All of them
  are in `www/js/content/together.js` (`GUIDE`, and `tip`/`calm` on each section).
- **Mist.** Every change of screen is covered by a bank of cloud that drifts across and clears.
  Inside a lesson a single wisp crosses between steps.
- **Sound.** Every press makes a quiet bell tone; they wander through one pentatonic scale, so
  tapping quickly sounds like a small melody instead of a click track. Lighting a lantern rings a
  singing bowl with a rising run of notes. Sending and receiving messages, flipping a card and
  breathing have their own sounds. Nothing is a recording: `www/js/sound.js` builds each tone from
  sine waves and a soft reverb, so the app ships no audio files.
- **Small movements.** A ring of light where your finger lands, words that arrive one after another
  in the guide's questions, a bead of light travelling the thread of the path, slow rays behind a lit
  lantern, sparks when two answers open, a little horizon under each chapter of the conversation.
- **Me → How it feels** has two switches: **Sound**, and **Stillness** (no mist, almost no motion).
  The phone's own "reduce motion" setting is respected automatically.

## 0.3.1: sliders that are not binary, and a weekend you can hear

The three sliders (when upset, weekends, listening or speaking) used to be read as left, middle or
right. They are now read in **seven positions**, each with its own words, shown under the slider as
you move it and used on your card and in Explore's comparisons. For weekends:

| Position | Words |
|---|---|
| far left | Almost always quiet, at home |
| | Mostly quiet, at home |
| a little left | Usually quiet, with a plan now and then |
| middle | A balance: some quiet, some company |
| a little right | Usually with people, with a quiet day in between |
| | Mostly full of people and plans |
| far right | Almost always full of people and plans |

The phrases are in `www/js/content/journey.js` (`say:` on each `scale` step).

**"A good weekend is…"** (Aaina, second step) now has a scene above the slider and a sound under it,
and both blend continuously as the slider moves:

- **Left:** night sky, moon, stars, fireflies, one lit window, one cup of tea. A breeze, three
  crickets and a grasshopper's rattle far off.
- **Middle:** dusk. Tea for two, a second window lit. The crickets thin out and two quiet voices
  come in.
- **Right:** warm evening, every window lit, strings of lights, a full tray, talk rising from the
  courtyard. Seven voices over one another and the odd cup on a saucer.

The slider's thumb carries a moon, a cup or a cluster of lights to match. The single beep on
release is gone from this slider; the other two keep it. People are heard, not drawn.

The chatter is not a recording. It is seven synthetic voices (a buzz shaped by two moving filters,
the way a mouth shapes vowels) with no words in them. That keeps the app free of audio files and
licences, but it may sound artificial; if it does, the alternative is two short licensed recordings
(a night field and a room of people) cross-faded the same way. The code is in `www/js/sound.js`
(`ambience`), the drawing in `www/js/art.js` (`sceneWeekend`).

## 0.3.2: the "take it further?" card

On a real phone the card that asks "Would you like to take this further?" was laid out in five
narrow columns and its button ran off the screen. Cause: the card's style name (`ask`) was also the
name of the suggested-question buttons in the chat, whose side-by-side layout leaked onto it. The
card kinds are now prefixed (`sg-ask`, `sg-wali`…), and the two cards that ask something ("take it
further?" and "ready for the question?") are stacked rows, centred, with one large button.
`tests/browser-path.mjs` now checks this layout at 390 and 320 pixels wide.

## Decisions I made that you should check

These are product decisions hiding inside the build. Each is easy to change.

1. **Wali approval is now required for everyone.** The blueprint said an optional "trusted
   supporter". Your request makes it a gate, so that is what is built. Two groups are not served by
   a hard gate: people with no wali able to take the part (reverts, orphans, estranged families),
   and people for whom involving family is unsafe. The form has a "My situation is different" note
   that says so honestly, but there is no alternative route yet. This needs a decision made with
   scholars and safeguarding advisers before any real user meets it.
2. **A man's "wali".** In fiqh the wali is the bride's guardian. You asked for both sides to bring
   one, so for a man the app asks for "the elder who will speak for your family" (father, mother,
   elder brother…). Check the wording with whoever advises you on fiqh.
3. **The wali does not read the messages.** The wali's screen says: "You will not see their
   messages unless your daughter chooses to show you." Some families and scholars will expect the
   opposite (a guardian present in the conversation). It is one of the biggest design choices in
   the product and it should be made deliberately. The guide's first line in the chat ("Write as
   though both families could read every line") is written to work either way.
4. **Seven written answers before any chat.** This is slow on purpose. If testers stall here, the
   first thing to try is letting the last three lights be answered in any order.
5. **Narrative answers given in the conversation are shown on the card by default** (each with a
   switch on the review screen). 0.2's editor keeps its own rule: off until switched on.
6. **"We have talked this through" is ticked by one person** in the prototype. With two real
   phones it should need both.

## What is still simulated or missing

- No second device: the prospect's seven answers, their yes, their wali's approval and their chat
  replies are prepared samples. Replies to the suggested questions are specific; anything else gets
  a short neutral acknowledgement.
- No message is sent to a wali. A real version needs accounts, a server, an invitation by SMS or
  WhatsApp, the wali's own sign-in, and their consent to being contacted at all.
- The wali's phone number is someone else's personal data. Here it sits unencrypted in the app's
  storage; use a made-up number.
- No moderation, reporting, blocking or message retention policy. A real chat needs all four.
- All wording (questions, tips, the wali screen) is a draft. It has not been reviewed by scholars,
  counsellors or safeguarding advisers.

## Files to know

| File | What to edit there |
|---|---|
| `www/js/content/taaruf.js` | the profile conversation: questions, options, the spoken lines |
| `www/js/content/together.js` | the seven shared questions, follow-up questions and replies, every guide line, wali relationships |
| `www/js/content/people.js` | the sample people, including their seven answers |
| `www/js/shared-path.js` | the rules: what must be true before each stage opens |
| `www/js/sound.js` | every sound (scale, volumes, the bowl) |
| `www/css/app.css` | all styling; the 0.3 block is at the end |

## Tests

- `npm test`: 20 checks, 11 of them new (order of the lights, private yes/no, wali rules, chat
  closed until both approve, withdrawal, deleting a wali, stepping back, the card's privacy).
- `node tests/browser-smoke.mjs`: the 0.2 walk-through, unchanged, still passes.
- `node tests/browser-path.mjs`: new. Plays a new person from the welcome screen through the first
  step, the fourteen questions, the card, seven lights, both walis, the conversation, the final
  question and the families screen. Also measures the sound output and checks Stillness.

See `VALIDATION_0.3.md` for what was and was not checked.
