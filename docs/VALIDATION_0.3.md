# What was checked for 0.3, and what was not

Checked on 14 November 2026, in headless Chrome at phone size (390×844), plus 320×640 and a
1100px desktop window.

## Passed

| Check | How |
|---|---|
| State and privacy rules | `npm test`: 20 of 20 (9 from 0.2, 11 new) |
| 0.2 features still work | `tests/browser-smoke.mjs`, unchanged from 0.2: pass |
| New person → first step → profile conversation opens by itself | `tests/browser-path.mjs` |
| Fourteen questions, one per screen; answers stored; sensitive answer off the card | same |
| Card shows the answers; a pen reopens one question and returns | same |
| Seven lights: in order, sealed before shown, both answers open together | same, and unit tests |
| Conversation unreachable before the lights, with one wali, or after a withdrawal | same |
| Wali form refuses a number under seven digits | same |
| Conversation: seven pins, suggested question fills the box, sample reply arrives | same |
| Final question → both yes → families screen names the wali | same |
| Other outcomes: they say no (both points), your wali declines then approves, their wali declines, wali withdraws, wali changed, wali removed, "part with respect" | separate scripted run |
| Data from 0.1/0.2 loads; an old revealed answer is offered as a draft under Sulh | unit test and scripted run |
| Stillness switch removes the mist; navigation still works | `tests/browser-path.mjs` |
| No horizontal overflow at 320px on the new screens | same |
| No JavaScript errors in any run | every script fails on a page error |

## Sound: measured, not heard

The environment this was built in has no speakers. A test taps the sound engine's output and
measures it:

- every effect produces signal (quietest: mist between screens, peak 0.04; taps about 0.15; the
  bowl about 0.47, on a scale where 1.0 is the loudest a phone can play);
- ten rapid taps on top of a lantern being lit and the bowl peak at about 0.53, so nothing clips;
- with **Sound** switched off the output is exactly zero.

That proves the sounds exist, are quiet, and do not distort. It does not prove they are pleasant.
Please listen on a real phone, at normal volume and through earphones, and tell me what to change.
On Android the sounds follow the media volume, not the ringer.

## 0.3.1: the weekend slider

- `npm test` is now 24 of 24 (4 new: the seven bands, every slider's phrases, the weekend wording,
  card and comparison text).
- `tests/browser-path.mjs` now also drives the weekend slider: the words at five positions, the
  scene's layers at the left end, middle and right end, and the sound.
- **Sound, measured not heard.** At the quiet end about 29% of the sound's energy sits in the
  crickets' range (3.5 to 9 kHz) and the level is 0.03; at the busy end that share is under 1%, the
  energy is in the range of voices, and the level is 0.04. Peaks stay under 0.25 (1.0 would
  distort). A spectrogram shows what was intended: evenly pulsed cricket notes and rattle bursts on
  the left, syllable-shaped voice harmonics on the right. The sound stops when the step is left and
  when the app goes to the background. Whether the voices sound like people in a room, or like a
  machine imitating them, can only be judged by ear.

## Not checked

- **The APK in this bundle was not built by Gradle and has never been installed on a phone.** There
  is no Android SDK here. It was made by replacing the web files inside the 0.2 APK and re-signing
  it. What was checked: its signature verifies with an independent reader that also accepts the
  Gradle-built 0.2 APK; all 51 web files inside equal `www/`; every other entry is byte-identical
  to 0.2; `resources.arsc` is still uncompressed and aligned; Java and `unzip` read all 497 entries.
  If a phone refuses it, build with GitHub Actions as in the README: that is the real build.
- **Signing keys.** The 0.2 APK was signed with a different debug key from the one in
  `android-overlay/` (certificate SHA-256 beginning `2381c71a…`; the project key begins
  `d0b031ad…`). This APK and every GitHub-built APK use the project key. Android will therefore
  refuse to install them over the 0.2 APK: uninstall 0.2 first, which deletes its saved data.
  Builds from the project key update each other normally.
- The GitHub pipeline was not run. Only one step name in it changed.
- Sound and animation speed on real, older Android phones.
- Screen readers. Labels and live regions are in place; nobody has listened to them.
- Any wording with scholars, counsellors, safeguarding advisers or users.
