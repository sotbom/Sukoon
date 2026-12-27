# Sukoon — marriage preparation and intentional matchmaking (prototype 0.9.6)

**New in 0.9.6:** admins can add admins from the Admin screen; a suspension not lifted in 30 days ends in deletion; Delete my account waits 14 days and can be undone by signing in; a taken name is kept with a number; a private Star on introductions, and starred people near the top of Explore. Database step 18 (`supabase/16_admins_deletion_stars.sql`).

**New in 0.9 (0.9.0 to 0.9.5):** an eye on every password box; an Admin screen inside the app (reports, no-wali reasons, suspend and lift, invitation codes, a log); delete my account and sign out; unique chosen names; a closed pilot with invitation codes, the promises before Explore and a privacy statement in plain words; Explore shows a fair, different slice each day. Database steps 13 to 17 (`supabase/11_admin.sql` to `15_explore_rotation.sql`). The steps for the owner are in `brain/03 Status/Next_Steps.md`.

**New in 0.8.5:** a way back from every first screen; kinder endings with an optional reason; the person interested in you glows in Explore; a word of guidance at each step; notifications with sound that pop up. Database step 10. See [what is new in 0.8.5](docs/WHATS_NEW_0.8.5.md).

**New in 0.8.2:** real photos, added by each person, shown only when both agree; demo photos removed. Run `supabase/06_photos.sql` first. See [what is new in 0.8.2](docs/WHATS_NEW_0.8.2.md).

**New in 0.8.1:** walis see no names; reply and delete for everyone; "take this forward to our families?"; a copy for your own wali; notices inside the app. Run `supabase/05_family_notices.sql` first. See [what is new in 0.8.1](docs/WHATS_NEW_0.8.1.md).

**New in 0.8:** the real conversation between two people, opened only when both said yes and each wali condition is met; exclusive mode while it is open; report and block. Run `supabase/04_conversation.sql` first. See [what is new in 0.8](docs/WHATS_NEW_0.8.md).

**New in 0.7:** Explore and the seven lights between two real people: you choose to appear, see each other, show interest in secret until it is mutual, write the seven lights (each sealed before the other is shown), say whether to take it further, and bring wali or declared no-wali in. The real conversation is the next version. See [what is new in 0.7](docs/WHATS_NEW_0.7.md).

**New in 0.6:** a real wali invitation between two phones (a code the person passes on, the wali accepts and answers requests on their own phone), and a switch that stops sample people answering by themselves. See [what is new in 0.6](docs/WHATS_NEW_0.6.md).

**New in 0.5:** the app now has a server (Supabase). Creating your key creates a real account, and you can sign in with your ID on another phone. See [what is new in 0.5](docs/WHATS_NEW_0.5.md).

**New in 0.4:** the app first asks whether you are looking for a match or are a wali; a sign-in ID and password that encrypt everything on the phone; a declared route for people who cannot involve a wali; and "send a copy to my wali" in the conversation. See [what is new in 0.4](docs/WHATS_NEW_0.4.md).

**New in 0.3:** a conversation that writes your card for you after your first step; a shared path with each prospect (seven lights, then "take it further?", wali approval, a WhatsApp-style conversation with seven pinned topics, the final question, and both walis informed); a guide with a word for each step; mist between screens; and soft synthesised sounds. Start with [what is new in 0.3](docs/WHATS_NEW_0.3.md). 0.3.1 reworks the sliders: seven graded answers instead of three, and a weekend slider whose picture and sound blend from a still night to a full house. Everything from 0.2 is kept ([0.2 guide](docs/WHATS_NEW_0.2.md)).


> "Sukoon" is a working title. The blueprint has not settled a name; change it in three
> places when you do (see [Renaming](#renaming-the-app)).

A learning-first prototype of the product described in
`README_Marriage_Preparation_and_Matchmaking_Blueprint_v0.3.md` and
`Spouse_Assessment_Form_Question_Audit.md`.

**What it is:** a phone app with a path of seven "lights" (stations). Each light is a few
short, interactive steps in the style of Mimo or Brilliant, plus flashcards and private
reflections. After the first light, a small Explore section opens with pseudonymous sample
profiles, plain-language comparisons, mutual interest and a simultaneous answer reveal.

**What it is not, yet:** nobody's identity is verified, the lessons have not been reviewed by
scholars or counsellors, and the interface is English only. Since 0.5 there are real accounts
on a server (Supabase); since 0.7 real people can meet; since 0.8 they can talk. Fictional
sample people still exist for showing the app, and are always marked as such.

---

## 1. Get the Android APK (about 15 minutes, no software to install)

The APK is built for you by GitHub. You do not need Android Studio.

1. **Create a GitHub account** at github.com if you do not have one.
2. **Create a repository:** the "+" menu, then *New repository*. Give it any name
   (for example `sukoon`). Leave every "add a file" option unticked. Click *Create repository*.
3. **Upload the project:** on the empty repository page click *uploading an existing file*.
   Unzip `sukoon-prototype.zip`, open the unzipped folder, select **everything inside it** and
   drag it into the browser. Scroll down and click *Commit changes*.
4. **Check that the pipeline was uploaded.** In the repository you should see a folder called
   `.github`. Some computers hide folders that start with a dot, so it may have been skipped.
   If it is missing: *Add file → Create new file*, type the name
   `.github/workflows/build-apk.yml`, paste in the contents of
   `docs/workflow-copies/build-apk.yml.txt`, and commit. (Do the same for `deploy-web.yml`
   if you want the web link.)
5. **Watch it build:** open the *Actions* tab. If GitHub asks, click the button to enable
   workflows. A run called **Build Android APK** starts by itself; if it does not, select it on
   the left and click *Run workflow*. It takes roughly 5 to 8 minutes.
6. **Download:** when the run shows a green tick, open the repository's **Releases** (right-hand
   side of the main page) → *Latest demo build* → `sukoon-demo-latest.apk`.
   The same file is also under *Artifacts* at the bottom of the finished run.
7. **Install:** open the `.apk` on an Android phone. Android will ask you to allow installs from
   your browser or file manager; allow it once.

Every later change you commit to `main` produces a fresh APK the same way. New builds install
over the old one without uninstalling, because the pipeline signs them with the same debug key.

**If the build fails:** open the failed run, click the step with the red cross, copy the last
30 lines of its log, and paste them to Claude. See [Troubleshooting](#troubleshooting).

> Honest status: the web app was run end to end in a real browser engine at phone size before
> delivery (all 21 lessons, every step type, Explore, mutual reveal, journal). The GitHub pipeline
> itself could not be run from where it was written, because that environment has no Android SDK.
> It uses the current, standard Capacitor 8 build steps, but treat the first run as its test.

## 2. Get a web link instead (works on iPhones too)

The app is a plain web app, so it can also be opened from a link and added to a home screen.

- **GitHub Pages (free, repository must be public):** *Settings → Pages → Source: GitHub Actions*,
  then *Actions → Deploy web demo → Run workflow*. The link appears on the finished run.
- **Cloudflare Pages or Netlify (free, works with private repositories):** connect the
  repository and set the output folder to `www`. There is no build command.

## 3. Run it on your own computer

No install or build step. From the project folder:

```bash
python3 -m http.server 8080 --directory www
```

then open `http://localhost:8080`. In Chrome, press F12 and switch on the phone-size view.

---

## How the project is laid out

```text
www/                      THE APP. Plain HTML, CSS and JavaScript. No build step.
  index.html
  css/app.css             all styling (colours and type are defined at the top)
  js/app.js               start-up, navigation, tab bar, mist between screens, Android back button
  js/store.js             everything the app remembers (on-device only)
  js/art.js               every graphic, drawn as SVG (lanterns, arches, avatars, illustrations)
  js/dom.js               small helpers (elements, icons, sheets, toasts)
  js/sound.js             every sound, synthesised on the device (no audio files)
  js/guide.js             the guide's tip card, spoken text, sparks and clouds
  js/shared-path.js       THE RULES after mutual interest: lights, wali, conversation, decision
  js/content/journey.js   THE CURRICULUM: seven lights, 21 lessons, 30 flashcards  <- edit this
  js/content/people.js    sample profiles and their seven written answers
  js/content/taaruf.js    the questions that build a person's card                  <- edit this
  js/content/together.js  the seven shared questions, follow-up questions, guide tips <- edit this
  js/content/brand.js     name and tagline
  js/screens/             one file per screen (journey, lesson, review, explore, journal, me,
                          taaruf, together = shared path + wali + conversation + the question)
  fonts/                  Lora, Poppins, Scheherazade New, Noto Nastaliq Urdu (SIL Open Font License); KFGQPC Hafs for the Qur'an
android-overlay/          app icon, splash screens, debug signing key (copied in during the build)
.github/workflows/        build-apk.yml (APK) and deploy-web.yml (web link)
capacitor.config.json     app id and name for Android
tools/make-assets.mjs     regenerates icons and splash screens from the lantern drawing
docs/LAUNCH_PLAN.md       demo launch pipeline, costs, and when you need a team
```

### Changing what the app teaches

Open `www/js/content/journey.js`. Each light has lessons; each lesson is a list of steps.
The step types are documented at the top of that file:

| Step | What the learner does | Right answer? |
|---|---|---|
| `read` | reads one idea with an illustration | – |
| `breathe` | a calm pause | – |
| `flip` | turns over new flashcards (they join Review) | – |
| `choice`, `multi` | picks one or several answers | yes, with a kind explanation |
| `sort` | sends statements to one of two groups | yes |
| `order` | taps steps into sequence | yes |
| `build` | completes a sentence from word chips | yes |
| `poll`, `scale` | states a preference; can feed the discovery card | **no** |
| `reflect` | writes privately; always skippable | **no** |

Rule carried over from the blueprint: only factual or skill questions are marked. Values,
faith and family questions are never graded, and sensitive ones stay off the discovery card
until the person switches them on.

Each step that replaces part of the original Google Form records it in `src` (for example
`src: 'Q19, Q23–24'`), so the audit's question numbers stay traceable.

### How the design follows the blueprint

| Blueprint requirement | Where it shows in the prototype |
|---|---|
| Self-understanding before searching | Explore is locked until the first light is lit |
| No scores or rankings | comparisons are sentences ("You both chose…"), never a percentage |
| Values before visibility | pseudonyms and geometric avatars in discovery; demo photos only after separate mutual permission |
| No endless feed | three introductions a day; passing does not summon a replacement |
| Gamification rewards effort only | no hearts, lives, streaks or leaderboards; missing a day costs nothing |
| One-sided interest reveals nothing | interest stays private unless it is mutual |
| Simultaneous answer reveal | under each of the seven lights, both answers are sealed before either is shown |
| Family involvement | the conversation opens only after both walis approve; either wali can withdraw |
| Decisions are private until mutual | "take it further?" and the final question reveal nothing unless both say yes |
| No batch form for the profile | the card is built by a one-question-at-a-time conversation, every question skippable |
| Exits are successes | "Step back respectfully", with no reason asked and no rating |
| Private journal is never matching input | reflections stay in Journal; sharing is a separate, later choice |
| No batch 49-question form | questions arrive a few at a time inside lessons, all skippable |

### Renaming the app

1. `www/js/content/brand.js` (name, Urdu, tagline)
2. `capacitor.config.json` (`appName`, and `appId` if you want a different package id)
3. `www/manifest.webmanifest` and the `<title>` in `www/index.html`

---

## Troubleshooting

| Symptom | Likely cause and fix |
|---|---|
| No workflow appears in *Actions* | The `.github` folder was not uploaded. See step 4 above. |
| Run never starts on upload | Your default branch is not `main`. Use *Run workflow*, or rename the branch to `main`. |
| "Publish on the Releases page" shows a warning | The repository restricts workflow permissions. The APK is still under *Artifacts*. To fix: *Settings → Actions → General → Workflow permissions → Read and write*. |
| Fails in "Build the APK" with an SDK or Gradle version message | Capacitor or the GitHub build image moved on. Paste the log to Claude; it is usually a one-line version change. |
| Phone says "App not installed" | An older copy signed with a different key is installed. Uninstall it once, then install again. |
| Phone refuses the APK as from an unknown developer | See the Android sideloading note in `docs/LAUNCH_PLAN.md`; use the web link meanwhile. |

## Things to know before sharing it

- **The debug signing key in `android-overlay/` is public by design.** It exists so test builds
  update cleanly. Never use it for a Play Store release; a private release key comes later.
- **Lesson content is a draft.** It has not been reviewed by scholars, marriage educators or
  safeguarding advisers. Say so to testers.
- **Storage on the phone is encrypted** with the person's password once they have a sign-in ID.
  Without an ID it is readable by anyone who uses that phone.
- **The server can read** cards, sealed answers and, during the pilot, conversation messages.
  The privacy statement in the app (About, and before Explore) says so in plain words.
- **The wali is a real second account**, invited with a code. A person could still act as their
  own wali with a second account (B-04); the owner accepted this for the pilot.
- **Sound and motion can be switched off** in *Me → How it feels*. The sounds were measured by
  a test, not listened to, before delivery: judge them on a real phone.
- **English only** for now. Urdu script appears in the light names; full Urdu is a next step.
