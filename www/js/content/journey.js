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
// `src` records which questions of the founder's original form a step replaces.

const read = (title, body, art) => ({ t: 'read', title, body, art });
const breathe = (line) => ({ t: 'breathe', line });
const flip = (...ids) => ({ t: 'flip', ids });
const choice = (q, opts, a, why) => ({ t: 'choice', q, opts, a, why });
const multi = (q, opts, a, why) => ({ t: 'multi', q, opts, a, why });
const sort = (q, buckets, items, why) => ({ t: 'sort', q, buckets, items, why });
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
  { id: 'freeyes', light: 'niyyah', front: 'A free yes', back: 'Agreement given without pressure, with honest information and room to ask questions. Both people give it.' },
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
          'The Qur’an describes what spouses are meant to find in each other: <em>sakinah</em>, tranquility, with <em>mawaddah</em>, affection, and <em>rahmah</em>, mercy, placed between them (30:21).',
          'Notice what is missing from the list: status, rescue, a perfect wedding. The picture is of a place where two hearts can rest.'), 'lantern'),
        flip('sakinah', 'mawaddah', 'rahmah'),
        choice('Rahmah, mercy, matters most when…', [
          'everything between you is easy',
          'your spouse is at their weakest, or has let you down',
          'guests are watching',
        ], 1, 'Affection comes easily on good days. Mercy is what holds a home together on the days affection is tired.'),
        sort('A reason to marry, or a pressure to marry?', ['A reason', 'A pressure'], [
          ['I want companionship and a home of my own to build', 0],
          ['Everyone my age is already married', 1],
          ['My relatives ask about it at every gathering', 1],
          ['I want to grow in faith and character alongside someone', 0],
          ['I am tired of being pitied at weddings', 1],
        ], 'Pressure is real, and it deserves kindness. But pressure tells you when others want you married. Only a reason tells you why you do.'),
        flip('niyyah'),
      ] },
      { id: 'niyyah-2', title: 'Your free yes', mins: 4, steps: [
        read('Two free answers', p(
          'A marriage begins with two people each saying yes. Prophetic teaching is explicit that a woman is not to be married without her permission, and the man’s acceptance is just as much part of the contract.',
          'Family guidance can be a real gift. The yes still has to be yours.',
          '<small>How a wali takes part differs between schools of law. For your own situation, ask a scholar you trust.</small>'), 'door'),
        choice('Your family has found a match they love. You feel unsure. What does a free yes need?', [
          'Agreeing quickly, so nobody is upset',
          'Time, honest information, and room to ask questions',
          'Refusing on principle, to prove independence',
        ], 1, 'Unsure is not no, and it is not yes. It is a request for more time and more information, and that is a reasonable thing to ask for.'),
        multi('Which of these would help you decide well? Choose all that fit.', [
          'Knowing what they expect daily life to look like',
          'Hearing how they handle disagreement',
          'The model of their family’s car',
          'Being able to say what worries you',
          'How impressive the wedding hall will be',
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
        choice('After a hard day, Bilal snaps at his sister, then feels bad. What is the most useful first step?', [
          'Decide that he is simply a bad-tempered person',
          'Notice what he was feeling just before he snapped',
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
        ], 'The language you argue, joke and pray in matters more than the one on your degree.', { save: 'languages', many: 8, src: 'Q48' }),
      ] },
      { id: 'aaina-3', title: 'A time you changed', mins: 5, kind: 'reflect', steps: [
        reflect('Changing your mind', 'Describe a time you changed your mind or your behaviour after someone’s advice or criticism. What made that possible? And if you can, a time you did not change. Why not?', { src: 'Q27–28, Q31' }),
        reflect('On tired days', 'How do you handle your responsibilities when you are tired or disappointed? An ordinary example is fine.', { src: 'Q34' }),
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
          '“I felt” owns the feeling. “Could we” invites, where “you should” instructs.'),
        flip('istatement'),
        choice('Your brother is quiet at dinner. You assume he is angry with you. What is the best next step?', [
          'Go quiet too, and wait',
          'Ask gently: “You seem quiet. Is everything alright?”',
          'Tell him to stop sulking',
        ], 1, 'Faces and tones are easy to misread. Checking costs one sentence; acting on a wrong guess can cost an evening.'),
        flip('checkassume'),
        scale('In conversations that matter to me, I tend to…', 'listen more', 'speak more',
          'Worth knowing about yourself. A talker and a listener can fit well, as long as the listener is also asked.', { save: 'talk', src: 'Q23–25', say: [
            'I almost always listen more than I speak', 'I mostly listen', 'I usually listen more, and speak up now and then',
            'I listen and speak about equally',
            'I usually speak more, and listen now and then', 'I mostly speak', 'I almost always speak more than I listen'] }),
      ] },
      { id: 'guftagu-3', title: 'A misunderstanding', mins: 6, kind: 'reflect', steps: [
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
        read('Every close relationship has conflict', p(
          'What predicts trouble is not whether two people disagree. It is <em>how</em>.',
          'The researcher John Gottman describes four habits that corrode a relationship: <em>criticism</em> (attacking character), <em>contempt</em> (mockery, superiority), <em>defensiveness</em>, and <em>stonewalling</em> (shutting down).'), 'bridge'),
        sort('A healthy complaint, or corrosive criticism?', ['Complaint', 'Criticism'], [
          ['I was worried when you were late and didn’t call.', 0],
          ['You are so irresponsible.', 1],
          ['I’d like help with the dishes tonight.', 0],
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
      ] },
      { id: 'sulh-2', title: 'A real apology', mins: 5, steps: [
        read('Sorry is a sentence. Apology is a process.', p(
          'A full apology names what you did, acknowledges how it landed, takes responsibility without the word “but”, offers to make it right, and then changes something.',
          'Leave any part out and the other person can usually feel exactly which.'), 'mend'),
        order('Put the parts of a full apology in order.', [
          'Name what you did',
          'Acknowledge how it affected them',
          'Take responsibility, with no “but”',
          'Ask how to make it right',
          'Do it differently next time',
        ], 'The last step is the one that makes the first four believable.'),
        sort('A real apology, or a non-apology?', ['Real apology', 'Non-apology'], [
          ['I’m sorry I raised my voice. That wasn’t fair to you.', 0],
          ['I’m sorry you feel that way.', 1],
          ['I’m sorry, but you started it.', 1],
          ['I was wrong to share that without asking. I won’t do it again.', 0],
        ], '“Sorry you feel” apologises for their feelings, not your action. “Sorry, but” takes it back in the same breath.'),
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
      { id: 'sulh-3', title: 'A disagreement, honestly', mins: 7, kind: 'reflect', steps: [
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
        poll('How do you picture work and study after marriage, for both of you?', [
          ['both', 'Both of us pursuing work or study'],
          ['home', 'One of us mainly focused on home, by their own choice'],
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
          'the cost of the wedding',
        ], 1, 'It is hers to keep, spend or save as she wishes.'),
        flip('mahr'),
        poll('How would you like to handle money as a couple?', [
          ['shared', 'One shared pot for everything'],
          ['mixed', 'Shared essentials, some personal money each'],
          ['separate', 'Mostly separate, with agreed contributions'],
          ['open', 'Open: I would decide this together'],
        ], 'All of these work for couples who chose them together and say so out loud.', { save: 'money', src: 'Q6' }),
      ] },
      { id: 'ghar-3', title: 'Living with family', mins: 6, steps: [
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
        choice('Two sincere people practise differently. What is most useful for them to compare?', [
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
        read('Character is the visible part', p(
          'A well-known hadith teaches that the best of people are those who are best to their families.',
          'Whatever else differs between two households, this is the test both can be held to.'), 'book'),
        flip('khuluq'),
      ] },
      { id: 'deen-2', title: 'Kindness as a duty', mins: 5, steps: [
        read('Garments for one another', p(
          'The Qur’an describes spouses as garments for each other (2:187): close, protective, covering one another’s faults.',
          'It also sets <em>ma‘ruf</em>, recognised goodness, as the standard for living together (4:19).'), 'arches'),
        flip('libas', 'maruf'),
        choice('Being “a garment” for your spouse suggests…', [
          'hiding who you really are',
          'protecting their dignity and keeping their confidences',
          'agreeing about everything',
        ], 1, 'Among other things, it means a spouse’s private struggles are not material for family gossip.'),
        multi('Which of these are good questions to explore with a prospective spouse? Choose all that fit.', [
          'What does a good day of worship look like for you?',
          'How would you feel about praying together?',
          'What would you want our children to learn about faith?',
          'Which of us is the better Muslim?',
        ], [0, 1, 2], 'The first three describe a shared life. The fourth is a contest nobody is qualified to judge.'),
        read('For rulings, ask someone qualified', p(
          'This app teaches reflection and conversation. It does not issue rulings, and it cannot weigh your particular circumstances.',
          'When a question needs a ruling, take it to a scholar you trust.'), 'book'),
      ] },
      { id: 'deen-3', title: 'A principle you live by', mins: 5, kind: 'reflect', steps: [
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
        read('Hopes are kinder shared early', p(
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
          'Post an unflattering one of them',
          'Say how you feel, and agree a “check first” habit',
          'Say nothing, and stay annoyed',
        ], 1, 'One calm sentence now saves a pattern later.'),
        flip('digitalboundary', 'askfirst'),
      ] },
      { id: 'ufuq-3', title: 'Your horizon', mins: 6, kind: 'reflect', steps: [
        reflect('The next few years', 'Where would you like your life to be in one to three years? And in the long run? How much change or relocation could you welcome?', { src: 'Q5' }),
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
export const LESSONS = LIGHTS.flatMap((l) => l.lessons);
export const lessonById = (id) => LESSONS.find((l) => l.id === id);
export const lightById = (id) => LIGHTS.find((l) => l.id === id);
export const cardById = (id) => CARDS.find((c) => c.id === id);
