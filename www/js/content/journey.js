// THE CURRICULUM. Edit this file to change what the app teaches: no other code needs touching.
//
// DRAFT CONTENT. Written for the prototype from the blueprint (v0.3) and the Q1-49 audit.
// It must be reviewed by qualified scholars, marriage educators and safeguarding advisers
// before real users rely on it (blueprint sections 4.2, 16, 18).
//
// Step types (see screens/lesson.js for how each is drawn):
//   read     a short idea with an illustration
//   breathe  a calm pause
//   flip     flashcards introduced here (they then join the Review deck)
//   choice   one right answer (learning checkpoint, never a character test)
//   multi    several right answers
//   sort     drop statements into one of two groups
//   order    put steps in sequence
//   build    complete a sentence from word chips
//   poll     NO right answer; may save a preference under `save`
//   scale    NO right answer; a position between two poles, saved under `save`
//   reflect  private journal prompt; always skippable
//   story    a story told over several pages (pictures, styled text, passages, labelled rows) (D-98)
//   verse    a Qur'an verse or hadith: Arabic, translation, reference, then what it teaches (D-98)
// `src` records which questions of the founder's original form a step replaces.

const read = (title, body, art) => ({ t: 'read', title, body, art });
const breathe = (line) => ({ t: 'breathe', line });
const flip = (...ids) => ({ t: 'flip', ids });
const choice = (q, opts, a, why) => ({ t: 'choice', q, opts, a, why });
const multi = (q, opts, a, why) => ({ t: 'multi', q, opts, a, why });
const sort = (q, buckets, items, why, x = {}) => ({ t: 'sort', q, buckets, items, why, ...x });
const order = (q, items, why) => ({ t: 'order', q, items, why });
const build = (q, parts, bank, answers, why) => ({ t: 'build', q, parts, bank, answers, why });
const poll = (q, opts, note, x = {}) => ({ t: 'poll', q, opts, note, ...x });
const scale = (q, left, right, note, x = {}) => ({ t: 'scale', q, left, right, note, ...x });
// A slider is read in seven positions, not three, so "a little left of the middle" means something.
// `say` on a scale step gives the seven phrases, from the left end to the right end.
export const scaleBand = (v) => (v <= 12 ? 0 : v <= 27 ? 1 : v <= 42 ? 2 : v < 58 ? 3 : v < 73 ? 4 : v < 88 ? 5 : 6);
export const scaleSay = (step, v) => step.say?.[scaleBand(v)]
  ?? [`Almost always ${step.left}`, `Mostly ${step.left}`, `Usually ${step.left}`, 'Somewhere in between', `Usually ${step.right}`, `Mostly ${step.right}`, `Almost always ${step.right}`][scaleBand(v)];
const reflect = (title, prompt, x = {}) => ({ t: 'reflect', title, prompt, ...x });
const p = (...paras) => paras.map((s) => `<p>${s}</p>`).join('');
// 0.12 (D-98): stories, passages and colour marks. All of this is our own text, never a person's.
const story = (title, pages, x = {}) => ({ t: 'story', title, pages, ...x });
const verse = (title, v, after = '', x = {}) => ({ t: 'verse', title, ...v, after, ...x });
const pk = (t) => `<em class="pk">${t}</em>`;          // Arabic terms and key phrases, in pink
const ap = (t) => `<span class="hl-ap">${t}</span>`;   // the apology itself, in green
const ac = (t) => `<span class="hl-ac">${t}</span>`;   // taking responsibility and acting, in blue
const list = (...items) => `<ul class="sy-list">${items.map((i) => `<li>${i}</li>`).join('')}</ul>`;
const moral = (t) => `<p class="sy-moral">${t}</p>`;
// The Arabic, its translation and its reference, as one framed block. Every passage must be checked
// by a scholar before release (owner, 16 Dec 2026).
// Qur'an text is copied exactly from the King Fahd Complex's own Hafs text, because the Mushaf font is made for that spelling
// (D-112). Never retype it: tests/arabic.test.mjs compares every verse with tests/fixtures/mushaf-verses.json.
export function passage({ ar, en, ref, kind = 'quran' }) {
  const tag = kind === 'hadith' ? 'Hadith' : 'Qur’an';
  return `<figure class="vr vr-${kind}"><span class="vr-tag">${tag}</span>`
    + `<p class="vr-ar" dir="rtl" lang="ar">${ar}</p><p class="vr-en">“${en}”</p><figcaption>${ref}</figcaption></figure>`;
}
const AYAH = {
  fath1: { ar: 'إِنَّا فَتَحۡنَا لَكَ فَتۡحࣰا مُّبِينࣰا', en: 'Indeed, We have given you a clear victory.', ref: 'Al-Fath 48:1' },
  hujurat13: { ar: 'يَٰٓأَيُّهَا ٱلنَّاسُ إِنَّا خَلَقۡنَٰكُم مِّن ذَكَرࣲ وَأُنثَىٰ وَجَعَلۡنَٰكُمۡ شُعُوبࣰا وَقَبَآئِلَ لِتَعَارَفُوٓاْۚ إِنَّ أَكۡرَمَكُمۡ عِندَ ٱللَّهِ أَتۡقَىٰكُمۡۚ', en: 'O people, We created you from a male and a female, and made you nations and tribes so that you may know one another. The most honoured of you with Allah is the one who is most mindful of Him.', ref: 'Al-Hujurat 49:13' },
  fourthings: { kind: 'hadith', ar: 'تُنْكَحُ الْمَرْأَةُ لِأَرْبَعٍ: لِمَالِهَا، وَلِحَسَبِهَا، وَلِجَمَالِهَا، وَلِدِينِهَا، فَاظْفَرْ بِذَاتِ الدِّينِ تَرِبَتْ يَدَاكَ', en: 'A woman is married for four things: her wealth, her family status, her beauty and her deen. Choose the one with deen, and you will succeed.', ref: 'Sahih al-Bukhari 5090' },
  proposes: { kind: 'hadith', ar: 'إِذَا خَطَبَ إِلَيْكُمْ مَنْ تَرْضَوْنَ دِينَهُ وَخُلُقَهُ فَزَوِّجُوهُ، إِلَّا تَفْعَلُوا تَكُنْ فِتْنَةٌ فِي الْأَرْضِ وَفَسَادٌ عَرِيضٌ', en: 'If someone whose deen and character you are pleased with proposes to you, then marry (your daughter) to him. If you do not, there will be trouble on earth and great harm.', ref: 'Jami‘ at-Tirmidhi 1084' },
  rum21: { ar: 'وَمِنۡ ءَايَٰتِهِۦٓ أَنۡ خَلَقَ لَكُم مِّنۡ أَنفُسِكُمۡ أَزۡوَٰجࣰا لِّتَسۡكُنُوٓاْ إِلَيۡهَا وَجَعَلَ بَيۡنَكُم مَّوَدَّةࣰ وَرَحۡمَةًۚ', en: 'And among His signs is that He created for you spouses from among yourselves, so that you may find tranquility in them, and He placed between you affection and mercy.', ref: 'Ar-Rum 30:21' },
  nisa128: { ar: 'فَلَا جُنَاحَ عَلَيۡهِمَآ أَن يُصۡلِحَا بَيۡنَهُمَا صُلۡحࣰاۚ وَٱلصُّلۡحُ خَيۡرࣱۗ', en: 'There is no blame on them if they make peace between themselves, and peace is best.', ref: 'An-Nisa 4:128' },
  baqarah233: { ar: 'فَإِنۡ أَرَادَا فِصَالًا عَن تَرَاضࣲ مِّنۡهُمَا وَتَشَاوُرࣲ فَلَا جُنَاحَ عَلَيۡهِمَاۗ', en: 'If both parents wish to stop breastfeeding the child, by mutual consent and consultation, there is no blame on them.', ref: 'Al-Baqarah 2:233' },
  baqarah187: { ar: 'هُنَّ لِبَاسࣱ لَّكُمۡ وَأَنتُمۡ لِبَاسࣱ لَّهُنَّۗ', en: 'They are a garment for you, and you are a garment for them.', ref: 'Al-Baqarah 2:187' },
  nisa19: { ar: 'وَعَاشِرُوهُنَّ بِٱلۡمَعۡرُوفِۚ', en: 'And live with them in kindness.', ref: 'An-Nisa 4:19' },
  taha94: { ar: 'يَبۡنَؤُمَّ لَا تَأۡخُذۡ بِلِحۡيَتِي وَلَا بِرَأۡسِيٓۖ إِنِّي خَشِيتُ أَن تَقُولَ فَرَّقۡتَ بَيۡنَ بَنِيٓ إِسۡرَٰٓءِيلَ', en: 'O son of my mother, do not seize me by my beard or my head. I feared you would say that I had divided the Children of Israel.', ref: 'Ta-Ha 20:94' },
  araf151: { ar: 'رَبِّ ٱغۡفِرۡ لِي وَلِأَخِي', en: 'My Lord, forgive me and my brother.', ref: 'Al-A‘raf 7:151' },
  family: { kind: 'hadith', ar: 'خَيْرُكُمْ خَيْرُكُمْ لِأَهْلِهِ، وَأَنَا خَيْرُكُمْ لِأَهْلِي', en: 'The best of you are those who are best to their families, and I am the best of you to my family.', ref: 'Jami‘ at-Tirmidhi 3895, narrated by Aisha; also Ibn Majah 1977' },
  home: { kind: 'hadith', ar: 'كَانَ يَكُونُ فِي مِهْنَةِ أَهْلِهِ، فَإِذَا حَضَرَتِ الصَّلاَةُ خَرَجَ إِلَى الصَّلاَةِ', en: 'He used to be <em class="pk">busy serving his family</em>, and when the time for prayer came, he went out to pray.', ref: 'Sahih al-Bukhari 676' },
  // the married path, lights 4 to 7 (0.14.1, D-108). A scholar must check each before release.
  nisa4: { ar: 'وَءَاتُواْ ٱلنِّسَآءَ صَدُقَٰتِهِنَّ نِحۡلَةࣰۚ', en: 'And give the women their mahr as a free gift.', ref: 'An-Nisa 4:4' },
  spend: { kind: 'hadith', ar: 'إِذَا أَنْفَقَ الرَّجُلُ عَلَى أَهْلِهِ يَحْتَسِبُهَا فَهُوَ لَهُ صَدَقَةٌ', en: 'When a man spends on his family, hoping for Allah’s reward, it is charity for him.', ref: 'Sahih al-Bukhari 55' },
  shura: { ar: 'وَأَمۡرُهُمۡ شُورَىٰ بَيۡنَهُمۡ', en: '…and whose affairs are decided by consultation among themselves.', ref: 'Ash-Shura 42:38' },
  isra23: { ar: 'وَقَضَىٰ رَبُّكَ أَلَّا تَعۡبُدُوٓاْ إِلَّآ إِيَّاهُ وَبِٱلۡوَٰلِدَيۡنِ إِحۡسَٰنًاۚ', en: 'Your Lord has commanded that you worship none but Him, and that you be good to your parents.', ref: 'Al-Isra 17:23' },
  brother: { kind: 'hadith', ar: 'لَا يُؤْمِنُ أَحَدُكُمْ حَتَّى يُحِبَّ لِأَخِيهِ مَا يُحِبُّ لِنَفْسِهِ', en: 'None of you truly believes until he loves for his brother what he loves for himself.', ref: 'Sahih al-Bukhari 13' },
  notfarak: { kind: 'hadith', ar: 'لَا يَفْرَكْ مُؤْمِنٌ مُؤْمِنَةً، إِنْ كَرِهَ مِنْهَا خُلُقًا رَضِيَ مِنْهَا آخَرَ', en: 'A believing man should not hate a believing woman. If he dislikes one of her habits, he will be pleased with another.', ref: 'Sahih Muslim 1469' },
  secret: { kind: 'hadith', ar: 'إِنَّ مِنْ أَشَرِّ النَّاسِ عِنْدَ اللَّهِ مَنْزِلَةً يَوْمَ الْقِيَامَةِ الرَّجُلَ يُفْضِي إِلَى امْرَأَتِهِ وَتُفْضِي إِلَيْهِ ثُمَّ يَنْشُرُ سِرَّهَا', en: 'Among the worst people in Allah’s sight on the Day of Judgement is a man who is close with his wife, and she with him, and then he spreads her secret.', ref: 'Sahih Muslim 1437' },
  morsel: { kind: 'hadith', ar: 'وَإِنَّكَ لَنْ تُنْفِقَ نَفَقَةً تَبْتَغِي بِهَا وَجْهَ اللَّهِ إِلَّا أُجِرْتَ عَلَيْهَا، حَتَّى مَا تَجْعَلُ فِي فِي امْرَأَتِكَ', en: 'You will not spend anything for the sake of Allah without being rewarded for it, even the bite of food you put in your wife’s mouth.', ref: 'Sahih al-Bukhari 56' },
  race: { kind: 'hadith', ar: 'هَذِهِ بِتِلْكَ', en: 'This one is for that one.', ref: 'Sunan Abi Dawud 2578' },
  shepherd: { kind: 'hadith', ar: 'كُلُّكُمْ رَاعٍ، وَكُلُّكُمْ مَسْئُولٌ عَنْ رَعِيَّتِهِ', en: 'Each of you is a shepherd, and each of you is responsible for his flock.', ref: 'Sahih al-Bukhari 893' },
  mercyyoung: { kind: 'hadith', ar: 'لَيْسَ مِنَّا مَنْ لَمْ يَرْحَمْ صَغِيرَنَا وَيُوَقِّرْ كَبِيرَنَا', en: 'He is not one of us who does not show mercy to our young and respect to our elders.', ref: 'Jami‘ at-Tirmidhi 1919' },
  merciful: { kind: 'hadith', ar: 'مَنْ لَا يَرْحَمُ لَا يُرْحَمُ', en: 'Whoever does not show mercy will not be shown mercy.', ref: 'Sahih al-Bukhari 5997' },
  tahrim6: { ar: 'يَٰٓأَيُّهَا ٱلَّذِينَ ءَامَنُواْ قُوٓاْ أَنفُسَكُمۡ وَأَهۡلِيكُمۡ نَارࣰا', en: 'O you who believe, protect yourselves and your families from a Fire.', ref: 'At-Tahrim 66:6' },
  ummsalamah: { kind: 'hadith', ar: 'يَا نَبِيَّ اللَّهِ، أَتُحِبُّ ذَلِكَ؟ اخْرُجْ ثُمَّ لَا تُكَلِّمْ أَحَدًا مِنْهُمْ كَلِمَةً حَتَّى تَنْحَرَ بُدْنَكَ وَتَدْعُوَ حَالِقَكَ فَيَحْلِقَكَ', en: 'O Prophet of Allah, do you want them to do it? Go out. Do not say a word to anyone. Sacrifice your animal, and call your barber to shave your head.', ref: 'Sahih al-Bukhari 2731' },
};

// The lived-experience chain from the audit ("Recommended real-experience answer design").
const CHAIN = [
  ['event', 'What happened?', 'A real moment, briefly. No names needed.'],
  ['action', 'What did you say or do?', 'What you actually did, not what an ideal person would do.'],
  ['other', 'How might they describe it?', 'Their side, as best you can guess.'],
  ['after', 'What happened afterwards?', 'An apology, a boundary, silence, a second conversation…'],
  ['learn', 'What would you do differently now?', 'Or what you still find difficult.'],
];

export const CARDS = [
  // Niyyah
  { id: 'sakinah', light: 'niyyah', front: 'Sakinah', back: 'Tranquility. The settled calm the Qur’an links to marriage (30:21): a home where the heart can rest.' },
  { id: 'mawaddah', light: 'niyyah', front: 'Mawaddah', back: 'Affection that is shown, not only felt: warmth in words and in deeds.' },
  { id: 'rahmah', light: 'niyyah', front: 'Rahmah', back: 'Mercy. Gentleness with each other’s weakness, most of all when affection is tired.' },
  { id: 'niyyah', light: 'niyyah', front: 'Niyyah', back: 'Intention: the “why” behind an act. Worth checking before a decision as large as marriage.' },
  { id: 'freeyes', light: 'niyyah', front: 'A “free yes”', back: 'Agreement given without pressure, with honest information and room to ask questions. Both people give it.' },
  // Aaina
  { id: 'trigger', light: 'aaina', front: 'Trigger', back: 'A situation that reliably sets off a strong reaction in you. Knowing yours lets you warn the people close to you.' },
  { id: 'regulate', light: 'aaina', front: 'Self-regulation', back: 'Noticing a strong feeling and choosing your response, instead of the feeling choosing it for you.' },
  { id: 'feelvsjudge', light: 'aaina', front: 'Feeling or judgment?', back: '“I feel hurt” is a feeling. “I feel that you are selfish” is a judgment wearing a feeling’s clothes.' },
  { id: 'valuevspref', light: 'aaina', front: 'Value or preference?', back: 'A value is something you could not live against. A preference is something you would enjoy. Treating every preference as a value makes any search impossible.' },
  // Guftagu
  { id: 'active', light: 'guftagu', front: 'Active listening', back: 'Giving your full attention, then showing you understood before you respond.' },
  { id: 'reflectback', light: 'guftagu', front: 'Reflecting back', back: 'Saying what you heard in your own words: “So you felt left out when…”. It lets the other person correct you.' },
  { id: 'istatement', light: 'guftagu', front: 'I-statement', back: '“When X happened, I felt Y, and I need Z.” It describes your experience instead of attacking their character.' },
  { id: 'checkassume', light: 'guftagu', front: 'Checking an assumption', back: 'Asking “You seem quiet. Is everything alright?” rather than acting on what you think a look or a tone means.' },
  // Sulh
  { id: 'sulh', light: 'sulh', front: 'Sulh', back: 'Reconciliation. Speaking of spouses in difficulty, the Qur’an says settlement is better (4:128): repair is valued over winning.' },
  { id: 'fourhabits', light: 'sulh', front: 'Four corrosive habits', back: 'Criticism, contempt, defensiveness and stonewalling: patterns the researcher John Gottman links to relationships breaking down.' },
  { id: 'repair', light: 'sulh', front: 'Repair attempt', back: 'Any small move that stops a quarrel escalating: a pause, an apology, gentle humour, “can we start again?”' },
  { id: 'timeout', light: 'sulh', front: 'Time-out', back: 'A pause you announce and return from: “I need twenty minutes, then let’s continue.” Unlike stonewalling, it has a return time.' },
  { id: 'apology', light: 'sulh', front: 'A full apology', back: 'Name what you did, acknowledge its effect, take responsibility without “but”, make it right, and change.' },
  { id: 'boundary', light: 'sulh', front: 'Boundary', back: 'What you will do to stay well: “If shouting starts, I will step out and come back when we are calmer.”' },
  { id: 'ultimatum', light: 'sulh', front: 'Ultimatum', back: 'A threat meant to control the other person: “Do that again and we are finished.”' },
  // Ghar
  { id: 'mahr', light: 'ghar', front: 'Mahr', back: 'The gift a husband gives his wife at marriage. It belongs to her, not to her family.' },
  { id: 'nafaqah', light: 'ghar', front: 'Nafaqah', back: 'The husband’s duty to provide for the household. A wife’s own earnings and property remain hers.' },
  { id: 'shura', light: 'ghar', front: 'Shura', back: 'Mutual consultation: making the decisions that affect you both by talking them through together.' },
  { id: 'fairshare', light: 'ghar', front: 'Fair, not identical', back: 'A fair division of work is one both spouses consider just and can renegotiate. It need not be half and half.' },
  // Deen
  { id: 'maruf', light: 'deen', front: 'Ma‘ruf', back: 'Recognised goodness; kindness. The Qur’an’s standard for how a husband lives with his wife (4:19), and one scholars apply to both spouses.' },
  { id: 'libas', light: 'deen', front: 'Garments for each other', back: 'The Qur’an’s image for spouses (2:187): closeness, protection, and covering one another’s faults.' },
  { id: 'khuluq', light: 'deen', front: 'Good character', back: 'Faith made visible in how you treat people, beginning with those at home.' },
  // Ufuq
  { id: 'earlyhonesty', light: 'ufuq', front: 'Early honesty', back: 'Sharing hopes about children, money and where to live before engagement. Kinder than discovering the difference later.' },
  { id: 'digitalboundary', light: 'ufuq', front: 'Digital boundary', back: 'An agreement about phones, photos and privacy: what is shared, with whom, and what stays between you.' },
  { id: 'askfirst', light: 'ufuq', front: 'Ask first', back: 'The habit of checking before posting or sharing anything about your spouse or family.' },
  // Tajdeed (the married path, 0.14.0, D-104)
  { id: 'tajdeed', light: 'tajdeed', front: 'Tajdeed', back: 'Renewal. Making your good intention fresh again. In a marriage: choosing your spouse again, kindly, on an ordinary day.' },
  { id: 'shukr', light: 'tajdeed', front: 'Shukr', back: 'Thankfulness. In a home it means saying “thank you” out loud for small things, not only feeling it.' },
  { id: 'husnzann', light: 'tajdeed', front: 'Husn-e-zann', back: 'Thinking well of someone. When your spouse does something odd, you first look for a kind reason before a bad one.' },
  // Huqooq, Khandan, Qurbat, Tarbiyat (the married path, 0.14.1, D-108)
  { id: 'huqooq', light: 'huqooq', front: 'Huqooq', back: 'Rights. In a marriage, each right of one spouse is a duty of the other. Given with kindness, not used to win.' },
  { id: 'mahrdue', light: 'huqooq', front: 'Mahr still owed', back: 'A mahr promised for later stays owed until it is given. Time does not cancel it.' },
  { id: 'decidetogether', light: 'huqooq', front: 'Deciding together', back: 'Shura at home: each says what they want and why, each repeats what they heard, then you decide together.' },
  { id: 'silah', light: 'khandan', front: 'Silah-rahmi', back: 'Keeping family ties: staying kind and in touch with relatives, on both sides.' },
  { id: 'respectlimits', light: 'khandan', front: 'Respect and limits', back: 'You can honour your parents and still protect your marriage. A home needs both.' },
  { id: 'bridge', light: 'khandan', front: 'The bridge', back: 'In a joint family, one spouse is often the bridge between their family and their partner. A bridge listens to both sides.' },
  { id: 'sitr', light: 'qurbat', front: 'Sitr', back: 'Covering. Not sharing your spouse’s weaknesses or private matters with others.' },
  { id: 'lookgood', light: 'qurbat', front: 'Look for the good', back: 'If one habit of your spouse annoys you, remember a habit you love (Sahih Muslim 1469).' },
  { id: 'turntoward', light: 'qurbat', front: 'Turning toward', back: 'When your spouse reaches out, even with a small remark, turning to listen builds closeness.' },
  { id: 'raai', light: 'tarbiyat', front: 'Ra‘i', back: 'Shepherd. Each parent is responsible for the family, and will be asked about it.' },
  { id: 'oneanswer', light: 'tarbiyat', front: 'One answer', back: 'Parents may disagree in private, then give the child one answer together.' },
  { id: 'peaceseen', light: 'tarbiyat', front: 'Let them see the peace', back: 'If children saw a fight, let them also see the apology and the repair.' },
  { id: 'smallgood', light: 'tajdeed', front: 'Small and steady', back: 'A small good deed done often is worth more than a big one done once. This is true in worship, and in marriage.' },
];

export const LIGHTS = [
  // ───────────────────────── 1 ─────────────────────────
  {
    id: 'niyyah', name: 'Niyyah', ur: 'نیت', gloss: 'Intention', color: 'rose',
    line: 'Why you want to marry, and what you hope to build.',
    lessons: [
      { id: 'niyyah-1', title: 'What is marriage for?', mins: 4, steps: [
        breathe('One slow breath before we begin. This journey is yours. Nobody is grading it.'),
        read('Three words for a home', p(
          `The Qur’an describes what spouses are meant to find in each other: ${pk('sakinah')} (tranquility), with ${pk('mawaddah')} (affection) and ${pk('rahmah')} (mercy) placed between them.`)
          + passage(AYAH.rum21)
          + p('This verse says nothing about money, status or a grand wedding. It describes a home where two hearts find peace.'), 'lantern'),
        flip('sakinah', 'mawaddah', 'rahmah'),
        choice('Rahmah, mercy, matters most when…', [
          'everything between you is easy',
          'your spouse is at their weakest, or has let you down',
          'family or guests are watching',
        ], 1, 'Affection comes easily on good days. Mercy is what holds a home together on the days affection is tired.'),
        sort('A reason to marry, or a pressure to marry?', ['A reason', 'A pressure'], [
          ['I want companionship and a home of my own to build', 0],
          ['Everyone my age is already married', 1],
          ['My relatives ask about it at every gathering', 1],
          ['I want to grow in faith and character alongside someone', 0],
          ['I am tired of people feeling sorry for me at weddings', 1],
        ], 'Pressure is real, and it deserves kindness. But pressure tells you when others want you married. Only a reason tells you why YOU do.'),
        flip('niyyah'),
      ] },
      { id: 'niyyah-2', title: 'Your free yes', mins: 4, steps: [
        read('Two free answers', p(
          'A marriage begins with two people each saying yes. Prophetic teaching is explicit that a woman is not to be married without her permission, and the man’s acceptance is just as much part of the contract.',
          'Family guidance can be a real gift. The “yes” still has to be yours.',
          '<small>How a wali takes part differs between schools of law. For your own situation, ask a scholar you trust.</small>'), 'door'),
        choice('Your family has found a match they like. You feel unsure. What does a “free yes” need?', [
          'Agreeing quickly, so nobody is upset',
          'Time, honest information, and room to ask questions',
          'Refusing on principle, to prove independence',
        ], 1, '“I’m unsure” is not No, and not Yes, either. It is a request for more time and more information, and that is a reasonable thing to ask for.'),
        multi('Which of these would help you decide well? Choose all that fit.', [
          'Knowing what they expect daily life to look like',
          'Hearing how they handle disagreement',
          'What car their family has',
          'Being able to say what worries you',
          'Their wedding hall of choice',
        ], [0, 1, 3], 'Practical things matter, and so does attraction. Trouble starts when the easy-to-list things crowd out the things you will actually live with.'),
        flip('freeyes'),
        poll('How involved would you like your family to be in finding a match?', [
          ['lead', 'Leading the search, with my say at each step'],
          ['alongside', 'Alongside me, as advisers'],
          ['after', 'Once I have found someone I am serious about'],
          ['complicated', 'It is complicated for me'],
        ], 'Good marriages begin in every one of these ways. Knowing your own answer lets you say it early and plainly.', { save: 'family_role', src: 'Q45' }),
        read('Leaving well is also choosing well', p(
          'Sometimes the honest outcome of getting to know someone is a kind, early “this isn’t right for us”.',
          'That is not a failure. Learning it before hearts and families are deeply invested is exactly what careful preparation is for.'), 'scales'),
      ] },
      { id: 'niyyah-caste', title: 'Caste, and the best of you', mins: 7, steps: [
        read('Zaat and biradari', p(
          'In Pakistan, many families want a match from the same caste (zaat) or biradari.',
          'Scholars discuss family background as part of being a suitable match. But Islam teaches three clear things:')
          + list('Caste is not a measure of a person’s worth before Allah.',
            'Deen and character come first.',
            'Saying no to a good person <em>only</em> because of caste, or forcing a marriage <em>only</em> to keep it inside the caste, causes harm.'), 'arches'),
        verse('The best of you', AYAH.hujurat13,
          p('Tribes and families are there <strong>so we can know each other</strong>, not so one family can feel above another.')),
        verse('Four reasons people marry', AYAH.fourthings,
          p(`The Prophet ﷺ knew people look at family. He still said: <strong>put ${pk('deen')} first.</strong>`)),
        story('Fatimah bint Qays', [
          { art: 'speech', title: 'Two proposals', html: p(
            'Fatimah bint Qays (r.a) was from a respected Quraysh family.',
            'Two men proposed to her: Mu‘awiyah and Abu Jahm. She asked the Prophet ﷺ for advice.') },
          { art: 'door', title: 'An unexpected name', html: p(
            'He said: “Mu‘awiyah is poor. Abu Jahm is harsh with women. Marry <strong>Usamah ibn Zayd</strong>.”',
            'Usamah was the son of a freed slave. Some people of that time would have said his family was “lower”.',
            'At first, she did not like the idea.') },
          { art: 'sprout', title: 'So much good', html: p(
            'The Prophet ﷺ said again: “Marry Usamah.” She did.',
            'Later she said: <em>“Allah put so much good in it that other women envied me.”</em> (Sahih Muslim 1480)')
            + moral('The Prophet ﷺ looked at character, not family name. A good match can come from a family you did not expect.') },
        ], { kicker: 'A story from the seerah' }),
        verse('When a good person proposes', AYAH.proposes),
        choice('A kind, practising man proposes. His caste is different. What does the hadith ask the family to look at first?', [
          'His caste',
          'His deen and his character',
          'What people will say',
        ], 1, 'Deen and character first. A family may have other wishes too, but these two come before everything else.'),
        poll('How much does caste matter to your family when choosing a spouse?', [
          ['none', 'Not at all'], ['little', 'A little'], ['lot', 'A lot'], ['must', 'It must be the same caste'],
        ], 'Knowing this early helps you talk to your family before a proposal comes, not after.'),
        reflect('Outside the biradari', 'A kind, practising person from another caste proposes. Your family says no only because of the caste. What would you feel? What would you say to them, and how?'),
      ] },
      { id: 'niyyah-3', title: 'In your own words', mins: 5, kind: 'reflect', steps: [
        reflect('What marriage means to you', 'In your own words: what is marriage for? What do you hope to give, and what do you hope to receive?', { src: 'Q2' }),
        poll('Choose up to three qualities you most hope for in a spouse.', [
          ['kind', 'Kindness'], ['honest', 'Honesty'], ['faith', 'Shared commitment to faith'], ['humour', 'A sense of humour'],
          ['patient', 'Patience'], ['responsible', 'Responsibility'], ['open', 'Emotional openness'], ['curious', 'Curiosity'],
          ['ambitious', 'Ambition'], ['generous', 'Generosity'],
        ], 'A wish list is not a match. Its use is to remind you what to look for in how someone acts, not in what they say about themselves.', { save: 'qualities', many: 3, src: 'Q3' }),
        reflect('What you are still unsure about', 'Is there anything about marriage you feel uncertain or anxious about? Most people have something.', { src: 'Q2' }),
      ] },
    ],
  },
  // ───────────────────────── 2 ─────────────────────────
  {
    id: 'aaina', name: 'Aaina', ur: 'آئینہ', gloss: 'Seeing yourself', color: 'apricot',
    line: 'Your habits, your feelings, and what truly matters to you.',
    lessons: [
      { id: 'aaina-1', title: 'The mirror', mins: 4, steps: [
        read('You bring yourself with you', p(
          'Marriage does not replace who you are. It reveals it, daily, to one other person.',
          'So the most generous preparation is to know your own habits, especially the ones that appear when you are tired, stressed or hurt.'), 'mirror'),
        choice('After a hard day, Bilal speaks harshly to his sister, then feels bad. What is the most useful first step?', [
          'Decide that he is simply a bad-tempered person',
          'Notice what he was feeling just before he spoke harshly',
          'Wait for her to forget about it',
        ], 1, 'Naming the feeling underneath (tired, overwhelmed, unheard) is how a reaction slowly becomes a choice. It also gives him something true to say when he apologises.'),
        sort('Is it a feeling, or a judgment dressed as one?', ['A feeling', 'A judgment'], [
          ['I feel hurt', 0],
          ['I feel that you are selfish', 1],
          ['I feel anxious', 0],
          ['I feel like you never listen', 1],
          ['I feel overwhelmed', 0],
        ], 'A quick test: if you can swap “I feel” for “I think” and the sentence still works, it is a judgment.'),
        flip('feelvsjudge', 'trigger', 'regulate'),
        scale('When I am upset, I usually…', 'need quiet time first', 'want to talk right away',
          'Neither end is better. Two people at opposite ends simply need a plan, which makes this one of the most useful things to tell a future spouse.', { save: 'pace', src: 'Q39', say: [
            'I almost always need quiet time first', 'I mostly need quiet time first', 'I usually need quiet time first, but sometimes talk straight away',
            'It depends: sometimes quiet first, sometimes talking straight away',
            'I usually want to talk right away, but sometimes need quiet first', 'I mostly want to talk right away', 'I almost always want to talk right away'] }),
      ] },
      { id: 'aaina-2', title: 'What matters to you', mins: 4, steps: [
        read('Values and preferences', p(
          'A <em>value</em> is something you could not live against. A <em>preference</em> is something you would enjoy.',
          'Both are legitimate. But a search built on fifteen “non-negotiables” usually means the real two or three have not been found yet.'), 'scales'),
        flip('valuevspref'),
        poll('Which of these are true non-negotiables for you? Answer honestly. Fewer is usually wiser.', [
          ['faith', 'Shares my commitment to faith'], ['children', 'Agrees with me about having children'],
          ['city', 'Willing to live where I need to live'], ['worksupport', 'Supports my work or study'],
          ['family', 'Gets along with my family'], ['education', 'Similar level of education'], ['humour', 'Similar sense of humour'],
        ], 'These are yours to choose, and they say nothing about anyone’s worth. Two good people can simply want different lives.', { save: 'musts', many: 7, src: 'Q3' }),
        scale('A good weekend is…', 'quiet, at home', 'full of people and plans',
          'Differences here are rarely dealbreakers, but they shape a hundred ordinary Saturdays.', { save: 'social', src: 'Q7', scene: 'weekend', say: [
            'Almost always quiet, at home', 'Mostly quiet, at home', 'Usually quiet, with a plan now and then',
            'A balance: some quiet, some company',
            'Usually with people, with a quiet day in between', 'Mostly full of people and plans', 'Almost always full of people and plans'] }),
        poll('Which languages feel like home to you?', [
          ['Urdu', 'Urdu'], ['English', 'English'], ['Punjabi', 'Punjabi'], ['Pashto', 'Pashto'], ['Sindhi', 'Sindhi'],
          ['Saraiki', 'Saraiki'], ['Balochi', 'Balochi'], ['Other', 'Another language'],
        ], 'The language you argue, joke and express yourself in matters more than the one on your degree.', { save: 'languages', many: 8, src: 'Q48' }),
      ] },
      { id: 'aaina-3', title: 'A time you changed', mins: 12, kind: 'reflect', steps: [
        story('Advice from Umm Salamah', [
          { art: 'book', title: 'What this story is about', html: p(
            'This is a true story from the life of the Prophet ﷺ.',
            'The Prophet ﷺ had a very hard day. His companions were upset, and they did not do what he asked.',
            'Then his wife gave him advice. He listened to her, and the problem was solved.',
            'Read slowly. At the end, we will ask you one question.') },
          { art: 'key', title: 'Words to know', rows: [
            ['Umrah', 'A visit to the Kaaba in Makkah to worship Allah. It is like a small Hajj.'],
            ['Ahram', 'The simple white clothes worn for Umrah and Hajj.'],
            ['Quraysh', 'The tribe that ruled Makkah at that time. They were enemies of the Muslims.'],
            ['Agreement', 'Also called a treaty: a promise in writing between two sides.'],
            ['Sacrifice', 'Slaughtering an animal for Allah, as we do at Eid ul-Adha.'],
            ['Companions', 'The Sahabah: the people who lived with the Prophet ﷺ and followed him.'],
          ] },
          { art: 'moon', title: 'A dream, and a long journey', html: p(
            'It was 6 years after the Muslims moved to Madinah.',
            'The Prophet ﷺ saw a dream. In the dream, he and his companions entered the Masjid al-Haram in Makkah, safe, with their heads shaved. The dream of a prophet is true, so he understood it as a sign from Allah to go.',
            'The Prophet ﷺ prepared for the Umrah that year. About 1,400 companions went with him.',
            'They wore ahram. They brought animals to sacrifice. They did not come to fight. They only came to worship.',
            'They walked for many days towards Makkah. Everyone was happy. They had not seen the Kaaba for years.') },
          { art: 'tent', title: 'Stopped outside Makkah', html: p(
            `Near Makkah there is a place called ${pk('Hudaybiyyah')}.`,
            'There, the Quraysh stopped the Muslims. They said: “You will not enter Makkah.”',
            'The Muslims were very close to the Kaaba, but they could not go in.') },
          { art: 'speech', title: 'Talking, not fighting', html: p(
            'The Prophet ﷺ did not want a war. He wanted peace.',
            'So the two sides talked. The Quraysh sent a man named <strong>Suhayl</strong> to make an agreement.') },
          { art: 'scales', title: 'The rules of the agreement', html: p('The agreement had these rules:')
            + list('The Muslims must go back home this year, without Umrah.',
              'They can come next year for Umrah, for only 3 days.',
              'There will be no fighting for 10 years.',
              'If a person from Makkah runs away to the Muslims, the Muslims must send him back.',
              'If a Muslim runs away to Makkah, the Quraysh do not have to send him back.')
            + p('To the companions, these rules felt very unfair.') },
          { art: 'card', title: 'Even the words were changed', html: p(
            'Ali (r.a) was writing the agreement. He wrote: “Muhammad, the Messenger of Allah.”',
            'Suhayl said: “If we believed you were the Messenger of Allah, we would not be fighting you. Write only your name.”',
            'The Prophet ﷺ agreed. The words were changed.',
            'The companions felt hurt. Their Prophet’s title was removed from the paper.') },
          { art: 'wall', title: 'A man in chains', html: p(
            'Just then, a young Muslim named <strong>Abu Jandal</strong> came. His hands and feet were in chains. His own family in Makkah had locked him up because he became Muslim.',
            'He begged: “O Muslims, help me! Do not send me back!”',
            'He was Suhayl’s own son. Suhayl said: “The agreement says you must return him.”',
            'Abu Jandal was sent back. The companions cried.') },
          { art: 'crack', title: 'A heavy heart', html: p(
            'The companions were very sad and confused.',
            'Even Umar (r.a), a strong and brave man, came to the Prophet ﷺ and asked: “Are we not on the truth? Then why should we accept this?”',
            'The Prophet ﷺ said: “I am the Messenger of Allah. I will not disobey Him, and He will help me.”') },
          { art: 'door', title: 'Nobody moved', html: p(
            'After the agreement was settled, the Prophet ﷺ said to his companions: “Get up. Sacrifice your animals and shave your heads.” (This is how Umrah is finished when you cannot complete it.)',
            'Nobody got up.',
            'He said it again. Nobody got up.',
            'He said it a third time. Still, nobody got up. They were not being rude. They were in shock, and they still hoped something would change.') },
          { art: 'tent', title: 'He went to his wife', html: p(
            `The Prophet ﷺ went into his tent. His wife ${pk('Umm Salamah')} (r.a) was there.`,
            'He told her what happened: “The people did not do what I asked.”',
            'She listened. Then she gave him advice:'),
            verse: AYAH.ummsalamah },
          { art: 'lantern', title: 'Everyone followed', html: p(
            'Her meaning was simple: <em>they will not follow your words today, but they will follow what you do.</em>',
            'The Prophet ﷺ took her advice. He went out and said nothing. He sacrificed his animal. He called his barber, and his head was shaved.',
            'When the companions saw this, they all got up at once. They sacrificed their animals and shaved each other’s heads. They hurried so much that they nearly hurt each other.')
            + moral('One piece of advice from a wife solved the problem.') },
          { art: 'horizon', title: 'The bad day was a victory', html: p('On the way home, Allah sent down a surah:'),
            verse: AYAH.fath1 },
          { art: 'sprout', title: 'A loss that was a win', html: p(
            'The agreement that looked like a loss was really a win. There was peace for the next two years, and many people became Muslim during that time.',
            `Two years later, the Muslims entered Makkah peacefully, which we know as ${pk('Fatah-e-Makkah')}.`) },
          { art: 'mirror', title: 'What we learn', rows: [
            ['1. Listen to your spouse', 'The Prophet ﷺ was the best of all people. He still listened to his wife’s advice and followed it.'],
            ['2. Asking for help is not weakness', 'He went to her when things were hard. A husband or wife should be the first place to go for advice.'],
            ['3. Actions speak louder than words', 'When people are upset, showing them what to do can work better than telling them again.'],
          ] },
        ], { kicker: 'A story from the seerah', cta: 'One question' }),
        choice('The companions did not get up. What did the Prophet ﷺ do?', [
          'He got angry and shouted at them.',
          'He asked his wife for advice, and did what she said.',
          'He left the place and went home.',
        ], 1, 'Right. The best of people listened to his wife. Good advice can come from the person closest to you.'),
        reflect('Changing your mind', 'Write about a time you changed your mind, or changed how you act, because someone gave you advice or told you that you were wrong. What helped you listen? Is there a time you did not listen? Why not?', { src: 'Q27–28, Q31' }),
        poll('When you are tired or disappointed, what helps you recover? Choose all that fit.', [
          ['quiet', 'Staying quiet for a while'], ['calm', 'A calm place with no noise'],
          ['hobby', 'A hobby, like fixing something or watching a film'], ['sleep', 'Sleeping'],
          ['talk', 'Talking to someone I trust'], ['dhikr', 'Prayer or dhikr'],
          ['tea', 'Eating something, or a cup of tea'], ['walk', 'Going for a walk'],
        ], 'Knowing what refills you lets you ask for it, instead of hoping your spouse will guess.', { many: 8 }),
        reflect('On tired days', 'How do you handle your responsibilities when you are tired or disappointed? An ordinary example is fine.', { src: 'Q34' }),
        reflect('A tired evening', 'You have been at work or out in the field all day. You come home exhausted. The chores have piled up, and your mother (or your spouse) starts telling you everything that needs to be done. What would you say or do in the first five minutes? And what would you like to say or do?'),
      ] },
    ],
  },
  // ───────────────────────── 3 ─────────────────────────
  {
    id: 'guftagu', name: 'Guftagu', ur: 'گفتگو', gloss: 'Conversation', color: 'honey',
    line: 'Listening so people feel heard, and saying hard things kindly.',
    lessons: [
      { id: 'guftagu-1', title: 'Listening first', mins: 4, steps: [
        read('Most of us listen in order to reply', p(
          'Listening to <em>understand</em> is a different act. You give your attention, you check what you heard, and you find out what the person needs before offering anything.',
          'It is slower. It is also the thing people remember.'), 'chai'),
        order('Someone shares a problem with you. Put these in a helpful order.', [
          'Give them your full attention',
          'Say back what you heard, in your own words',
          'Ask what they need: advice, help, or just listening',
          'Offer your view, if they want it',
        ], 'Advice that arrives before understanding usually lands as “you were not really listening”.'),
        choice('A friend says: “I failed my exam and I can’t tell my parents.” Which reply listens best?', [
          '“You should have studied more.”',
          '“That sounds heavy. You’re worried about how they will react?”',
          '“At least it’s only one exam.”',
        ], 1, 'The second reply names the feeling and checks it. The first judges; the third dismisses. Neither of those invites the next sentence.'),
        read('Answer the feeling first', p('When someone shares a worry, the first job is not to fix it. It is to understand it.')
          + list(
            '<strong>Don’t</strong> mock it, even as a joke.',
            '<strong>Don’t</strong> rush to quick advice.',
            '<strong>Don’t</strong> brush it off (“It’s nothing, forget it”).',
            '<strong>Don’t</strong> jump straight to hopeful talk (“Allah will make it easy”). Hope matters, but it belongs at the end, once the person feels heard.',
            '<strong>Do</strong> ask what is bothering them, and listen without reacting.',
            '<strong>Do</strong> name the feeling you notice: “You sound worried.”')
          + moral('This is emotional intelligence: noticing feelings, in them and in you, before responding.'), 'speech'),
        flip('active', 'reflectback'),
        choice('Before offering solutions to someone in distress, it helps to find out…', [
          'who is at fault',
          'whether they want advice, practical help, or simply to be heard',
          'how quickly the problem can be fixed',
        ], 1, 'A solution is not always what is wanted. Asking “what would help right now?” is rarely the wrong move.'),
      ] },
      { id: 'guftagu-2', title: 'Saying hard things kindly', mins: 5, steps: [
        read('Describe, don’t accuse', p(
          'An <em>I-statement</em> describes your experience: “When the plan changed, I felt left out.”',
          'A <em>you-statement</em> puts the other person on trial: “You never think about me.” One starts a conversation. The other starts a defence.'), 'speech'),
        sort('Does this open a conversation, or start a fight?', ['Opens a conversation', 'Starts a fight'], [
          ['I felt left out when the plans changed without me.', 0],
          ['You never think about anyone but yourself.', 1],
          ['I’d like us to decide big purchases together.', 0],
          ['Why are you always like this?', 1],
          ['I get anxious when I don’t hear back. Could we agree on a quick message?', 0],
        ], '“Always” and “never” are the giveaway. They turn one event into a verdict on someone’s character.'),
        build('Complete a sentence that opens a conversation.',
          ['When the plan changed, ', null, ' left out. Next time, could we ', null, ' together?'],
          ['I felt', 'you made me', 'decide', 'you should'], ['I felt', 'decide'],
          '“I felt” owns the feeling. “Could we” invites, whereas “you should” instructs.'),
        flip('istatement'),
        choice('Your brother is quiet at dinner. You assume he is angry with you. What is the best next step?', [
          'Go quiet too, and wait',
          'Ask gently: “You seem quiet. Is everything alright?”',
          'Tell him to stop acting upset',
        ], 1, 'Faces and tones are easy to misread. Checking costs one sentence; acting on a wrong guess can cost an evening.'),
        flip('checkassume'),
        scale('In conversations that matter to me, I tend to…', 'listen more', 'speak more',
          'Worth knowing about yourself. A talker and a listener can fit well, as long as the listener is also asked.', { save: 'talk', src: 'Q23–25', say: [
            'I almost always listen more than I speak', 'I mostly listen', 'I usually listen more, and speak up now and then',
            'I listen and speak about equally',
            'I usually speak more, and listen now and then', 'I mostly speak', 'I almost always speak more than I listen'] }),
      ] },
      { id: 'guftagu-3', title: 'A misunderstanding', mins: 8, kind: 'reflect', steps: [
        story('The empty chair', [
          { art: 'chair', html: p(
            'On Hamza’s graduation day, his father’s chair stayed empty.',
            'Hamza decided his father did not care about his studies. For two years he spoke to him politely, and coldly.') },
          { art: 'lantern', html: p(
            'Then his mother told him what had happened. That week, his father had taken extra night shifts to pay the last of Hamza’s fees.',
            'He was too tired, and too proud, to explain.') },
          { art: 'speech', html: moral('One wrong guess cost them two years of closeness. One honest question could have saved it: “Abbu, why weren’t you there?”') },
          { art: 'phone', title: 'Small misunderstandings count too', html: p('Most are not dramatic. If nothing comes to mind, think of moments like these:')
            + list(
              'A message showed “seen” but got no reply, and you decided they were ignoring you.',
              'A joke at a family gathering was taken as a taunt.',
              'Someone’s tone on the phone sounded angry, but they were only tired.',
              'You did something to help, and it was taken as interference.',
              'Your chachi gave you advice in front of everyone. You took it as an insult, but she only meant to help.')
            + p('Pick one, from either side, and write about it.') },
        ], { kicker: 'A short story', cta: 'Now, your turn' }),
        reflect('A time someone was misunderstood', 'Think of a real time you misunderstood someone, or were misunderstood. Everyday examples are welcome.', { chain: CHAIN, src: 'Q20–21' }),
        poll('What do you most enjoy talking about?', [
          ['faith', 'Faith and meaning'], ['books', 'Books and ideas'], ['family', 'Family stories'], ['work', 'Work and ambitions'],
          ['news', 'Current affairs'], ['cricket', 'Cricket and sport'], ['food', 'Food and cooking'], ['travel', 'Travel'],
          ['poetry', 'Poetry and art'], ['tech', 'Science and technology'],
        ], 'Shared topics are a small thing that makes long evenings easy.', { save: 'topics', many: 10, src: 'Q26' }),
      ] },
    ],
  },
  // ───────────────────────── 4 ─────────────────────────
  {
    id: 'sulh', name: 'Sulh', ur: 'صلح', gloss: 'Repair', color: 'sage',
    line: 'Disagreeing without damage, and mending what breaks.',
    lessons: [
      { id: 'sulh-1', title: 'Conflict is not the enemy', mins: 5, steps: [
        read('Every close relationship has conflicts', p(
          'What predicts trouble is not whether two people disagree. It is <em>how</em>.',
          'The researcher John Gottman describes four habits that harm a relationship: <em>criticism</em> (attacking character), <em>contempt</em> (mockery, superiority), <em>defensiveness</em>, and <em>stonewalling</em> (shutting down).'), 'bridge'),
        story('Four harmful habits', [
          { art: 'arrow', title: '1. Criticism: attacking the person, not the problem', rows: [
            ['Sounds like', '“You are so careless.” “You always forget.”'],
            ['What it does to them', 'They feel judged as a person, so they defend themselves instead of fixing the problem.'],
            ['What it does to you', 'Your real need (help, attention) never gets met, so the frustration grows.'],
            ['Instead', 'Describe the event and ask for something: “The bill was late. Can we set a reminder?”'],
          ] },
          { art: 'crack', title: '2. Contempt: mocking, eye-rolling, acting superior', rows: [
            ['Sounds like', 'Sarcasm, name-calling, “What else can I expect from your family?”'],
            ['What it does to them', 'It tells them they are beneath you. Gottman found it is the strongest sign that a marriage will break down.'],
            ['What it does to you', `It hardens your heart and blocks mercy (${pk('rahmah')}).`],
            ['Instead', 'Remember what you value in them, and say it out loud often.'],
          ] },
          { art: 'shield', title: '3. Defensiveness: making excuses and blaming back', rows: [
            ['Sounds like', '“It’s not my fault.” “Well, you did worse.”'],
            ['What it does to them', 'They feel unheard, so they repeat the complaint louder.'],
            ['What it does to you', 'You never learn anything, and the same fight comes back.'],
            ['Instead', 'Accept even a small part: “You’re right, I should have called.”'],
          ] },
          { art: 'wall', title: '4. Stonewalling: shutting down and going silent', rows: [
            ['Looks like', 'No reply, looking at the phone, leaving the room without a word, days of silence.'],
            ['What it does to them', 'They feel abandoned and alone with the problem.'],
            ['What it does to you', 'The feeling inside keeps building, even though you look calm.'],
            ['Instead', 'Take a time-out you announce, with a time to come back: “I need twenty minutes, then let’s talk.”'],
          ] },
        ], { kicker: 'One page for each habit' }),
        read('When your spouse complains about you', p('When a complaint touches us, the instinct is to save our own skin. Try this instead:')
          + list(
            'Stay quiet and listen to the end.',
            'Ask questions to understand the complaint and the reason behind it.',
            'Take time to think before you answer.',
            'Remember: it is affecting them, even if you never meant it to.',
            'Take responsibility and acknowledge their concern.',
            'Change what you can, and welcome more feedback.')
          + moral('Resist the thought “I’m already trying so hard, I can’t do this anymore.” Feedback from a spouse is a sign they still care enough to tell you.'), 'shield'),
        sort('A healthy complaint, or corrosive criticism?', ['Complaint', 'Criticism'], [
          ['I was worried when you were late and didn’t call.', 0],
          ['You are so irresponsible.', 1],
          ['After the guests left, I did all the cleanup and the dishes alone, and I felt it was too much for me.', 0],
          ['You never help. You’re just lazy.', 1],
        ], 'A complaint is about one event and asks for something. Criticism is about who the person is, and leaves them nothing to do but defend.'),
        choice('“Stonewalling” means…', [
          'raising your voice',
          'shutting down and refusing to engage',
          'apologising too quickly',
        ], 1, 'It often comes from feeling flooded rather than from not caring. The fix is a pause that is announced and has a return time.'),
        flip('fourhabits', 'timeout', 'repair'),
        choice('Mid-argument, one person says: “I’m getting too heated. Can we take twenty minutes and come back?” This is…', [
          'avoiding the issue',
          'a repair attempt',
          'a sign of weakness',
        ], 1, 'It names what is happening and promises a return. Couples who make and accept moves like this argue just as often, and recover far better.'),
        flip('sulh'),
        verse('Peace is best', AYAH.nisa128, p('Here the Qur’an speaks of a husband and wife in difficulty. Making peace is valued above winning.')),
      ] },
      { id: 'sulh-2', title: 'A real apology', mins: 5, steps: [
        read('Sorry is a sentence. Apology is a process.', p(
          'A full apology names what you did, acknowledges how it landed, takes responsibility without the word “but”, offers to make it right, and then changes something.',
          'If you skip any of these steps, the other person will notice what is missing.'), 'mend'),
        order('Put the parts of a full apology in order.', [
          'Name what you did',
          'Acknowledge how it affected them',
          'Take responsibility, with no “but”',
          'Ask how to make it right',
          'Do it differently next time',
        ], 'The last step is the one that makes the first four believable.'),
        sort('A real apology, or a non-apology?', ['Real apology', 'Non-apology'], [
          ['I’m sorry I raised my voice. That wasn’t fair to you.', 0, `${ap('I’m sorry I raised my voice.')} ${ac('That wasn’t fair to you.')}`],
          ['I’m sorry you feel that way.', 1],
          ['I’m sorry, but you started it.', 1],
          ['I was wrong to share that without asking. I won’t do it again.', 0, `${ap('I was wrong to share that without asking.')} ${ac('I won’t do it again.')}`],
        ], '“Sorry you feel” apologises for their feelings, not your action. “Sorry, but” takes it back in the same breath.',
        { key: `${ap('Green')} is the apology itself. ${ac('Blue')} is taking responsibility and promising to act. A non-apology has neither.` }),
        flip('apology'),
        read('A boundary is not an ultimatum', p(
          'A <em>boundary</em> says what <em>I</em> will do to stay well: “If shouting starts, I will step out and come back when we are calmer.”',
          'An <em>ultimatum</em> tries to control <em>you</em>: “Shout again and we are finished.” The first protects the relationship. The second gambles with it.'), 'door'),
        choice('Which of these is a boundary?', [
          '“If you see your friends this weekend, don’t bother coming home.”',
          '“I’m not able to discuss this while being shouted at. I’ll come back in half an hour.”',
          '“You will apologise right now, or else.”',
        ], 1, 'It describes the speaker’s own action, it is calm, and it leaves the door open.'),
        flip('boundary', 'ultimatum'),
      ] },
      { id: 'sulh-3', title: 'A disagreement, honestly', mins: 9, kind: 'reflect', steps: [
        story('Two brothers disagree', [
          { art: 'mountain', html: p(
            'Musa (peace be upon him) went to meet his Lord on the mountain, and left his brother Harun with their people.',
            'When he came back, he found them worshipping a golden calf.') },
          { art: 'crack', html: p(
            'Musa was so angry that he took hold of his brother Harun by the beard and head.',
            'Harun did not shout back. He explained his side:') },
          { verse: AYAH.taha94 },
          { html: p('Once Musa heard the reason, his anger settled, and he prayed for both of them:'), verse: AYAH.araf151 },
          { art: 'mend', title: 'Three things to notice', html: list(
            'Strong feelings came first.',
            'One person calmly gave his side.',
            'The repair included both of them.') + p('Keep this in mind as you think of your own disagreement.') },
        ], { kicker: 'A story from the Qur’an', cta: 'Now, your turn' }),
        reflect('A real disagreement', 'Think of a real disagreement with a friend, sibling, parent, colleague or someone else you knew well. An everyday one is fine; it does not need to be dramatic.', { chain: CHAIN, share: 'conflict', src: 'Q19, Q23–24, Q29–31, Q39' }),
        poll('After a disagreement, what helps you most?', [
          ['alone', 'A little time alone, then talking'],
          ['now', 'Talking it through straight away'],
          ['gesture', 'A kind gesture first, words later'],
          ['write', 'Writing my thoughts down first'],
        ], 'This is the kind of thing a spouse can only know if you tell them.', { save: 'repair_style', src: 'Q39' }),
        reflect('When sorry is hard', 'What makes apologising difficult for you in real life?', { src: 'Q30' }),
      ] },
    ],
  },
  // ───────────────────────── 5 ─────────────────────────
  {
    id: 'ghar', name: 'Ghar', ur: 'گھر', gloss: 'Home', color: 'aqua',
    line: 'Roles, money, family and the shape of daily life.',
    lessons: [
      { id: 'ghar-1', title: 'Who does what', mins: 5, steps: [
        read('A home runs on a hundred small tasks', p(
          'Someone earns, someone cooks, someone remembers the electricity bill and the cousin’s wedding. Resentment grows where this was assumed instead of agreed.',
          'In Islamic law, providing for the household is the husband’s duty (<em>nafaqah</em>), and a wife’s earnings and property remain her own. How a couple actually arranges work, chores and care is theirs to settle together.'), 'house'),
        flip('nafaqah', 'shura', 'fairshare'),
        choice('Shura in a marriage means…', [
          'one person decides and the other is informed',
          'consulting each other on the decisions that affect you both',
          'asking relatives to decide for you',
        ], 1, 'The Qur’an speaks of parents deciding a matter “by mutual consent and consultation” (2:233). It is a habit, not a single meeting.'),
        // Note for review: 2:233 is about parents deciding when to stop breastfeeding. It is used as an example of consultation, not as a ruling about marriage.
        verse('Deciding together', AYAH.baqarah233, p(`Even a small family decision is made by ${pk('shura')}: both agree, after talking it through.`)),
        poll('How do you picture work and study after marriage, for both of you?', [
          ['both', 'Both of us pursuing work or study'],
          ['home', 'One of us mainly focused on home'],
          ['stages', 'Shifting with the stages of life'],
          ['open', 'Still working this out'],
        ], 'This is a conversation about two people’s plans, not one person’s sacrifice.', { save: 'work', src: 'Q6' }),
        poll('Housework and cooking should be…', [
          ['free', 'Shared by whoever is free'],
          ['roles', 'Divided into clear roles we agree on'],
          ['help', 'Eased with paid help where we can afford it'],
          ['open', 'Something I am open to discussing'],
        ], 'There is no universal right answer. There is only whether both of you would call the arrangement fair.', { save: 'chores', src: 'Q6' }),
      ] },
      { id: 'ghar-2', title: 'Money, calmly', mins: 5, steps: [
        read('Money quarrels are rarely about money', p(
          'They are about security, freedom and trust. One person saves because it feels like safety. The other spends because it feels like living.',
          'Before engagement is the right time to talk about income, debts, supporting parents, and who will manage what.'), 'coins'),
        multi('Which of these are fair to ask before engagement? Choose all that fit.', [
          'Do you have any debts or loans?',
          'Do you support your parents or siblings financially?',
          'What does financial security mean to you?',
          'What exactly is your father worth?',
        ], [0, 1, 2], 'The first three are about the life you would share. A family’s wealth tells you about neither character nor compatibility.'),
        choice('Mahr is…', [
          'a payment to the bride’s family',
          'a gift from the husband that belongs to the wife herself',
          'a payout with conditions on where to spend it',
        ], 1, 'It is hers to keep, spend or save as she wishes.'),
        flip('mahr'),
        poll('How would you like to handle money as a couple?', [
          ['shared', 'One shared pot for everything (both contribute, and spend from it)'],
          ['mixed', 'Shared essentials, some personal money each'],
          ['separate', 'Mostly separate, with agreed contributions'],
          ['open', 'Open: I would decide this together'],
        ], 'All of these work for couples who chose them together and say so out loud.', { save: 'money', src: 'Q6' }),
      ] },
      { id: 'ghar-jahez', title: 'Jahez: a gift, not a demand', mins: 7, steps: [
        read('Mahr and jahez are not the same', p(
          `${pk('Mahr')} is from Islam. The husband gives it to his wife. It is hers.`,
          '<strong>Jahez</strong> is a custom in many cultures, including ours. It began as presents from the bride’s family to their daughter, given out of love and by their own choice. Over time, it has become something that is demanded, and a status symbol: who gives what, and who gives more.'), 'coins'),
        read('What Islam says', p(
          'In Islam, jahez is <strong>not required</strong>, and it is <strong>not a condition of nikah</strong>. A family giving their daughter a thing or two out of love, as a parting gift, is fine. But making jahez a condition, giving a list of things that must come, or putting a heavy weight on the bride’s family, is unjust.',
          `The things on those lists are part of ${pk('nafaqah')}. In Islam, providing a home and what it needs is the <strong>husband’s duty</strong>, not the duty of the bride’s family.`,
          'In many homes, jahez has become a heavy weight. Fathers take loans. Daughters wait years to marry because the family cannot afford it. Some brides are taunted for years because of what they “did not bring”.'), 'scales'),
        story('Sana’s father', [
          { art: 'house', title: 'A good proposal', html: p(
            'Sana is 27. A good proposal has come.',
            'The boy is kind and prays. Everyone is happy.') },
          { art: 'chai', title: '“A car would be nice”', html: p(
            'Then the boy’s aunt says: “Of course, there will be a full room of furniture, and a car would be nice.”',
            'Nobody says no. Sana’s father smiles, but he does not sleep that night.') },
          { art: 'coins', title: 'Six years of a loan', html: p(
            'He takes a loan from his office. For six years, part of his salary goes to that loan.',
            'Sana’s younger sister’s wedding is delayed because there is no money left.') },
          { art: 'speech', title: 'One sentence', html: p(
            'Later, Sana learned that her husband never wanted the furniture. He felt too shy to speak against his aunt.',
            'One sentence from him could have saved her father six years of worry.')
            + moral('If you do not want jahez, say it clearly and early, before anything is agreed. Silence lets others decide for you.') },
        ], { kicker: 'An example' }),
        choice('The boy’s family says “a car would be nice”. The boy does not want it. What is best?', [
          'Stay quiet, so nobody is upset.',
          'Tell his own family clearly, early, and kindly: “We will not ask for anything.”',
          'Accept the car, and return it after the wedding.',
        ], 1, 'Speaking early, to his own family, stops the demand before it becomes a weight on the other family.'),
        reflect('If jahez comes up', 'If your family, or the other family, wants a big jahez, what would you say? Who would you say it to, and when?'),
      ] },
      { id: 'ghar-3', title: 'Living with family', mins: 8, steps: [
        read('Parents, in-laws and a new home', p(
          'Honouring parents and protecting a marriage are both duties. They collide mostly when nobody has discussed where the lines are.',
          'Joint home, own place nearby, or a different city: each has real gifts and real costs.'), 'arches'),
        poll('Where do you picture living after marriage?', [
          ['joint', 'With extended family, in a joint home'],
          ['near', 'In our own place, close to family'],
          ['own', 'In our own place, wherever life takes us'],
          ['open', 'Open: it depends on circumstances'],
        ], 'One of the most common sources of early conflict, and one of the easiest to raise before any attachment forms.', { save: 'living', src: 'Q8' }),
        poll('Would you move for a spouse’s work or study?', [
          ['within', 'Yes, within Pakistan'],
          ['abroad', 'Yes, even abroad'],
          ['stay', 'I would prefer to stay near my family'],
          ['depends', 'It depends'],
        ], 'Neither willingness nor reluctance is a virtue. It is just information your future spouse needs.', { save: 'relocate', src: 'Q5' }),
        poll('A parent expects you both for dinner every Friday. Your spouse would like some Fridays for just the two of you. What feels right?', [
          ['a', 'Family dinner comes first'],
          ['b', 'Alternate weeks'],
          ['c', 'Decide together, then explain it kindly to my parent'],
          ['d', 'I am not sure yet'],
        ], 'There is no universal answer here. There is a near-universal mistake: deciding alone.'),
        story('A home from the seerah', [
          { art: 'house', html: p('Aisha (r.a) was asked what the Prophet ﷺ did at home. She said:'), verse: AYAH.home },
          { art: 'lantern', html: moral('The best of people helped with the work of the house, and still kept worship at the centre of the day.') },
          { art: 'chai', title: 'An ordinary day can look like this', html: list(
              'Fajr together, then breakfast, and work or study',
              'Evening tea with the family',
              'A shared meal, and one task each around the house',
              'A few minutes alone to talk before sleep',
              'Fridays and weekends for parents and in-laws')
            + p('Yours may look completely different. Write the one you actually imagine.') },
        ], { kicker: 'A story from the seerah', cta: 'Now, your turn' }),
        reflect('The home you imagine', 'What kind of home and daily routine do you imagine after marriage? What do you expect each of you to carry? Is there anything you are still undecided about?', { src: 'Q5–9' }),
      ] },
    ],
  },
  // ───────────────────────── 6 ─────────────────────────
  {
    id: 'deen', name: 'Deen', ur: 'دین', gloss: 'Faith together', color: 'peri',
    line: 'How belief shapes ordinary days. Everything here is optional.',
    lessons: [
      { id: 'deen-1', title: 'Faith in daily life', mins: 4, steps: [
        read('Sincere people practise differently', p(
          'Two people can both love their faith and still pray, learn and express it in different ways. A marriage does not need identical practice. It needs honesty about expectations.',
          'Nothing in this light measures anyone’s faith, including yours. Skip anything you would rather keep private.'), 'moon'),
        choice('Two sincere people practise differently: one is an activist, and the other stays on the prayer mat most of the time. What is most useful for them to compare?', [
          'Which of them is more religious',
          'What each expects daily life at home to look like',
          'Which scholars each one follows',
        ], 1, 'Only God measures hearts. What two people can usefully compare is the home each of them is imagining.'),
        poll('How do you hope faith will shape daily life at home?', [
          ['woven', 'Woven into our daily routine together'],
          ['room', 'Important, with room for each other’s pace'],
          ['personal', 'Mostly personal, each in our own way'],
          ['inperson', 'I would rather discuss this in person'],
        ], 'This is your own description of a hope, not a rank. It stays private unless you choose to show it.', { save: 'practice', sensitive: true, src: 'Q15–17' }),
        verse('Character is the visible part', AYAH.family,
          p('Whatever else differs between two households, this is the test both can be held to.')),
        flip('khuluq'),
      ] },
      { id: 'deen-2', title: 'Kindness as a duty', mins: 7, steps: [
        verse('Garments for one another', AYAH.baqarah187,
          p('A garment is the closest thing to you. It covers what should stay private, protects you from heat and cold, and makes you look your best in front of others.',
            'The verse gives this role to both spouses, in the same words. Neither is only the one who is covered; each covers the other.')
          + moral('In practice: keep your spouse’s secrets, defend their honour in front of family, and stay close in hard seasons as well as easy ones.')),
        verse('Living in kindness', AYAH.nisa19,
          p(`The Qur’an sets ${pk('ma‘ruf')}, recognised goodness, as the standard for living together.`)),
        flip('libas', 'maruf'),
        choice('Being “a garment” for your spouse suggests…', [
          'hiding who you really are',
          'protecting their dignity and keeping their confidences',
          'agreeing about everything',
        ], 1, 'Among other things, it means a spouse’s private struggles are not material for family gossip.'),
        multi('Which of these are good questions to explore with a prospective spouse? Choose all that fit.', [
          'What does a good day of ibadah (worship) look like for you?',
          'How would you feel about living a life of Deen together, and what would it look like?',
          'What would you want our children to learn about faith?',
          'Which of us is the better Muslim?',
        ], [0, 1, 2], 'The first three describe a shared life. The fourth is a contest nobody is qualified to judge.'),
        read('For rulings, ask someone qualified', p(
          'This app teaches reflection and conversation. It does not issue rulings, and it cannot weigh your particular circumstances.',
          'When a question needs a ruling, take it to a scholar you trust.'), 'book'),
      ] },
      { id: 'deen-3', title: 'A principle you live by', mins: 7, kind: 'reflect', steps: [
        story('An example first', [
          { art: 'key', html: p(
            `Ayesha lives by one principle: ${pk('amanah')}, keeping a trust.`,
            'In an ordinary week it shows up in small ways. She returns what she borrows on time, keeps a friend’s secret, and does her work properly even when nobody is checking.') },
          { art: 'house', html: p('When she thinks about marriage, she imagines a home where promises are kept, money is handled honestly, and private things stay private.') },
          { art: 'book', html: p('What shaped her? A teacher at school who always kept his word, and a promise she broke as a teenager that hurt a friend more than she expected.')
            + moral('Your answers can be just as simple: one principle, one ordinary example, and one person or moment that shaped it.') },
        ], { kicker: 'Before you write', cta: 'Now, your turn' }),
        reflect('One principle', 'Choose one religious principle that shapes your everyday decisions. How does it show up in an ordinary week? How might it shape your marriage?', { src: 'Q12' }),
        reflect('What shaped you', 'Which teaching, book, teacher or experience has shaped how you practise, and what did it change for you?', { src: 'Q13–14' }),
      ] },
    ],
  },
  // ───────────────────────── 7 ─────────────────────────
  {
    id: 'ufuq', name: 'Ufuq', ur: 'افق', gloss: 'Horizon', color: 'lilac',
    line: 'Children, the years ahead, and the life you are walking toward.',
    lessons: [
      { id: 'ufuq-1', title: 'Children and the long view', mins: 4, steps: [
        read('Talk about your hopes early', p(
          'Not everyone wants children, can have them, or wants them soon. None of that is anyone else’s business, until two people are considering a life together.',
          'Then it is one of the kindest things to be honest about.'), 'sprout'),
        poll('How do you feel about having children?', [
          ['soon', 'I hope to, fairly soon after marriage'],
          ['later', 'I hope to, but not for a few years'],
          ['unsure', 'I am unsure'],
          ['no', 'I would prefer not to'],
        ], 'Whatever you chose, it is a hope, not a promise. Life decides some of this for all of us.', { save: 'children', src: 'Q9' }),
        choice('When is the best time to first discuss children with a prospective spouse?', [
          'After the wedding',
          'Early, before engagement',
          'When relatives start asking',
        ], 1, 'Before engagement, a difference is a discovery. Afterwards, it is a crisis.'),
        flip('earlyhonesty'),
        poll('If you became a parent, what would you most want to pass on? Choose up to three.', [
          ['faith', 'Faith'], ['kindness', 'Kindness'], ['learning', 'Love of learning'], ['confidence', 'Confidence'],
          ['respect', 'Respect for elders'], ['independence', 'Independence'], ['gratitude', 'Gratitude'],
        ], 'Parents who agree on what they are aiming for disagree far less about methods.', { save: 'parenting', many: 3, src: 'Q9' }),
      ] },
      { id: 'ufuq-2', title: 'Life online', mins: 4, steps: [
        read('Your phone is part of your home', p(
          'Couples differ on posting photos, sharing passwords, and how much of an evening belongs to a screen.',
          'None of these is a test of character. All of them are worth agreeing on.'), 'phone'),
        poll('Sharing family photos online: where do you stand?', [
          ['open', 'Happy to share openly'],
          ['close', 'With close friends and family only'],
          ['offline', 'I prefer to keep family life offline'],
          ['agree', 'It depends. I would agree it together'],
        ], 'A common early surprise. Easier to agree in advance than to argue about one particular photo.', { save: 'photos', src: 'Q10–11' }),
        choice('Your spouse posts a photo of you that you dislike. What is a good first move?', [
          'Post a bad photo of them in return',
          'Tell them calmly how you feel, and agree that from now on you will ask each other before posting any photo',
          'Say nothing, and stay annoyed',
        ], 1, 'One calm sentence now saves a pattern later.'),
        flip('digitalboundary', 'askfirst'),
      ] },
      { id: 'ufuq-3', title: 'Your horizon', mins: 10, kind: 'reflect', steps: [
        story('Two different maps', [
          { art: 'map', html: p(
            'Usman always planned to work in Dubai within two years of marriage. Hira always pictured staying in Karachi, close to her ageing parents.',
            'Both plans were reasonable. Neither of them said theirs out loud until six months after the nikah.') },
          { art: 'bridge', html: p(
            'The argument that followed was not really about Dubai or Karachi. It was about each of them feeling that the other had hidden something important.')
            + moral('Plans can change, and couples can find a middle path. But they can only do that if both plans are on the table early.') },
          { title: 'Ideas to help you write', html: list(
            'Work or study you hope to finish or start',
            'The city or country you see yourself in',
            'Family you will need to care for',
            'A home, savings, Hajj or another big goal',
            'What you would give up, and what you would not') },
        ], { kicker: 'A short story', cta: 'Now, your turn' }),
        reflect('The next few years', 'Where would you like your life to be in one to three years? And in the long run? How much change or relocation could you welcome?', { src: 'Q5' }),
        story('Zainab’s biodata', [
          { art: 'card', html: p('Zainab’s biodata says: 27, teacher, Multan, two brothers, likes reading.') },
          { art: 'lantern', html: p(
            'It does not say that every evening she sits with her father and checks his sugar.',
            'It does not say that when she is hurt she goes quiet for a day, and that this is not anger: she is finding her words.',
            'It does not say that a small “thank you” means more to her than any gift.')
            + moral('A husband who knows these things on day one starts years ahead.') },
          { title: 'Ideas to help you write', html: list(
            'How you show love, and how you like to receive it',
            'What you need when you are upset or tired',
            'A responsibility you carry, like a parent, a sibling or a debt',
            'Something that makes you feel respected, or disrespected',
            'A fear or a dream you rarely tell anyone') },
        ], { kicker: 'A short story', cta: 'Now, your turn' }),
        reflect('What a biodata cannot show', 'What would you like a future spouse to understand about you that a biodata could never show?', { share: 'self', src: 'Q8' }),
        read('Seven lights', p(
          'You have looked at your intention, your habits, how you speak and repair, the home you imagine, your faith and your horizon.',
          'None of it makes you “ready” in the way an exam does. It makes you someone who knows what to ask, what to say, and what you are bringing.',
          'Return to any light whenever you like. People change, and so will your answers.'), 'horizon'),
      ] },
    ],
  },
];

// Derived lookups
LIGHTS.forEach((light, i) => {
  light.n = i + 1;
  light.lessons.forEach((lesson) => {
    lesson.light = light;
    lesson.cards = lesson.steps.filter((s) => s.t === 'flip').flatMap((s) => s.ids);
    let r = 0;
    lesson.steps.forEach((s) => { if (s.t === 'reflect') s.key = `${lesson.id}:${r++}`; });
  });
});

// ───────────────────────── THE MARRIED PATH (0.14.0, D-104) ─────────────────────────
// For a person who is already married and is here only to learn. It skips the lessons about choosing a spouse
// and reuses the lights that fit any marriage: Guftagu and Sulh are the same objects as above, so progress in
// them counts on both paths. Lights 4 to 7 were written in 0.14.1 (D-108) from the outline the owner approved.
// A light may still be marked `soon` (named, with no lessons yet): the path shows it as "Coming soon".
const TAJDEED = {
  id: 'tajdeed', name: 'Tajdeed', ur: 'تجدید', gloss: 'Renewal', color: 'rose',
  line: 'Why you married, and how to choose your spouse again each day.',
  lessons: [
    { id: 'tajdeed-1', title: 'Why we stay', mins: 4, steps: [
      breathe('One slow breath before we begin. This is for you and your marriage. Nobody is grading it.'),
      read('Three words for a home', p(
        `The Qur’an tells us what spouses find in each other: ${pk('sakinah')} (calm), ${pk('mawaddah')} (love that is shown) and ${pk('rahmah')} (mercy).`)
        + passage(AYAH.rum21)
        + p('Before the nikah, these words are a hope. After the nikah, they are daily work. They grow from small things, done again and again.'), 'lantern'),
      choice('When does a marriage need rahmah (mercy) the most?', [
        'When everything is easy',
        'When your spouse is tired, ill, or has made a mistake',
        'When guests are watching',
      ], 1, 'Love comes easily on good days. Mercy is what holds a home together on hard days.'),
      sort('Does this build the home, or wear it down?', ['Builds it', 'Wears it down'], [
        ['Saying “thank you” for a cup of tea', 0],
        ['Checking their phone in secret', 1],
        ['Asking about their day, and really listening', 0],
        ['Bringing up an old mistake in every fight', 1],
        ['Making dua for them by name', 0],
        ['Making fun of them in front of family', 1],
      ], 'Small things decide the feeling of a home. Most of them take less than a minute.'),
      read('Make your niyyah again', p(
        `${pk('Niyyah')} means intention. You made an intention when you married. It is good to make it fresh again. This is ${pk('tajdeed')}: renewal.`,
        'You can say it simply: “I will be kind to my spouse for the sake of Allah.” Then even ordinary work at home becomes worship.')
        + passage(AYAH.home)
        + moral('The Prophet ﷺ helped at home with his own hands. Serving your family is not small work.'), 'sprout'),
      flip('tajdeed', 'smallgood'),
    ] },
    { id: 'tajdeed-2', title: 'Small things, every day', mins: 5, steps: [
      verse('The best of you', AYAH.family,
        p('The Prophet ﷺ did not say the best of you are the richest, or the most famous, or the best speakers.',
          'He said the best of you are the best <b>to their families</b>. Your home is the first place your character is tested.')),
      story('Tea at Asr', [
        { art: 'chai', html: p(
          'Hamid and Rabia have been married for six years. They have two children and very busy days.',
          'Every day at Asr, Rabia makes tea. Every day, Hamid drinks it while he looks at his phone.') },
        { art: 'lantern', html: p(
          'One day, Hamid puts the phone down. He says: “Thank you for the tea. You do this every day, and I never say it. How was your day?”',
          'Rabia’s eyes fill with tears. She is not sad. She feels <b>seen</b>.')
          + moral(`One sentence of ${pk('shukr')} (thankfulness) cost Hamid nothing. It meant a lot to Rabia.`) },
      ], { kicker: 'A short story' }),
      poll('How do you most like to be shown care?', [
        ['words', 'Kind words and “thank you”'],
        ['time', 'Time together, without phones'],
        ['help', 'Help with my work or chores'],
        ['gifts', 'A small gift or surprise'],
        ['close', 'Closeness: a hug, holding hands'],
      ], 'People feel loved in different ways. Tell your spouse which one is yours. Then ask which one is theirs.'),
      choice('Your spouse comes home tired and quiet. What is a kind first move?', [
        'Ask “What is wrong?” again and again until they answer',
        'Give them water or tea, and say: “Take your time. I am here.”',
        'Go quiet too, and wait for them to speak first',
      ], 1, 'A tired person needs rest before talk. Being near them, kindly, says “I am on your side”.'),
      read('Think well of them first', p(
        `${pk('Husn-e-zann')} means thinking well of someone.`,
        'Your spouse forgot to call. Maybe they do not care. Or maybe their phone died, or their boss kept them late. Look for the kind reason first, and then ask gently.'), 'mirror'),
      flip('shukr', 'husnzann'),
    ] },
    { id: 'tajdeed-3', title: 'Our story so far', mins: 8, kind: 'reflect', steps: [
      story('The first year', [
        { art: 'house', html: p(
          'Bilal and Maryam have been married for ten years. One evening, they look at old photos from their first year.',
          'They laugh at the small flat, the old car, and the day the gas cylinder ran out when guests came.') },
        { art: 'bridge', html: p(
          'Then they remember the hard month, when Bilal lost his job. They were scared, but they got through it <b>together</b>.')
          + moral('Remembering what you have already survived reminds you that you are a team.') },
        { title: 'Ideas to help you write', html: list(
          'What you hoped for on the day of your nikah',
          'A good thing that came true',
          'A hard time you got through together',
          'Something your spouse does that you are thankful for') },
      ], { kicker: 'A short story', cta: 'Now, your turn' }),
      reflect('Our story so far', 'Think back to the start of your marriage. What did you hope for? What good things have come true? What hard time did you get through together?'),
      reflect('One thing this week', 'Choose one small kind thing you will do for your spouse this week, for the sake of Allah. Write it down. Then do it.'),
      read('A light renewed', p(
        'A marriage is not made once. It is made again every day, in small ways.',
        'Come back to this light whenever you need to remember why you chose each other.'), 'lantern'),
    ] },
  ],
};
// ── 4 to 7 of the married path (0.14.1, D-108): written from the outline the owner approved on 21 Dec. ──
const HUQOOQ = {
  id: 'huqooq', name: 'Huqooq', ur: 'حقوق', gloss: 'Rights, both ways', color: 'apricot',
  line: 'What you owe each other, and how to give it with kindness.',
  lessons: [
    { id: 'huqooq-1', title: 'What you owe each other', mins: 5, steps: [
      breathe('One slow breath. Today is about giving, not about winning.'),
      read('Rights go both ways', p(
        `${pk('Huqooq')} means rights. In Islam, a husband has rights and a wife has rights.`,
        'Each right of one person is a duty of the other. Rights are not a weapon. They make sure nobody in the home is forgotten.'), 'scales'),
      verse('A gift that is hers', AYAH.nisa4,
        p(`${pk('Mahr')} is the gift a husband gives his wife at the nikah. It belongs to her. Not to her father, her brother or her husband.`,
          'If part of the mahr was promised for later and is still not given, it is still owed. Giving it is a way to honour her.')),
      verse('Spending on your family', AYAH.spend,
        p(`${pk('Nafaqah')} means providing for the home: food, clothes and a safe place to live. In Islam this is the husband’s duty.`,
          'When he does it for Allah, it is also charity. A wife’s own money and gifts stay her own.')),
      verse('Living in kindness', AYAH.nisa19,
        p(`${pk('Ma‘ruf')} means what good people know is right. It is the measure for every right in the home: not the least you can give, but what is kind.`)),
      sort('Whose duty is this?', ['Mostly the husband', 'Both of them'], [
        ['Giving the mahr', 0],
        ['Providing food and a home', 0],
        ['Speaking kindly', 1],
        ['Keeping each other’s secrets', 1],
        ['Being faithful', 1],
        ['Talking before big decisions', 1],
      ], 'A few duties belong mainly to one side. Most belong to both. For the details of your own situation, ask a scholar you trust.'),
      choice('The mahr was promised “for later”. Ten years have passed and it is still not given. What is true?', [
        'It no longer counts after so long',
        'It is still owed to the wife, and giving it honours her',
        'Her family can now take it for themselves',
      ], 1, 'A promised mahr stays owed until it is given. Time does not cancel it.'),
      flip('huqooq', 'mahrdue'),
    ] },
    { id: 'huqooq-2', title: 'Deciding together', mins: 5, steps: [
      verse('Decided by consultation', AYAH.shura,
        p(`${pk('Shura')} means deciding together by talking. The Qur’an praises believers who settle their affairs this way.`,
          'A home is the first place to practise it.')),
      story('The new motorbike', [
        { art: 'coins', html: p(
          'Kashif wants a new motorbike. The shop offers it in monthly payments. He could sign today.',
          'But Nadia has been worried about money since the baby came.') },
        { art: 'speech', html: p(
          'So Kashif waits. That evening he says: “I want the bike for work. What do you think?”',
          'Nadia says she is scared of debt. They talk. They decide to save for three months first, then buy it.')
          + moral('Asking did not make Kashif weak. It made the decision stronger, and Nadia felt she mattered.') },
      ], { kicker: 'A short story' }),
      order('Put the steps of a shura talk in order.', [
        'Each person says what they want, and why',
        'Each one repeats what they heard',
        'Look for a choice that meets both needs',
        'Decide, and agree when to check again',
      ], 'Listening before deciding is what makes it shura, not just a meeting.'),
      choice('Which of these needs shura the most?', [
        'What to cook tonight',
        'Moving to another city for work',
        'Which shirt to wear today',
      ], 1, 'Small things can be left to one person. Big changes to the home are decided together.'),
      flip('decidetogether'),
    ] },
    { id: 'huqooq-3', title: 'When rights become weapons', mins: 8, kind: 'reflect', steps: [
      story('Keeping score', [
        { art: 'scales', html: p(
          'Zubair and Sana argue often. Every argument turns into a list.',
          '“It is my right that you…” “And it is MY right that you…”') },
        { art: 'crack', html: p(
          'They both know a lot about rights. They win many arguments. But they feel further apart every month.') },
        { art: 'mend', html: p(
          'One day Sana says: “I am tired of winning.” Zubair is quiet. Then he says: “So am I.”',
          'They agree on a new rule: in a fight, nobody may say “my right”. They must say what they need instead.')
          + moral('A right is something you give with love, not something you throw at someone.') },
        { title: 'Ideas to help you write', html: list(
          'A right of your spouse you sometimes forget',
          'A right of yours that is often forgotten',
          'A fight where “my right” was used to win',
          'What you really needed in that fight') },
      ], { kicker: 'A short story', cta: 'Now, your turn' }),
      reflect('A right I can give', 'Think of one right your spouse has. How could you give it more fully, or more kindly, this month?'),
      reflect('A right I miss', 'Is one of your rights often forgotten? How could you ask for it calmly, without making it a fight?'),
      read('Rights, given kindly', p(
        'A home where both people give rights freely rarely needs to argue about them.',
        'Come back to this light when a fight starts to sound like a court case.'), 'scales'),
    ] },
  ],
};

const KHANDAN = {
  id: 'khandan', name: 'Khandan', ur: 'خاندان', gloss: 'Family', color: 'aqua',
  line: 'In-laws, a joint home and money, with fairness to everyone.',
  lessons: [
    { id: 'khandan-1', title: 'In-laws, with respect and limits', mins: 5, steps: [
      verse('Good to parents', AYAH.isra23,
        p('Being good to parents is one of the biggest duties in Islam, right after worshipping Allah.',
          'Marriage does not end this duty. A good spouse helps the other to honour their parents.')),
      verse('Want for them what you want for yours', AYAH.brother,
        p('Treat your spouse’s parents the way you hope your own parents will be treated.')),
      read('Respect and limits, together', p(
        'A husband can honour his mother and still protect his wife from unfair words.',
        'A wife can love her parents and still keep private things inside her home.',
        `Respect and limits are not enemies. A home needs both. Keeping family ties is called ${pk('silah-rahmi')}.`), 'door'),
      sort('A healthy limit, or disrespect?', ['A healthy limit', 'Disrespect'], [
        ['“Ammi, we will decide this between us, then tell you.”', 0],
        ['Ignoring a parent’s calls for a week', 1],
        ['Not telling our families about our fights', 0],
        ['Making fun of his family in front of the children', 1],
        ['Visiting both families fairly', 0],
      ], 'A limit protects the marriage and still honours the parents. Disrespect hurts both.'),
      choice('Your mother criticises your wife in front of guests. What is wise?', [
        'Agree with your mother, so the guests think well of her',
        'Gently change the subject now, and later speak to your mother alone, with respect',
        'Shout at your mother in front of everyone',
      ], 1, 'Protect your spouse’s dignity in public. Speak to your parent in private, with love.'),
      flip('silah', 'respectlimits'),
    ] },
    { id: 'khandan-2', title: 'Life in a joint family', mins: 5, steps: [
      story('One kitchen', [
        { art: 'house', html: p(
          'Ayesha lives with her husband’s family in Faisalabad. One kitchen, her mother-in-law and her sister-in-law.',
          'Small things build up: who cooks, who rests, who is thanked.') },
        { art: 'chai', html: p(
          'Her husband Imran sees that she has gone quiet. Instead of saying “It is nothing,” he asks: “What is hard for you here?”',
          'He listens. Then he speaks to his mother kindly, and they agree on a simple rota for the kitchen.') },
        { art: 'bridge', html: p('Imran also thanks his mother and his wife, both, out loud.')
          + moral('In a joint family, the husband is often the bridge. A bridge listens to both sides.') },
      ], { kicker: 'A short story' }),
      poll('In a joint family, what is hardest for you, or would be?', [
        ['privacy', 'Privacy'],
        ['work', 'Housework that is not shared fairly'],
        ['decide', 'Decisions made by others'],
        ['money', 'Money'],
        ['other', 'Something else'],
      ], 'There is no wrong answer. Naming it is the first step to talking about it.'),
      choice('Your spouse feels left out in your family home. What helps most?', [
        'Tell them they are too sensitive',
        'Listen, then ask: “What would help?” and make one small change',
        'Wait for the feeling to pass',
      ], 1, 'A feeling that is heard becomes smaller. A feeling that is brushed away grows.'),
      read('A little space', p(
        'Even in a full house, a couple needs some time alone: a walk, tea on the roof, ten minutes before sleep.',
        'This is not selfish. It keeps the marriage alive inside the family.'), 'house'),
      flip('bridge'),
    ] },
    { id: 'khandan-3', title: 'Money in a running home', mins: 8, kind: 'reflect', steps: [
      story('The monthly envelope', [
        { art: 'coins', html: p(
          'Every month, Hamza sends money to his parents. It is a good deed. But he never tells Rabia.') },
        { art: 'crack', html: p(
          'One day Rabia finds out. She is hurt. Not because of the money: because it was hidden.') },
        { art: 'book', html: p(
          'They sit down with a notebook. What comes in. What the home needs. What goes to parents. What they save. What they give as sadaqah.',
          'Now Rabia knows, and she even adds a little for her own mother.')
          + moral('Helping parents is good. Hiding it is what hurts.') },
        { title: 'Ideas to help you write', html: list(
          'Who manages the money now, and does it feel fair?',
          'Money for parents on both sides',
          'Saving, even a little',
          'A worry about money you have not said out loud') },
      ], { kicker: 'A short story', cta: 'A question first' }),
      multi('Which of these are good money habits for a couple? Choose all that fit.', [
        'Knowing roughly what comes in and what goes out',
        'Agreeing on a monthly amount for parents',
        'Taking a loan without telling your spouse',
        'Saving a little every month, even if small',
      ], [0, 1, 3], 'Secrets about money hurt trust more than the money itself.'),
      reflect('Money in our home', 'How is money handled in your home now? What is one thing you would like to talk about with your spouse, calmly?'),
      read('A fair home', p(
        'Fairness in a family does not mean everyone gets the same. It means nobody feels forgotten.',
        'Come back to this light when family or money starts to come between you.'), 'house'),
    ] },
  ],
};

const QURBAT = {
  id: 'qurbat', name: 'Qurbat', ur: 'قربت', gloss: 'Closeness', color: 'peri',
  line: 'Staying close as the years pass: time, care and privacy.',
  lessons: [
    { id: 'qurbat-1', title: 'Garments for each other', mins: 5, steps: [
      verse('Garments for one another', AYAH.baqarah187,
        p('A garment is the closest thing to you. It covers you, keeps you warm and makes you look good in front of others.',
          'The Qur’an gives this role to the husband and to the wife, in the same words.')),
      verse('Look for the good', AYAH.notfarak,
        p('If one habit of your spouse annoys you, look for their good habits too. There are always some.')),
      choice('Your spouse has a habit you dislike. What does this hadith teach?', [
        'Stop loving them',
        'Remember the good qualities they also have',
        'Tell your friends about the habit',
      ], 1, 'Nobody is perfect. Love grows when you notice the good more than the bad.'),
      read('Covering each other', p(
        `${pk('Sitr')} means covering. Do not share your spouse’s weaknesses with friends or family.`,
        'Do not complain about them in WhatsApp groups. Talk to them instead, or to someone wise who can help.'), 'shield'),
      flip('sitr', 'lookgood'),
    ] },
    { id: 'qurbat-2', title: 'Time without phones', mins: 5, steps: [
      story('The race', [
        { art: 'tent', html: p(
          'On a journey, the Prophet ﷺ asked the people to go ahead. Then he raced his wife Aisha. She was young and light, and she won.') },
        { art: 'mountain', html: p(
          'Years later, on another journey, they raced again. This time he won. He laughed and said:'),
          verse: AYAH.race },
        { art: 'lantern', html: moral('He led a whole community. He still made time to play with his wife.') },
      ], { kicker: 'From the seerah' }),
      poll('On a normal day, how much time do you two spend together without phones?', [
        ['few', 'Less than 10 minutes'],
        ['half', 'About half an hour'],
        ['hour', 'An hour or more'],
        ['depends', 'It depends on the day'],
      ], 'No judgement here. Just notice it.'),
      choice('Your spouse starts telling you about their day. You are on your phone. What is best?', [
        'Keep scrolling and say “hmm”',
        'Put the phone face down and look at them',
        'Tell them to wait until you finish',
      ], 1, 'When someone reaches out and you turn toward them, closeness grows. Small moments like this add up.'),
      read('A small daily habit', p(
        'Choose ten minutes a day with no phones: after Isha, over tea, or on a short walk.',
        'Ask one real question, like: “What was the best part of your day?”'), 'moon'),
      flip('turntoward'),
    ] },
    { id: 'qurbat-3', title: 'Closeness and privacy', mins: 8, kind: 'reflect', steps: [
      read('A private part of marriage', p(
        'Islam treats closeness between husband and wife as good, and even rewarded. It also treats it as private.',
        'This lesson does not go into details. For questions of fiqh, ask a scholar you trust. For questions of health, ask a doctor.'), 'lantern'),
      verse('Keep the secret', AYAH.secret,
        p('What happens between spouses stays between them. Telling friends breaks trust, and Allah dislikes it.')),
      verse('Even a bite of food', AYAH.morsel,
        p('Even a small kindness, like feeding your spouse a bite of food, is rewarded.',
          'Closeness is built from many small kind acts during the day.')),
      story('Like flatmates', [
        { art: 'house', html: p(
          'Saad and Hina have been married for eight years. Work, children, tiredness. They feel like flatmates.',
          'One night Hina says softly: “I miss you.”') },
        { art: 'sprout', html: p(
          'Saad does not make a big promise. He starts small: a message in the afternoon, tea together after the children sleep, a “thank you” for dinner.')
          + moral('Closeness rarely comes back in one big moment. It comes back in small ones.') },
        { title: 'Ideas to help you write', html: list(
          'A small thing that makes you feel close',
          'A small thing your spouse loves',
          'A time of day you could keep for each other',
          'Something you would like, said kindly') },
      ], { kicker: 'A short story', cta: 'Now, your turn' }),
      reflect('Closer this month', 'What is one small thing that makes you feel close to your spouse? What is one small thing you could do for them this month?'),
    ] },
  ],
};

const TARBIYAT = {
  id: 'tarbiyat', name: 'Tarbiyat', ur: 'تربیت', gloss: 'Raising a family', color: 'lilac',
  line: 'Parenting as a team, and the long road ahead.',
  lessons: [
    { id: 'tarbiyat-1', title: 'Parenting as a team', mins: 5, steps: [
      verse('Everyone is a shepherd', AYAH.shepherd,
        p('Both parents are responsible for the children. Neither can say: “That is only your job.”')),
      verse('Deciding together', AYAH.baqarah233,
        p('Even a decision about a baby is made by both parents, by talking. The Qur’an names this consultation directly.')),
      choice('Your child asks Ammi for sweets. She says no. The child goes to Abbu. What should Abbu do?', [
        'Say yes, to be the kind parent',
        'Ask: “What did Ammi say?” and support her answer',
        'Laugh and let the child decide',
      ], 1, 'Children quickly learn to play one parent against the other. One answer from both is safer for them.'),
      sort('Same team, or different teams?', ['Same team', 'Different teams'], [
        ['Agreeing on bedtime together', 0],
        ['Telling the child “Your mother is too strict”', 1],
        ['Talking about a disagreement later, alone', 0],
        ['Each parent making their own rules', 1],
      ], 'You can disagree as parents. Do it in private, then give the child one answer.'),
      flip('raai', 'oneanswer'),
    ] },
    { id: 'tarbiyat-2', title: 'Not in front of the children', mins: 5, steps: [
      verse('Mercy to the young', AYAH.mercyyoung,
        p('Children are not small adults. They need gentleness, patience and a calm home.')),
      story('Two quiet eyes', [
        { art: 'crack', html: p(
          'Bilal shouts at Ayesha in the kitchen. At the door stands their son Ali, seven years old. Nobody sees him.',
          'That night Ali cannot sleep.') },
        { art: 'mend', html: p(
          'The next morning, Bilal says to Ayesha, in front of Ali: “I was wrong to shout. I am sorry.”',
          'Ali watches. His shoulders relax.')
          + moral('Children learn repair by watching it. If they saw the fight, let them see the peace too.') },
      ], { kicker: 'A short story' }),
      choice('You and your spouse disagree strongly while the children are near. What is best?', [
        'Finish the argument now',
        'Say: “Let’s talk about this later,” and do it calmly when alone',
        'Ask the children who is right',
      ], 1, 'Children should never be judges or messengers between their parents.'),
      verse('Whoever shows no mercy', AYAH.merciful,
        p('The Prophet ﷺ kissed his grandson Hasan. A man said he had never kissed any of his ten children. The Prophet ﷺ answered with these words.')),
      flip('peaceseen'),
    ] },
    { id: 'tarbiyat-3', title: 'The long road', mins: 8, kind: 'reflect', steps: [
      verse('Protect your families', AYAH.tahrim6,
        p('A family is a long journey. Parents guide their children toward good. Husband and wife help each other stay on that road.')),
      story('Forty years', [
        { art: 'horizon', html: p(
          'Nana and Nani have been married for forty years. They have seen illness, a lost job, old parents to care for, and children leaving home.') },
        { art: 'chai', html: p(
          'Their granddaughter asks: “What is your secret?”',
          'Nani smiles. “We were not perfect. We just never stopped coming back to each other.”')
          + moral('A long marriage is not one without problems. It is one where both keep returning.') },
        { title: 'Ideas to help you write', html: list(
          'An illness, or getting older',
          'Caring for old parents',
          'Children growing up and leaving',
          'Money worries',
          'Growing in faith together') },
      ], { kicker: 'A short story', cta: 'Now, your turn' }),
      reflect('The years ahead', 'Think about the years ahead: children, old parents, health, money. What would you like your family to be like in twenty years? What can you start now?'),
      reflect('A dua for my family', 'Write a short dua for your spouse and your children, in your own words.'),
      read('Seven lights for a marriage', p(
        'You have renewed your intention, practised talking and repair, looked at rights, family, closeness and the road ahead.',
        'None of this is finished. A marriage is made again every day.',
        'Come back to any light whenever you need it.'), 'horizon'),
    ] },
  ],
};

const byId = (id) => LIGHTS.find((l) => l.id === id);
export const MARRIED_LIGHTS = [
  TAJDEED,
  byId('guftagu'),
  byId('sulh'),
  HUQOOQ, KHANDAN, QURBAT, TARBIYAT,
];
[TAJDEED, HUQOOQ, KHANDAN, QURBAT, TARBIYAT].forEach((light) => light.lessons.forEach((lesson) => {
  lesson.light = light;
  lesson.cards = lesson.steps.filter((s) => s.t === 'flip').flatMap((s) => s.ids);
  let r = 0;
  lesson.steps.forEach((s) => { if (s.t === 'reflect') s.key = `${lesson.id}:${r++}`; });
}));
// The two paths (D-104): 'single' is the path above, for everyone looking for a match or learning before marriage.
export const PATHS = { single: LIGHTS, married: MARRIED_LIGHTS };
export const pathLessons = (path) => (PATHS[path] || LIGHTS).flatMap((l) => l.lessons);
const ALL_LIGHTS = [...LIGHTS, ...MARRIED_LIGHTS.filter((l) => !LIGHTS.includes(l))];

export const LESSONS = LIGHTS.flatMap((l) => l.lessons);
// Lessons and lights of both paths can be opened by id (a married person's Tajdeed, a card from it in Review).
export const lessonById = (id) => ALL_LIGHTS.flatMap((l) => l.lessons).find((l) => l.id === id);
export const lightById = (id) => ALL_LIGHTS.find((l) => l.id === id);
export const cardById = (id) => CARDS.find((c) => c.id === id);
