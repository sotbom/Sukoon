// TAARUF (introduction): the conversation that builds a person's card.
// One question at a time, in the voice of a kind elder, instead of a settings form.
// Every question can be skipped. Nothing here is graded or ranked.
//
// Each item:  key     where the answer is kept (S.profile[key] when store is 'profile', else S.answers[key])
//             kind    'one' | 'many' | 'text'
//             from    reuse the options of the lesson question that saves the same key (so the
//                     path and this conversation can never disagree)
//             say     the question, as spoken;  sub  a quieter second line;  ack  said after answering
//             label   the name of this line on the discovery card
//             sensitive  stays off the card until the person switches it on
//
// DRAFT wording. Review with users and advisers before real use.

import { LESSONS } from './journey.js';

const lessonStep = (key) => LESSONS.flatMap((l) => l.steps).find((s) => s.save === key);

export const CHAPTERS = [
  { id: 'roots', name: 'Roots', line: 'Where you come from.' },
  { id: 'days', name: 'Your days', line: 'What fills them.' },
  { id: 'ahead', name: 'The home ahead', line: 'What you hope for.' },
  { id: 'words', name: 'Your own words', line: 'What a list of answers cannot say.' },
];

export const TAARUF = [
  // ── Roots ──
  { key: 'age', store: 'profile', chapter: 'roots', kind: 'one', label: 'Age', wrap: true,
    say: 'Let us begin with the simple things. How old are you?',
    sub: 'Shown as a range. Never a date of birth.',
    opts: [['18–21', '18 to 21'], ['22–25', '22 to 25'], ['26–29', '26 to 29'], ['30–34', '30 to 34'], ['35–39', '35 to 39'], ['40+', '40 or more']],
    ack: 'Thank you.' },
  { key: 'region', store: 'profile', chapter: 'roots', kind: 'one', label: 'Home', wrap: true,
    say: 'And where is home, these days?',
    sub: 'A city is enough. No address, ever.',
    opts: ['Lahore', 'Karachi', 'Islamabad', 'Rawalpindi', 'Faisalabad', 'Multan', 'Peshawar', 'Quetta', 'Hyderabad', 'Sialkot', 'Gilgit', 'Elsewhere in Pakistan', 'Outside Pakistan'].map((c) => [c, c]),
    ack: 'A good place to begin from.' },
  { key: 'languages', chapter: 'roots', kind: 'many', from: 'languages', label: 'Languages', wrap: true,
    say: 'Which languages feel like home to you?',
    sub: 'Choose every one you could argue, joke or pray in.',
    ack: 'The language you laugh in matters more than the one on your degree.' },
  { key: 'family_now', chapter: 'roots', kind: 'one', label: 'Family',
    say: 'Tell me about the home that raised you.',
    opts: [
      ['joint', 'A joint family', 'Several generations under one roof'],
      ['nuclear', 'A nuclear family', 'Parents and children'],
      ['close', 'Close-knit', 'Separate homes, always in each other’s lives'],
      ['spread', 'Spread across the map', 'Family in other cities, or overseas'],
    ],
    ack: 'Every kind of home teaches something.' },

  // ── Your days ──
  { key: 'occupation', chapter: 'days', kind: 'one', label: 'These days',
    say: 'What fills your days at the moment?',
    opts: [
      ['study', 'Studying'], ['work', 'Working'], ['business', 'Running something of my own'],
      ['home', 'Caring for home and family'], ['between', 'Between things, for now'],
    ],
    ack: 'All honest work is honourable. A time of rest is fine too.' },
  { key: 'stage', store: 'profile', chapter: 'days', kind: 'text', max: 120, label: 'In a few words', share: 'profile:stage',
    say: 'In a few words, what would you tell someone you do?',
    sub: 'This sits under your name on your card.',
    ph: 'Final-year pharmacy student',
    ack: 'Plainly said.' },
  { key: 'education', chapter: 'days', kind: 'one', label: 'Studies',
    say: 'How far have your studies taken you, so far?',
    sub: 'No answer here is better than another.',
    opts: [
      ['school', 'School', 'Matric or intermediate'], ['bachelor', 'A bachelor’s degree'], ['master', 'A master’s, or beyond'],
      ['deeni', 'Religious studies'], ['skill', 'A skilled trade or diploma'],
    ],
    ack: 'Learning takes many roads.' },

  // ── The home ahead ──
  { key: 'work', chapter: 'ahead', kind: 'one', from: 'work', label: 'Work and study',
    say: 'Now look ahead. After marriage, how do you picture work and study, for both of you?',
    ack: 'Good. Two people’s plans have to fit into one life.' },
  { key: 'living', chapter: 'ahead', kind: 'one', from: 'living', label: 'Where to live',
    say: 'And the roof over you both. Where do you picture living?',
    ack: 'Good to know before hearts get involved.' },
  { key: 'relocate', chapter: 'ahead', kind: 'one', from: 'relocate', label: 'Moving',
    say: 'If your spouse’s work or study called them elsewhere, would you go?',
    ack: 'Every answer here is fine. Thank you for being honest.' },
  { key: 'children', chapter: 'ahead', kind: 'one', from: 'children', label: 'Children',
    say: 'Children. What do you hope for?',
    sub: 'A hope, not a promise. Children are a gift from Allah, and He decides.',
    ack: 'Thank you for telling me.' },
  { key: 'marital', chapter: 'ahead', kind: 'one', sensitive: true, label: 'Married before',
    say: 'Have you been married before?',
    sub: 'This stays private unless you choose to show it.',
    opts: [['never', 'Never married'], ['divorced', 'Divorced'], ['widowed', 'Widowed']],
    ack: 'Thank you for trusting me with that.' },

  // ── Your own words ──
  { key: 'about', store: 'profile', chapter: 'words', kind: 'text', long: true, max: 700, label: 'In my words', share: 'profile:about',
    say: 'Now, in your own words. How would someone who loves you describe you?',
    sub: 'Two or three honest lines. This is the first thing people read about you.',
    ph: 'I like slow mornings, strong chai, and people who can disagree kindly…',
    ack: 'That sounds like a person, not a biodata.' },
  { key: 'hopes', store: 'profile', chapter: 'words', kind: 'text', long: true, max: 700, label: 'The life I hope for', share: 'profile:hopes',
    say: 'Last one. Describe an ordinary evening in the home you hope to build.',
    ph: 'Dinner made together, phones on the shelf, family close enough to drop in…',
    ack: 'May it be written for you.' },
];

for (const q of TAARUF) {
  if (q.from) q.opts = lessonStep(q.from).opts;
  q.many = q.kind === 'many';
}
export const taarufByKey = (key) => TAARUF.find((q) => q.key === key);
