# Launch plan: from this prototype to a first demo, and beyond

Prepared 13 November 2026, alongside prototype 0.1. Prices and platform rules below were checked
on that date; the sources are listed at the end. Re-check anything you are about to pay for.

## The short answers

| Your question | Answer |
|---|---|
| Do I need a server for the demo? | **No.** The app runs entirely on the phone and the sample profiles ship inside it. |
| When do I need one? | The moment two **real** people must see each other's information. Not before. |
| What does the demo cost? | **Nothing.** GitHub builds the APK and can host the web link for free. |
| First unavoidable payment? | **US$25, once,** for a Google Play developer account, when you want Play testing. |
| How far can I go solo with Claude? | Through a polished learning app, a full click-through of the matching mechanics on fictional profiles, user testing, Urdu, and a closed beta of the learning-only app. |
| When do I need software experts? | **Before any real person's profile is stored on a server.** That is one step, not a gradual slope. See "Where solo ends". |

## How the pieces connect

```text
You edit files in www/  ──►  commit to GitHub (main)
                                   │
                 ┌─────────────────┴─────────────────┐
                 ▼                                   ▼
     "Build Android APK" workflow          "Deploy web demo" workflow
     Capacitor wraps www/ ► Gradle         copies www/ to GitHub Pages
                 │                                   │
                 ▼                                   ▼
   Releases ► sukoon-demo-latest.apk        a link that opens on any phone
   (Android testers install it)             (iPhone testers use this)
```

There is no server anywhere in that picture. State lives in each tester's own phone.

## Stages

Each stage ends with a decision. Do not start the next one until you can answer it.

### Stage 0 — This week: get it onto your own phone  (cost: 0)

1. Follow `README.md` section 1 to get the APK, or section 2 for the web link.
2. Go through all seven lights yourself, slowly, as a user.
3. Note every place the wording feels wrong, preachy, or unlike how people around you speak.

**Decision:** is the *feeling* right (calm, unhurried, respectful)? If not, fix that before anyone else sees it.

### Stage 1 — Weeks 1–4: watch 8–10 people use it  (cost: 0)

- Pick people who resemble real users: men and women, different cities, at least two who are
  not comfortable in English, at least two who are sceptical of apps for this.
- Sit beside them (or share a screen). Say nothing. Watch where they hesitate, skip or sigh.
- Ask afterwards: *What would you never type into this? At what point would you want your
  family involved? What was missing from a profile before you could say yes or no?*
- Collect answers in a simple form or notebook. Do not add tracking to the app.
- Bring the notes back to Claude and revise `journey.js` and the Explore screens.

**Decision:** do people finish the first light without being pushed, and do they say the
comparisons told them something a biodata would not?

### Stage 2 — Months 1–3: learning-only closed beta, 30–100 people  (cost: US$25)

This is the blueprint's "Phase 1: private marriage-preparation MVP". Still no server.

- Have the lesson content reviewed by at least one qualified scholar and one marriage
  counsellor or educator. This is the single most important spend of effort at this stage.
- Add Urdu. The app keeps all text in two content files, so this is mostly translation.
- Encrypt the on-device journal (Claude can implement this with the platform keystore;
  have it looked over when your first engineer arrives).
- Register a Google Play developer account and run a **closed test**. For a new personal
  account Google requires 12 testers opted in for 14 continuous days before you may publish
  publicly, so the beta does double duty.
- Keep Explore labelled as a demonstration with fictional people, or hide it in this build.
  Do not let the store listing suggest a live matchmaking service yet.

**Decision:** do people come back for the learning alone? The blueprint's first principle is
that the product must be worth using for someone who is not searching. If it is not, more
matching features will not save it.

### Stage 3 — Months 3–6: prove the matching mechanics without real profiles  (cost: 0–25/month)

You can learn most of what you need before taking on anyone's data:

- **Simulated introductions.** Volunteers use Explore against a larger set of fictional
  profiles you write. You measure what they open, where they express interest, which
  comparisons change their mind. No personal data leaves any phone.
- **Paper pilot.** With 10–20 consenting volunteers and a trusted intermediary, run the
  staged process by hand: pseudonymous cards, mutual interest, one shared answer revealed
  together, guided topics. You are testing the *sequence*, not the software.
- In parallel, design the server with Claude: data model, permission rules from blueprint
  section 15, the question schema from section 24.6. Build it against fake data only.

**Decision:** do people say the staged process helped them decide, including deciding *no*?

### Stage 4 — The line: real profiles  (team and budget required)

Everything in the blueprint's Phases 2 and 3 sits here: accounts, identity verification,
a discovery index, photos, messaging, supporters, moderation. Do not cross this line solo.
See the next section for exactly who you need.

## Where solo ends

| You and Claude can do this | You need a qualified person for this |
|---|---|
| All screens, graphics, animation, interaction design | A security review of anything that stores real users' data |
| Lesson drafts, the question schema, Urdu groundwork | Scholar and counsellor sign-off on the content |
| The whole matching flow on fictional profiles | Account security: sign-in, recovery, one-person-one-account |
| APK and web builds, Play closed testing of the learning app | Identity verification integration (NADRA or another provider) and its contract |
| User research plans and synthesis | End-to-end encrypted chat and the cryptography behind simultaneous reveal |
| Server design and a prototype running on fake data | Privacy policy, terms, consent wording, and advice on Pakistani law |
| Landing page, store listing drafts, pitch material | Moderation, reporting, appeals and incident response: people on call, not code |

Why the right-hand column cannot be delegated to an AI: Claude can write that code, and
will, but cannot be accountable for it, attack your live system to test it, answer a report
at 2 a.m., or sign a legal opinion. In this product the cost of a mistake is a person's
safety or reputation, sometimes inside their own family.

**First hires, in order** (part-time or contract is fine to begin with):

1. A senior engineer with mobile and backend security experience, to own the server.
2. An independent security reviewer for a one-off assessment before any real-user launch
   (the blueprint makes this a launch gate).
3. A lawyer who knows Pakistani data and cyber-crime law.
4. A trust-and-safety lead once introductions are live.

## Keeping cost low

| Item | Cost now | Notes |
|---|---|---|
| Code hosting and APK builds (GitHub) | 0 | Builds are free on public repositories; private ones get 2,000 free minutes a month, and one build takes a few of them. |
| Web demo hosting | 0 | GitHub Pages (public repositories on the free plan) or Cloudflare Pages (works with private ones). |
| Google Play developer account | US$25 once | Needed for Play testing and publishing. |
| iPhone | 0 for now | Use the web link. Apple's paid developer membership can wait until you have evidence. |
| Backend, when Stage 4 begins | 0, then about US$25/month | A managed service such as Supabase: the free tier is enough to build on but pauses after a week idle; the paid tier removes that. |
| The real budget | get quotes | Security review, legal advice, verification-provider fees, content reviewers, moderation staff. These, not servers, are what this product costs. |

Habits that keep it cheap:

- **No server until real profiles.** It is the biggest saving and the biggest risk reduction.
- **One codebase.** The same `www/` folder is the Android app, the iPhone web app and the demo link.
- **Content is data.** Lessons and profiles live in two files; changing them needs no engineer.
- **Test ideas with fiction and paper** before paying to build them.
- **Managed services over your own servers** when the time comes.

## Things that can trip the demo

- **Android is tightening sideloading.** Google's developer-verification programme has begun
  in Brazil, Indonesia, Singapore and Thailand and is due to expand worldwide in 2027. After
  that, an APK from an unregistered developer needs extra steps to install. For testers in
  Pakistan the APK installs normally today. To stay ahead of it, either rely on the web link,
  or register: a free "limited distribution" account covers up to 20 devices, and a Play
  Console account covers the rest. When you register, switch to a private signing key; the
  debug key in this repository is public.
- **Play treats matchmaking apps as adults-only.** Dating and matchmaking apps must switch on
  "Restrict Minor Access" in Play Console and meet Google's child-safety standards. Plan for
  18+ from the first store listing.
- **Pakistan has no comprehensive data-protection act in force yet**, though a bill has been
  pending for years and PECA 2016 already applies. Build to the blueprint's standard, not to
  the legal minimum, and have counsel re-check before Stage 4.

## Frank notes

1. **"Mechanics first, security later" is right for a demo and wrong one step later.** Later
   has to mean *before the first real profile*, not *after launch*. The stages above are
   arranged so that you never hold real data without the people who can protect it.
2. **The vocabulary was changed from "chakras" to "lights".** The mechanic you asked for is
   intact: seven stations, each with its own colour, unlocked one at a time, climbing upward.
   But the blueprint's audience is practising Muslims and its advisers will be scholars;
   chakra language would give some of them a reason to distrust the app before trying it.
   Lanterns, light and Urdu station names carry the same feeling without that risk. It is one
   file to change if you disagree.
3. **The hard problem is not software.** A matching service needs enough verified men and
   women of compatible age in the same place at the same time. Start with one city or one
   community you can reach in person, and let the learning app build the audience first.
4. **Women's safety decides whether this works.** If women and their families do not trust
   it, there is no product. Test with women first and weight their feedback most.
5. **The lessons are the product at this stage.** Graphics earn a first look; content earns
   the second visit. It needs reviewers more than it needs features.
6. **No streaks means you must measure differently.** Track whether people say they
   understand themselves better and ask better questions, as section 16 of the blueprint
   describes, not daily opens.
7. **"Sukoon" is a placeholder.** Check app-store and trademark conflicts before growing fond of it.

## Sources checked on 13 November 2026

- Google Play testing requirement for new personal accounts: https://support.google.com/googleplay/android-developer/answer/14151465
- Google Play policy for dating and matchmaking apps: https://support.google.com/googleplay/android-developer/answer/16838200
- Android developer verification: https://developer.android.com/developer-verification
- GitHub plans and Actions allowances: https://docs.github.com/en/get-started/learning-about-github/githubs-plans
- Cloudflare Pages free plan: https://pages.cloudflare.com/
- Supabase plans: https://supabase.com/pricing (limits as reported by independent reviews dated September and October 2026)
- Pakistan data-protection status: https://www.recordinglaw.com/world-laws/world-data-privacy-laws/pakistan-data-privacy-laws/
- Capacitor 8 requirements: https://capgo.app/blog/upgrade-capacitor-app-to-capacitor-8/
