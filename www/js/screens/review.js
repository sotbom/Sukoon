// Review: the flashcards collected along the path, returning at widening intervals.
// Missing a day loses nothing; there is no streak to break.

import { h, icon, haptic, go } from '../dom.js';
import { S, myCards, dueCards, gradeCard } from '../store.js';
import { lightById } from '../content/journey.js';
import { sceneGate } from '../art.js';
import { flashcard } from './lesson.js';
import { sfx } from '../sound.js';

// `id`: only the cards of one light, asked for on the page of that light (D-123).
export function Review({ id } = {}) {
  const main = h('div', { class: 'scroll rv-main' });
  const sub = h('p', { class: 'top-sub' });
  const el = h('section', { class: 'screen review' },
    h('header', { class: 'top' }, h('h1', {}, 'Review'), sub), main);

  const all = myCards();
  if (!all.length) {
    sub.textContent = 'Cards you keep along the path gather here.';
    main.append(h('div', { class: 'empty' },
      h('div', { class: 'empty-art', html: sceneGate('honey', false) }),
      h('h2', {}, 'No cards yet'),
      h('p', {}, 'Most steps on the path give you a few cards to keep. They come back here from time to time, so that you do not forget them.'),
      h('button', { class: 'btn btn-primary', onclick: () => go('#journey', true) }, 'Go to the path')));
    return el;
  }

  let queue = [], i = 0;

  function start(cards) {
    queue = cards.slice().sort((a, b) => (S.cards[a.id].box - S.cards[b.id].box) || (S.cards[a.id].due - S.cards[b.id].due));
    i = 0;
    draw();
  }

  function draw() {
    if (i >= queue.length) return finish();
    const card = queue[i];
    const light = lightById(card.light);
    sub.textContent = `Card ${i + 1} of ${queue.length}`;
    const grade = h('div', { class: 'rv-grade', hidden: true },
      h('button', { class: 'btn btn-quiet', onclick: () => next(false) }, 'Still learning'),
      h('button', { class: 'btn btn-primary', onclick: () => next(true) }, 'I know this'));
    const hint = h('p', { class: 'hint' }, 'Say the meaning to yourself, then turn the card.');
    const fc = flashcard(card, light, () => { grade.hidden = false; hint.hidden = true; });
    const next = (known) => { haptic(known ? 'success' : 'light'); (known ? sfx.good : sfx.gentle)(); gradeCard(card.id, known); i++; draw(); };
    main.replaceChildren(h('div', { class: 'rv-card' }, h('div', { class: 'fl-stage' + (queue.length - i > 1 ? ' deck' : '') + (queue.length - i > 2 ? ' more' : '') }, fc), hint, grade));
  }

  function finish() {
    const soonest = Math.min(...myCards().map((c) => S.cards[c.id].due));
    const days = Math.max(0, Math.ceil((soonest - Date.now()) / 86400000));
    sub.textContent = 'Nothing waiting.';
    main.replaceChildren(h('div', { class: 'empty' },
      h('div', { class: 'empty-art', html: sceneGate('sage', false) }),
      h('h2', {}, queue.length ? 'That is all for today' : 'Nothing to revisit today'),
      h('p', {}, days > 0
        ? `Your next cards return ${days === 1 ? 'tomorrow' : `in ${days} days`}. You have nothing to do until then.`
        : 'You can practise the cards you are still learning again now.'),
      days === 0 && h('button', { class: 'btn btn-primary', onclick: () => start(dueCards()) }, 'Go again'),
      h('button', { class: 'btn btn-quiet', onclick: () => start(myCards()) }, `Go through all ${all.length} cards`)));
  }

  const ofLight = id ? all.filter((c) => c.light === id) : [];
  const due = ofLight.length ? ofLight : dueCards();
  due.length ? start(due) : finish();
  return el;
}
