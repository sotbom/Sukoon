// THE SEVEN LIGHTS, TOGETHER.
// After mutual interest, two people walk the same seven lights they each walked alone:
//   1. one written question per light, sealed by both and revealed together
//   2. one stated preference per light, shown side by side
//   3. later, in the conversation, further questions pinned under each light
//
// `seed`  the private reflection that can start the person's written answer
// `pref`  the preference shown side by side after the reveal
// `tip`   what the guide says once both answers are open
// `calm`  what the guide says inside the conversation, where feelings run higher
// `more`  further questions for the conversation: [question, how a sample person replies]
//
// DRAFT wording. The sample replies exist only so the prototype can be tried alone.

import { optionLabel } from './people.js';

const pole = (v, low, high, mid) => (v < 40 ? low : v > 60 ? high : mid);
const first = (text) => (text.match(/^.*?[.!?](?=\s|$)/) || [text])[0];
const list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0] || '');
const lc = (s) => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

const SAY = {
  living: {
    joint: 'With my family, in the joint home. I know that asks a lot, so I would like to hear what you would need for it to feel like yours too.',
    near: 'Our own place, close enough to my parents to drop in. Near, but with our own door.',
    own: 'Our own place, wherever work takes us. I think a new marriage needs room to find its own habits.',
    open: 'I am open. I would rather decide that with you than before you.',
  },
  relocate: {
    within: 'Within Pakistan, yes, for the right reason.',
    abroad: 'Yes, even abroad. I would see it as something we do together.',
    stay: 'I would find it hard to leave my family. I would rather be honest about that now.',
    depends: 'It depends on what for, and for how long. Ask me again with a real example.',
  },
  children: {
    soon: 'I hope for children fairly soon, if Allah wills.',
    later: 'I hope for children, after a few years of being just the two of us.',
    unsure: 'I am unsure, and I would rather say so than pretend.',
    no: 'I would prefer not to, and I know that is important to say early.',
  },
  money: {
    shared: 'One shared pot. In my experience separate accounts become separate lives.',
    mixed: 'Shared for the home, with a little that is personal to each of us, so nobody has to ask permission for small things.',
    separate: 'Mostly separate, with clear contributions. I find it keeps things fair.',
    open: 'I have no fixed view. I would like us to decide it together.',
  },
  work: {
    both: 'I picture us both working or studying, and both carrying the home.',
    home: 'I picture one of us mainly at home, but only if that person chooses it.',
    stages: 'I think it changes with the seasons of life, and we talk it through again each time.',
    open: 'I am still working that out, and I would like your view.',
  },
  practice: {
    woven: 'Woven into the day: prayers together when we can, and faith spoken about openly at home.',
    room: 'Central for me, with room for each of us to grow at our own pace.',
    personal: 'Mostly personal. I would never measure yours, and I would hope for the same.',
    inperson: 'That is one I would rather talk through properly than answer in a line.',
  },
  family_role: {
    lead: 'My family has led this from the start, and I am glad of them. The final yes is still mine.',
    alongside: 'They advise and I decide. They know about you already.',
    after: 'I wanted to be sure myself before involving them. From here, they are part of it.',
    complicated: 'It is complicated at home. I will tell you more as we go.',
  },
  repair: {
    alone: 'After some time alone. Then properly, and in person.',
    now: 'Quickly. Sometimes too quickly, before I have understood what I did.',
    gesture: 'With a gesture first, usually tea or food. The words follow.',
    write: 'In writing first. I find the right words more easily on paper.',
  },
  pray: {
    woven: 'Yes. It is one of the things I look forward to most.',
    room: 'Yes, where it comes naturally. I would not want it to become a test.',
    personal: 'Sometimes. I pray best alone, but I would like to learn together.',
    inperson: 'I would like to talk about that properly, in person.',
  },
};

export const SECTIONS = [
  { id: 'niyyah', seed: 'niyyah-3:0', pref: 'family_role', prefTitle: 'Family’s part in the search',
    q: 'Why do you want to marry, and why now?',
    sample: 'I would like a companion to build a calm, honest home with. Now, because I feel settled enough in myself to give as well as receive.',
    tip: 'Listen for the reason beneath the reason. “Because it is time” and “because I am ready” are different answers, and both can be honest.',
    calm: 'Intentions are easy to state and slow to show. You are not judging theirs today. You are only hearing it.',
    more: [
      ['What does a good marriage look like to you, five years in?', (p) => p.hopes],
      ['What are you most afraid of getting wrong?', (p) => pole(p.prefs.pace, 'Going quiet when I should speak. I am learning to say “I need a little time” out loud.', 'Pushing to settle things before the other person is ready.', 'Assuming, when I should have asked.')],
      ['How does your family feel about this introduction?', (p) => SAY.family_role[p.prefs.family_role]],
    ] },
  { id: 'aaina', seed: 'aaina-3:1', pref: 'pace', prefTitle: 'When upset',
    q: 'What is one thing about living with you that someone should know early?',
    sample: 'I need a little quiet after a long day before I am good company. It is rest, not distance.',
    tip: 'Someone who can name a fault of their own, plainly and without drama, is showing you something valuable.',
    calm: 'You are meeting a whole person, with habits. Notice whether you feel curious or alarmed. Both are information.',
    more: [
      ['When you are upset, what do you need first?', (p) => pole(p.prefs.pace, 'A little quiet. Then I come back and talk properly.', 'To talk it through straight away. Silence makes it grow, for me.', 'It depends on the day. I will try to tell you which kind it is.')],
      ['What does rest look like for you?', (p) => pole(p.prefs.social, 'A quiet evening at home. I refill slowly.', 'People. A full house rests me more than an empty one.', 'A bit of both: company first, then quiet.')],
      ['What would I notice about you in the first week?', (p) => 'Probably this. ' + first(p.about)],
    ] },
  { id: 'guftagu', seed: 'guftagu-3:0', pref: 'topics', prefTitle: 'What you enjoy talking about',
    q: 'When something is bothering you, how do you usually bring it up?',
    sample: 'I usually wait a day, then say it plainly. I am trying to wait less and soften more.',
    tip: 'You are reading how they speak about hard things, in the very act of doing it. That is the truest sample you will get.',
    calm: 'If a message stings, read it again tomorrow before you answer. Text carries no tone of voice.',
    more: [
      ['What do you most enjoy talking about?', (p) => 'Mostly ' + list(p.topics.map((t) => lc(optionLabel('topics', t)))) + '. I can go on for hours.'],
      ['How do you prefer to hear hard things?', (p) => pole(p.prefs.pace, 'Gently, and with a little warning. Then give me time.', 'Plainly, and soon. I would rather know today.', 'Kindly and clearly. I can take most things said that way.')],
      ['What should I never do in an argument with you?', (p) => pole(p.prefs.pace, 'Follow me when I have asked for a minute.', 'Walk away without saying when you will come back.', 'Bring back old things we had already settled.')],
    ] },
  { id: 'sulh', seed: 'sulh-3:0', pref: 'repair_style', prefTitle: 'After a disagreement',
    q: 'Describe a real disagreement with someone close to you. How did it end, and what would you do differently now?',
    sample: 'A sibling and I disagreed over a family duty. I went silent for a day, then asked to talk. We shared the work, and I apologised for disappearing. Now I say that I need time, instead of vanishing.',
    tip: 'Notice whether they are the hero of their own story. The answers worth trusting usually include “I was wrong about…”.',
    calm: 'You will disagree with this person one day. What matters is not whether, but how you both come back.',
    more: [
      ['How do you usually apologise?', (p) => SAY.repair[p.prefs.repair_style]],
      ['What helps you most after a disagreement?', (p) => optionLabel('repair_style', p.prefs.repair_style) + '. And knowing we are still on the same side.'],
      ['Is there something you find hard to forgive?', () => 'Being lied to about small things. Large mistakes I can understand.'],
    ] },
  { id: 'ghar', seed: 'ghar-3:0', pref: 'living', prefTitle: 'Where to live',
    q: 'What does a peaceful, ordinary evening at home look like to you?',
    sample: 'Dinner made together, prayers on time, phones away for an hour, and a little conversation about nothing important.',
    tip: 'Marriages are mostly ordinary evenings. Ask yourself whether you could live inside the one they described.',
    calm: 'Home, money and family are where real lives collide. A difference here is a conversation to have, not a door closing.',
    more: [
      ['Where would we live at first?', (p) => SAY.living[p.prefs.living]],
      ['How would we handle money?', (p) => SAY.money[p.prefs.money]],
      ['Would you move if my work or study needed it?', (p) => SAY.relocate[p.prefs.relocate]],
    ] },
  { id: 'deen', seed: 'deen-3:0', pref: 'practice', prefTitle: 'Faith at home',
    q: 'What does a good day of faith look like for you, in ordinary life?',
    sample: 'Prayers on time, honest work, and one kindness nobody saw. On the days I manage that, I sleep well.',
    tip: 'Do not measure. Two sincere people can describe very different days. Ask only whether the two days could share a home.',
    calm: 'Nobody here is being ranked, including you. Only Allah knows hearts.',
    more: [
      ['How do you hope faith will shape our home?', (p) => SAY.practice[p.prefs.practice]],
      ['Would you like us to pray or learn together?', (p) => SAY.pray[p.prefs.practice]],
      ['Who do you turn to with a religious question?', () => 'A teacher I trust and have known for years. I try not to take rulings from clips online.'],
    ] },
  { id: 'ufuq', seed: 'ufuq-3:0', pref: 'children', prefTitle: 'Children',
    q: 'Where do you hope your life will be, five years from now?',
    sample: 'Settled in work I respect, in a home that feels calm, close to family, and insha’Allah beginning a family of our own.',
    tip: 'Two good futures can still point in different directions. Better to see that now, kindly, than later.',
    calm: 'Hopes are not promises. Hold what you hear with an open hand.',
    more: [
      ['How do you feel about children, and when?', (p) => SAY.children[p.prefs.children]],
      ['How do you picture work and study for us both?', (p) => SAY.work[p.prefs.work]],
      ['What would you most want to pass on?', () => 'Honesty, and the habit of asking forgiveness quickly.'],
    ] },
];
export const sectionById = (id) => SECTIONS.find((s) => s.id === id);

// What a sample person says in the conversation.
export const OPENING = 'Assalamu alaikum. Alhamdulillah that we have reached here. Where would you like to begin?';
const RETURNS = ['And you?', 'What about you?', 'I would like to hear yours too.', 'How is it for you?'];
const ACKS = [
  'Thank you for telling me that.',
  'That helps me understand you better.',
  'I had not thought of it that way. Let me sit with it.',
  'JazakAllah for being honest about that.',
  'I appreciate you saying it plainly.',
];
export function sampleReply(person, text, n) {
  for (const s of SECTIONS) {
    const hit = s.more.find(([q]) => q === text.trim());
    if (hit) return hit[1](person) + ' ' + RETURNS[n % RETURNS.length];
  }
  return ACKS[n % ACKS.length];
}

// The guide's words at each turn of the road. Feelings run high here; the guide stays slow.
export const GUIDE = {
  start: 'Hearts move quickly here. Let your questions move slowly. One light at a time.',
  further: 'Seven answers are not a whole person. They are enough to decide one thing only: whether you would like to keep asking.',
  waitFurther: 'Waiting is part of this road. Make dua, and let the answer be whatever is good for you both.',
  wali: 'Bringing your family in does not end your choice. It gives your choice company.',
  waliWaiting: 'An elder who takes time is taking you seriously. Let them ask their questions.',
  chat: 'Write as though both families could read every line. Not from fear. From respect.',
  decision: 'Before you answer: pray istikhara, sleep on it, and speak to someone who loves you enough to tell you the truth. There is no clock on this screen.',
  waitDecision: 'Whatever comes back, you asked honestly. That is already a good thing.',
  families: 'May Allah place goodness in what comes next. Go gently now: families arrive with their own hopes and fears.',
  ended: 'A kind no protects two hearts. Thank them in your dua, and rest.',
  forWali: 'Before you decide, ask them what they noticed, and what they are unsure of. Your calm is a gift to them now.',
  // 0.8.5: a word at every turn (owner, 9 Dec)
  admired: 'Someone read your words and their heart answered. Before you answer, pause: whisper a short dua, and ask Allah for what is good for you.',
  answerInterest: 'They are waiting for your answer. Read them slowly, as you would wish to be read. A yes opens a gentle path; a "not for me" is kept private, and they are never shown it.',
  interestSent: 'You have taken a step, and the rest is not in your hands. Put your trust in Allah, and go on with your day.',
  mutual: '“And among His signs is that He created for you, from yourselves, mates, that you may find tranquillity (sukoon) in them.” (Qur’an 30:21) Walk slowly. This is only the beginning of asking.',
  photos: 'A face is a trust. Share it only when your heart and your wali are at ease, and lower your gaze in everything else.',
  waliPatience: 'Your patience is a gift to them. Good things grow slowly; keep them in your dua.',
  parting: 'Ending gently is an act of mercy. Leave a few kind words if you can: the other person will carry them.',
};

// Words of hope for the one whose conversation was ended by the other person (0.8.5).
export const PARTING_HOPE = [
  '“Perhaps you dislike a thing and it is good for you.” (Qur’an 2:216)',
  'This says nothing about your worth. Two good people can be meant for different homes.',
  '“Indeed, with hardship comes ease.” (Qur’an 94:6)',
  'What is written for you will not pass you by. Rest tonight; your path is still unfolding.',
];

export const WALI_RELATIONS = {
  woman: ['Father', 'Brother', 'Grandfather', 'Uncle', 'Another guardian'],
  man: ['Father', 'Mother', 'Elder brother', 'Elder sister', 'Uncle', 'Another elder'],
};

// What a wali calls the person they stand beside (D-53): "your son", never their name.
// `relation` is the wali's relation to the person (from WALI_RELATIONS), `gender` the person's.
const WARD = {
  father: ['son', 'daughter'], mother: ['son', 'daughter'],
  brother: ['brother', 'sister'], 'elder brother': ['brother', 'sister'], 'elder sister': ['brother', 'sister'],
  grandfather: ['grandson', 'granddaughter'], uncle: ['nephew', 'niece'],
};
export function wardLabel(relation, gender) {
  const pair = WARD[String(relation || '').trim().toLowerCase()];
  if (!pair || (gender !== 'man' && gender !== 'woman')) return 'The person you stand beside';
  return 'Your ' + pair[gender === 'man' ? 0 : 1];
}
// The only words a wali is shown about the other person.
export const OTHER_PERSON = 'a potential spouse';
