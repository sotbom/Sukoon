// SAMPLE PEOPLE. Every profile here is fictional and exists only to demonstrate the
// discovery mechanics. No real person's data is in this prototype.
//
// Discovery rules carried over from the blueprint (sections 5C, 7):
//   - pseudonymous handles, no photos, no legal names, no family status or income
//   - no compatibility percentage; only plain statements of what both people chose
//   - a few introductions a day, never an endless feed

import { LIGHTS, LESSONS, scaleSay, scaleBand } from './journey.js';
import { TAARUF } from './taaruf.js';
import { S } from '../store.js';

const W = (o) => ({ g: 'woman', ...o });
const M = (o) => ({ g: 'man', ...o });

export const PEOPLE = [
  W({ id: 'w1', family: 'nuclear', handle: 'Quiet River', age: '25–29', region: 'Lahore', langs: ['Urdu', 'Punjabi', 'English'], stage: 'Teaches secondary-school science',
    about: 'I like slow mornings, strong chai and students who argue back. I am looking for someone who can disagree with me kindly and laugh soon after.',
    hopes: 'A small home full of books, near enough to both families to drop in for dinner.',
    essentials: 'That we can disagree without shouting, and that my teaching is respected.',
    prefs: { living: 'near', relocate: 'within', children: 'later', work: 'both', money: 'mixed', chores: 'free', photos: 'close', family_role: 'alongside', practice: 'room', pace: 30, social: 40, repair_style: 'alone' },
    topics: ['books', 'faith', 'food', 'poetry'], likesBack: true,
    answers: {
      sulh: 'My sister and I fell out over who should care for our mother after her surgery. I kept score out loud, which I regret. We only fixed it when I asked what she was afraid of instead of listing what I had done. Now I ask that question first.',
      ghar: 'Maghrib prayed, phones on the shelf, something simple cooked together. One of us reading aloud a paragraph the other has to hear. In bed before eleven.',
      niyyah: 'I have a full life and I want to share it, not escape it. Now, because I finally know what I am offering, and I would rather choose carefully than be hurried later.',
      aaina: 'I go quiet when I am tired, and it can look like distance. It is not. Give me an hour and a cup of chai and I come back kinder.',
      guftagu: 'Usually a day late, and in writing first. I draft what I want to say so that I do not say the sharper version. Then I ask for ten minutes.',
      deen: 'Fajr on time, patience with thirty teenagers, and not carrying a grudge to bed. On the days I manage two of the three, I am grateful.',
      ufuq: 'Still teaching, perhaps heading a department. A small home with too many books, and Fridays shared between both our families.',
    } }),
  W({ id: 'w2', family: 'joint', handle: 'Morning Jasmine', age: '22–25', region: 'Multan', langs: ['Saraiki', 'Urdu'], stage: 'Final-year pharmacy student',
    about: 'I am the first in my family to reach university. I want a home where learning does not stop after the wedding.',
    hopes: 'Living with family at first, working at a hospital pharmacy, and teaching my younger cousins on weekends.',
    essentials: 'That I finish my degree and may work in a hospital afterwards.',
    prefs: { living: 'joint', relocate: 'depends', children: 'later', work: 'both', money: 'shared', chores: 'roles', photos: 'offline', family_role: 'lead', practice: 'woven', pace: 70, social: 65, repair_style: 'now' },
    topics: ['family', 'faith', 'food', 'news'], likesBack: false,
    answers: {
      sulh: 'A classmate copied my lab report and I told the whole group before telling her. She was wrong, and so was the way I handled it. I apologised for the public part. Next time I would speak to the person first.',
      ghar: 'Everyone in the courtyard after dinner, my father telling the same three stories, tea twice. I like a full house.',
      niyyah: 'My parents are ready and, honestly, so am I. I would like a partner while I am still becoming who I will be, so that we grow in the same direction.',
      aaina: 'I talk things through out loud, straight away. If you need silence first, tell me, or I will follow you from room to room.',
      guftagu: 'Immediately, and with too many words. I am learning to say the one sentence that matters first.',
      deen: 'Praying beside my mother, reading a page of Qur’an with its meaning, and being useful to someone before Maghrib.',
      ufuq: 'Working in a hospital pharmacy, helping my younger cousins through their exams, and insha’Allah a child or two in a busy house.',
    } }),
  W({ id: 'w3', family: 'nuclear', handle: 'Amber Chinar', age: '28–32', region: 'Islamabad', langs: ['Urdu', 'English', 'Pashto'], stage: 'Works in public health',
    about: 'Fieldwork taught me patience and my nieces taught me negotiation. I value honesty more than smoothness.',
    hopes: 'Work that matters, possibly abroad for a few years, and a marriage where plans are made by two people.',
    essentials: 'Honesty, even when it is uncomfortable. Big decisions are made by both of us.',
    prefs: { living: 'own', relocate: 'abroad', children: 'unsure', work: 'both', money: 'mixed', chores: 'free', photos: 'close', family_role: 'after', practice: 'room', pace: 25, social: 35, repair_style: 'alone' },
    topics: ['work', 'news', 'travel', 'books'], likesBack: true,
    answers: {
      sulh: 'I disagreed with a colleague about a village survey and went quiet for two days, which she read as contempt. It was actually me thinking. I have learned to say “I need a day, I am not angry” out loud.',
      ghar: 'A walk before sunset, a simple dinner, then each of us doing our own thing in the same room. Company without performance.',
      niyyah: 'I waited until I knew I was choosing marriage, not just agreeing to it. I would like someone to plan a life with, as an equal.',
      aaina: 'I need a quiet hour after work before I am good company. And I will tell you the truth, even when a softer lie is available.',
      guftagu: 'I think first, sometimes for a day, then say it plainly. I have learned to announce the thinking so it is not mistaken for sulking.',
      deen: 'Prayer that is not rushed, work done honestly, and one thing given away. I keep it simple so that I keep it.',
      ufuq: 'Possibly abroad for a few years of work, then home. A marriage where both of us still have something of our own to talk about at dinner.',
    } }),
  W({ id: 'w4', family: 'close', handle: 'Gentle Monsoon', age: '24–28', region: 'Karachi', langs: ['Urdu', 'Sindhi', 'English'], stage: 'Runs a small home bakery',
    about: 'I show care through food and by remembering small things. I would like a husband who is close to his family and can still stand beside me.',
    hopes: 'Growing the bakery slowly, children fairly early if Allah wills, and Sunday lunches that last all afternoon.',
    essentials: 'That he is kind to my family, and that my bakery stays mine to run.',
    prefs: { living: 'near', relocate: 'stay', children: 'soon', work: 'stages', money: 'shared', chores: 'roles', photos: 'close', family_role: 'alongside', practice: 'woven', pace: 60, social: 75, repair_style: 'gesture' },
    topics: ['food', 'family', 'cricket', 'faith'], likesBack: true,
    answers: {
      sulh: 'A customer’s order went wrong and I blamed my brother, who had delivered it. The mistake was mine: I wrote the wrong date. I told him so in front of our mother, because that is where I had blamed him.',
      ghar: 'Something in the oven, the match on, cousins dropping in without calling first. Noise is how I know everyone is alright.',
      niyyah: 'I love looking after people, and I would like a home of my own to pour that into. Now, because the bakery stands on its feet and so do I.',
      aaina: 'My family is loud and always around. If you marry me you get all of them. I will protect our time, but I will not pretend they do not exist.',
      guftagu: 'I feed you first, then tell you. It is not a trick. I just cannot have a hard talk on an empty stomach, mine or yours.',
      deen: 'Bismillah over the first batch, Zuhr before the lunch rush, and sending something to the neighbour who lives alone.',
      ufuq: 'A proper shop with two ovens, children if Allah wills, and Sunday lunches that take all afternoon.',
    } }),
  W({ id: 'w5', family: 'joint', handle: 'Still Deodar', age: '30–34', region: 'Peshawar', langs: ['Pashto', 'Urdu'], stage: 'Teaches Qur’an to children',
    about: 'I am quiet by nature. I am looking for steadiness and good manners more than big plans.',
    hopes: 'A calm joint home, teaching in the mornings, and a husband who talks to me before deciding.',
    essentials: 'That we pray together, and that he talks to me before he decides.',
    prefs: { living: 'joint', relocate: 'within', children: 'soon', work: 'home', money: 'shared', chores: 'roles', photos: 'offline', family_role: 'lead', practice: 'woven', pace: 20, social: 20, repair_style: 'write' },
    topics: ['faith', 'family', 'poetry'], likesBack: false,
    answers: {
      sulh: 'My aunt decided something about my future without asking me, and I said nothing for months. The silence cost more than the conversation would have. I eventually told her, respectfully, and she listened.',
      ghar: 'Isha, a little recitation, tea with my mother. Early to sleep. I do not need much.',
      niyyah: 'I would like to build a home that pleases Allah, and to do it well. I have waited for someone steady rather than someone impressive.',
      aaina: 'I am slow to speak and slower to complain. Please ask me twice. The first answer is usually “it is fine.”',
      guftagu: 'With difficulty. I write it down, make dua, and then say it in a few words. I am grateful when someone makes that easier.',
      deen: 'Teaching the children their lesson well, Qur’an after Fajr, and guarding my tongue. A quiet day is a good day.',
      ufuq: 'A calm home, still teaching in the mornings, children of my own to teach, and a husband who consults me.',
    } }),
  W({ id: 'w6', family: 'nuclear', handle: 'Bright Kinnow', age: '26–30', region: 'Faisalabad', langs: ['Punjabi', 'Urdu', 'English'], stage: 'Software tester, working remotely',
    about: 'Loud laugh, soft heart. I ask a lot of questions because I would rather know now than be surprised later.',
    hopes: 'Our own place, both of us working, travel when we can afford it.',
    essentials: 'No secrets about money. We both work, and we both do the housework.',
    prefs: { living: 'own', relocate: 'within', children: 'later', work: 'both', money: 'separate', chores: 'free', photos: 'open', family_role: 'after', practice: 'personal', pace: 80, social: 70, repair_style: 'now' },
    topics: ['tech', 'cricket', 'travel', 'books'], likesBack: true,
    answers: {
      sulh: 'My flatmate and I argued about money for the bills. I wanted to settle it that minute; she needed a day. I pushed and it got worse. Now I ask “now or later?” before starting.',
      ghar: 'Cooking badly together, a series we both pretend not to be hooked on, and talking over it the whole time.',
      niyyah: 'I like my life, and I would like a teammate in it. Now, because I have stopped looking for perfect and started looking for honest.',
      aaina: 'I want to solve things the minute they appear. If you need time, say “later” and give me an hour. I can wait for a clock, not for a mystery.',
      guftagu: 'Directly, probably too directly. These days I ask “now or later?” first. That one question has saved me a lot of apologies.',
      deen: 'Prayers on time even on deadline days, no flattering the bug reports, and calling my grandmother. My faith lives mostly in small honesty.',
      ufuq: 'Leading a small team, our own flat, a trip or two a year, and a marriage where we still make each other laugh.',
    } }),

  M({ id: 'm1', family: 'close', handle: 'Steady Cedar', age: '27–31', region: 'Lahore', langs: ['Urdu', 'Punjabi', 'English'], stage: 'Civil engineer on site projects',
    about: 'I am the eldest of four and still learning to ask for help. I am looking for a partner, not for someone to look after me.',
    hopes: 'A home of our own near my parents, both of us working, and Fridays kept free.',
    essentials: 'That we talk before we decide, and that my parents are always welcome.',
    prefs: { living: 'near', relocate: 'within', children: 'later', work: 'both', money: 'mixed', chores: 'free', photos: 'close', family_role: 'alongside', practice: 'room', pace: 35, social: 45, repair_style: 'alone' },
    topics: ['cricket', 'books', 'work', 'family'], likesBack: true,
    answers: {
      sulh: 'I overruled my younger brother on a family decision because I was sure I knew best. I was right about the decision and wrong about him. I apologised for not asking. I now ask first, even when I think I know.',
      ghar: 'Home before Maghrib for once, dinner made together, a walk, and my phone left in another room.',
      niyyah: 'I have spent years being responsible for others. I would like to be responsible with someone. I feel ready now because I have learned to ask for help.',
      aaina: 'I take charge without noticing. If I decide something that should have been ours, stop me. I will thank you, though perhaps not in that minute.',
      guftagu: 'I tend to fix first and talk after. I am practising the other order: say what I noticed, ask what you think, then fix it together.',
      deen: 'Fajr before the site opens, not cutting corners on someone else’s building, and dinner with my parents. Honest concrete is part of my deen.',
      ufuq: 'My own small practice, a home near my parents, Fridays kept free, and insha’Allah the beginnings of a family.',
    } }),
  M({ id: 'm2', family: 'joint', handle: 'Patient Indus', age: '29–33', region: 'Hyderabad', langs: ['Sindhi', 'Urdu'], stage: 'Runs the family cloth shop',
    about: 'Simple life, early mornings. I want a home where my mother is respected and my wife is heard. I know that takes work from me.',
    hopes: 'A joint home with clear boundaries, children if Allah wills, and the shop passed on in better shape than I found it.',
    essentials: 'That my mother is respected in our home, and my wife is too.',
    prefs: { living: 'joint', relocate: 'stay', children: 'soon', work: 'stages', money: 'shared', chores: 'roles', photos: 'offline', family_role: 'lead', practice: 'woven', pace: 55, social: 60, repair_style: 'gesture' },
    topics: ['family', 'faith', 'food', 'news'], likesBack: true,
    answers: {
      sulh: 'My uncle and I disagreed about a supplier and I raised my voice in front of the staff. I went to his house that night to apologise for the tone, not the opinion. We kept the supplier and the relationship.',
      ghar: 'Shop closed, dinner with everyone, tea on the roof. Talking about nothing important.',
      niyyah: 'My mother has asked for years. I waited until the shop was steady, and until I understood that a wife is to be heard, not managed.',
      aaina: 'I live with my family and I will not leave them. But I can close a door, and I will learn where our doors need to be.',
      guftagu: 'At night, over tea, once the shop is shut. I do not like to argue in front of others. You may need to tell me when it cannot wait.',
      deen: 'Opening the shop with Bismillah, fair measure for every customer, Maghrib with my father, and no debt hidden from anyone.',
      ufuq: 'The shop a little bigger, my parents cared for, children running between the cloth rolls, and a wife who is glad she chose this.',
    } }),
  M({ id: 'm3', family: 'nuclear', handle: 'Open Margalla', age: '26–30', region: 'Islamabad', langs: ['Urdu', 'English'], stage: 'Junior doctor',
    about: 'Long shifts taught me that kindness is mostly being tired and still gentle. I would like to marry someone with her own direction.',
    hopes: 'Specialist training, possibly abroad, and a marriage that survives two busy careers.',
    essentials: 'That she has her own goals, and can live with my long hospital shifts for a few years.',
    prefs: { living: 'own', relocate: 'abroad', children: 'unsure', work: 'both', money: 'mixed', chores: 'help', photos: 'close', family_role: 'after', practice: 'room', pace: 30, social: 30, repair_style: 'alone' },
    topics: ['books', 'work', 'travel', 'tech'], likesBack: false,
    answers: {
      sulh: 'I snapped at a nurse after a bad night and told myself it was the stress. It was still me. I apologised the next morning, in front of the people who had heard it.',
      ghar: 'Honestly: sleep. On a good day, a slow dinner and a long conversation with no clock.',
      niyyah: 'I see every week how short life can be. I would like to build something that is not a career. Now, because I have learned I cannot do everything alone.',
      aaina: 'My hours are bad and sometimes I come home with nothing left. It is not about you. I am learning to say so instead of going silent.',
      guftagu: 'Too clinically, I am told. I list the facts. I am working on starting with how I feel, which is harder than any exam.',
      deen: 'Treating the last patient as carefully as the first, praying wherever the shift allows, and being gentle when I am tired.',
      ufuq: 'Through specialist training, possibly abroad, beside a wife whose own work matters as much as mine. Children are a question I hold honestly.',
    } }),
  M({ id: 'm4', family: 'close', handle: 'Warm Shaheen', age: '24–28', region: 'Rawalpindi', langs: ['Punjabi', 'Urdu', 'Pashto'], stage: 'Electrician, studying for a diploma at night',
    about: 'I did not grow up with much and I am proud of what I have built. I am looking for honesty and a good sense of humour.',
    hopes: 'My own workshop one day, a wife who studies or works if she wants to, and a loud, happy house.',
    essentials: 'Honesty about money from the first day, and prayer in our home.',
    prefs: { living: 'near', relocate: 'within', children: 'soon', work: 'both', money: 'shared', chores: 'free', photos: 'close', family_role: 'alongside', practice: 'woven', pace: 75, social: 70, repair_style: 'now' },
    topics: ['cricket', 'family', 'food', 'tech'], likesBack: true,
    answers: {
      sulh: 'A friend borrowed money and avoided me. I complained about him to everyone except him. When I finally asked directly, he was ashamed, not dishonest. We made a plan. I talk to the person now.',
      ghar: 'Work clothes off, tea, cricket highlights, my mother’s cooking. Everybody talking at once.',
      niyyah: 'I built my work with my own hands, and I would like to build a home the same way. I am ready to share what I have, even though it is not yet much.',
      aaina: 'I am loud when I am happy and loud when I am upset. It passes quickly. Tell me if it is too much; I would rather know.',
      guftagu: 'Straight away and straight out. Then I worry I said it badly and say it again, better. Bear with the first attempt.',
      deen: 'Honest wiring that nobody will ever see, Jumu’ah with my friends, and giving my mother my wages before I spend any.',
      ufuq: 'My own workshop with my name on the door, a diploma on the wall, a noisy happy house, and my wife studying if she wishes.',
    } }),
  M({ id: 'm5', family: 'spread', handle: 'Calm Karakoram', age: '31–35', region: 'Gilgit', langs: ['Urdu', 'English', 'Shina'], stage: 'College lecturer; guides treks in summer',
    about: 'I like silence, mountains and long letters. I am slow to speak when upset, and I have learned to say so.',
    hopes: 'A quiet life with room for two people’s solitude, and summers outdoors.',
    essentials: 'Room for quiet, and a wife who tells me plainly when something is wrong.',
    prefs: { living: 'own', relocate: 'depends', children: 'later', work: 'stages', money: 'separate', chores: 'free', photos: 'offline', family_role: 'after', practice: 'personal', pace: 15, social: 25, repair_style: 'write' },
    topics: ['travel', 'poetry', 'books', 'faith'], likesBack: true,
    answers: {
      sulh: 'On a trek I disagreed with my co-guide about turning back. I went silent, he took it as agreement, and we nearly made a bad call. I learned that my silence is not neutral. I say “I disagree, give me a minute” now.',
      ghar: 'A fire or a heater, two books, tea. Words when we have them.',
      niyyah: 'I have been content alone, which is why I trust this wish. I would like someone to be quiet with. Solitude has started to feel like a habit, not a choice.',
      aaina: 'I need more silence than most people. It is how I rest, not how I punish. And I disappear into the mountains for some weeks each summer.',
      guftagu: 'Slowly, and often in a letter. I have learned to say “I disagree, give me a minute” so that my silence is not taken for consent.',
      deen: 'Fajr while the peaks turn pink, teaching honestly, and leaving every campsite cleaner than I found it.',
      ufuq: 'Still teaching, still walking, a small house with a wood stove, and someone across the room who does not need me to talk.',
    } }),
  M({ id: 'm6', family: 'joint', handle: 'Kind Orchard', age: '28–32', region: 'Quetta', langs: ['Balochi', 'Urdu', 'Pashto'], stage: 'Accountant',
    about: 'Careful with money, generous with time. I want to build something steady, and I would like to be asked the hard questions early.',
    hopes: 'A joint home to begin with, savings before spending, and a wife who tells me when I am wrong.',
    essentials: 'No debt for show, not even for the wedding. We plan our money together.',
    prefs: { living: 'joint', relocate: 'within', children: 'later', work: 'stages', money: 'shared', chores: 'roles', photos: 'close', family_role: 'lead', practice: 'room', pace: 50, social: 50, repair_style: 'write' },
    topics: ['news', 'work', 'family', 'cricket'], likesBack: false,
    answers: {
      sulh: 'I corrected my father’s accounts in front of a client. The numbers were right and the moment was wrong. I apologised privately and we agreed I would raise things afterwards.',
      ghar: 'Dinner with the family, the news, and a notebook where I plan the week. I find that restful.',
      niyyah: 'I want a steady life with someone who will tell me when I am wrong. Now, because my savings and my character are both finally in order, or close.',
      aaina: 'I plan everything, including spontaneity. If I bring out a notebook during a disagreement, it is care, not bureaucracy.',
      guftagu: 'Privately, and with examples. I learned that the hard way. I prefer one clear conversation to a week of hints.',
      deen: 'Balanced books, zakat worked out properly, Isha with my father, and never letting a client think the numbers are better than they are.',
      ufuq: 'A home of our own beside my parents, no debts, a child or two, and a wife who runs the family’s decisions with me.',
    } }),
];

// Sample people, or a real person from the server (0.7; kept in S.live.peers, see live.js).
export const personById = (id) => PEOPLE.find((x) => x.id === id) || S.live?.peers?.[id];

// The seven shared questions, the further questions for the conversation, and the sample
// replies now live in content/together.js.

// ---------- comparing stated answers ----------
// Plain statements of what both people chose. No scores, no inference about character.
const OPTION_LABEL = {};
for (const light of LIGHTS) for (const lesson of light.lessons) for (const s of lesson.steps) {
  if (s.t === 'poll' && s.save) OPTION_LABEL[s.save] = Object.fromEntries(s.opts);
}
for (const q of TAARUF) if (q.opts && !OPTION_LABEL[q.key]) OPTION_LABEL[q.key] = Object.fromEntries(q.opts.map(([v, label]) => [v, label]));
export const optionLabel = (key, v) => OPTION_LABEL[key]?.[v] ?? String(v);

export const TOPICS = [
  ['living', 'Where to live'], ['relocate', 'Moving for work or study'], ['children', 'Children'], ['work', 'Work and study'],
  ['money', 'Handling money'], ['chores', 'Housework'], ['photos', 'Photos online'], ['family_role', 'Family’s part in the search'], ['practice', 'Faith at home'],
];
const SCALES = { pace: 'When upset', social: 'Weekends' };
const scaleStep = (key) => LESSONS.flatMap((l) => l.steps).find((st) => st.save === key);
const list = (a) => (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1] : a[0]);
const lc = (s) => (/^I\b/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

export function compare(mine, person) {
  const align = [], discuss = [];
  let unanswered = 0;
  for (const [key, topic] of TOPICS) {
    const a = mine[key], b = person.prefs[key];
    if (a == null) { unanswered++; continue; }
    if (b == null) continue;
    if (a === b) align.push({ topic, text: `You both chose “${lc(optionLabel(key, a))}”.` });
    else discuss.push({ topic, text: `You chose “${lc(optionLabel(key, a))}”. They chose “${lc(optionLabel(key, b))}”.` });
  }
  for (const [key, topic] of Object.entries(SCALES)) {
    const a = mine[key], b = person.prefs[key], step = scaleStep(key);
    if (a == null) { unanswered++; continue; }
    if (b == null) continue; // they have not shared this one
    const A = lc(scaleSay(step, a)), B = lc(scaleSay(step, b));
    if (scaleBand(a) === scaleBand(b)) align.push({ topic, text: `You both said “${A}”.` });
    else if (Math.abs(a - b) <= 25) align.push({ topic, text: `Close. You said “${A}”; they said “${B}”.` });
    else discuss.push({ topic, text: `You said “${A}”. They said “${B}”.` });
  }
  const langs = (mine.languages || []).filter((x) => (person.langs || []).includes(x));
  if (langs.length) align.push({ topic: 'Language', text: `You both feel at home in ${list(langs)}.` });
  const topics = (mine.topics || []).filter((x) => (person.topics || []).includes(x)).map((x) => lc(optionLabel('topics', x)));
  if (topics.length) align.push({ topic: 'Conversation', text: `You both enjoy talking about ${topics.join(', ')}.` });
  return { align, discuss, unanswered };
}

// Three introductions a day, rotating through the sample pool.
export function todaysPeople(gender, day, status) {
  const pool = PEOPLE.filter((x) => x.g !== gender);
  const out = [];
  for (let i = 0; i < Math.min(3, pool.length); i++) { // passing on someone does not summon a replacement
    const person = pool[(day * 3 + i) % pool.length];
    if (!status[person.id]) out.push(person);
  }
  return out;
}

export { ADJECTIVES, ELEMENTS } from './names.js';
import { suggestHandle } from './names.js';
export function randomHandle() { return suggestHandle(PEOPLE.map(p => p.handle)); }
