// First-run welcome: three quiet panels, then a pseudonym and one question.

import { h, icon, haptic, cornerBack } from '../dom.js';
import { S, save } from '../store.js';
import { BRAND } from '../content/brand.js';
import { randomHandle } from '../content/people.js';
import { chooseName } from '../components/name-picker.js';
import { sceneAscent, spot, rosette } from '../art.js';
import { clouds } from '../guide.js';
import { sfx } from '../sound.js';

// A learner (D-104) sees a different third panel. From 0.14.1 a learner is asked woman or man too (D-108: the owner's
// totals of wives, husbands and unmarried learners), so joining the matrimonial service later asks nothing again.
export function Welcome(onDone, onBack) {
  const learning = S.role === 'learner', married = learning && S.track === 'married';
  let handle = randomHandle(), gender = null, page = 0;

  const av = h('span', { class: 'p-arch', html: rosette(handle) });
  const name = h('b', { class: 'w-handle' }, handle);
  const pickG = (g) => { gender = g; gBtns.forEach((b) => b.classList.toggle('picked', b.dataset.g === g)); haptic(); paint(); };
  const gBtns = [['woman', 'A woman'], ['man', 'A man']].map(([g, label]) =>
    h('button', { class: 'opt', data: { g }, onclick: () => pickG(g) }, h('span', { class: 'opt-dot' }), h('span', {}, label)));

  const panels = [
    h('div', { class: 'w-panel w-hero' },
      h('div', { class: 'w-scene', html: sceneAscent() }, clouds('w-clouds')),
      h('div', { class: 'w-copy' },
        h('h1', {}, BRAND.name, h('span', { class: 'ur', lang: 'ur' }, BRAND.ur)),
        h('p', { class: 'w-tag' }, married ? 'Care for the marriage you have.' : learning ? 'Prepare your heart for a good marriage.' : BRAND.tagline),
        h('p', {}, married ? 'A calm path through seven lights to help your marriage grow: talking, making peace, rights, family, closeness and raising children.'
          : 'A calm path through seven lights: who you are, how you talk and make peace, and the home you hope to build.'))),
    h('div', { class: 'w-panel' },
      h('div', { class: 'art', html: spot('chai', 'honey') }),
      h('h2', {}, 'First, learn'),
      h('p', {}, 'Short lessons with stories and questions, not long lectures. Cards to help you remember. A journal only you can read.'),
      h('p', { class: 'muted' }, 'Nothing is graded, and nothing is lost if you miss a day.')),
    learning ? h('div', { class: 'w-panel' },
      h('div', { class: 'art', html: spot('arches', 'aqua') }),
      h('h2', {}, 'Only for you'),
      h('p', {}, married ? 'Learn at your own pace, alone or beside your spouse. Try one idea at home each week.'
        : 'Nobody sees you here, and nobody is shown to you. There is no matchmaking on your path.'),
      h('p', { class: 'muted' }, married ? 'Nobody sees you here, and nobody is shown to you.'
        : 'If one day you want to look for a match, you can start from Me. Your lessons stay with you.'))
      : h('div', { class: 'w-panel' },
        h('div', { class: 'art', html: spot('arches', 'aqua') }),
        h('h2', {}, 'Then, explore'),
        h('p', {}, 'Get to know people by what matters to them. No photos at first, no scores, and only a few introductions a day.'),
        h('p', { class: 'muted' }, 'It opens step by step: look around after your first light, appear after the third, and send interest after all seven.')),
    h('div', { class: 'w-panel w-setup' },
      h('h2', {}, 'Before you begin'),
      h('div', { class: 'w-id' }, av,
        h('div', {}, h('small', {}, 'You will be known as'), name,
          h('button', { class: 'btn-link', onclick: () => chooseName(handle, value => { handle = value; name.textContent = handle; av.innerHTML = rosette(handle); haptic(); }) }, 'Choose another name'))),
      h('p', { class: 'w-q' }, 'I am'),
      h('div', { class: 'opts' }, gBtns),
      h('p', { class: 'hint', html: icon('lock', 14) + (learning ? '<span>Your answers and journal are private. Make a password next, and nobody else can open them.</span>'
        : '<span>Your answers and journal are private. In Explore, people see only what you choose to show them.</span>') })),
  ];

  const track = h('div', { class: 'w-track' }, panels);
  const dots = h('div', { class: 'dots' }, panels.map(() => h('i')));
  const cta = h('button', { class: 'btn btn-primary' }, 'Next');
  const skip = h('button', { class: 'btn-link' }, 'Skip');

  function paint() {
    [...dots.children].forEach((d, i) => { d.className = i === page ? 'now' : i < page ? 'done' : ''; });
    const last = page === panels.length - 1;
    cta.textContent = last ? 'Begin the path' : page === 0 ? 'Begin' : 'Next';
    cta.disabled = last && !gender;
    skip.hidden = last;
  }
  const goTo = (i) => { page = Math.max(0, Math.min(panels.length - 1, i)); panels[page].scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); paint(); };

  let t;
  track.addEventListener('scroll', () => {
    clearTimeout(t);
    t = setTimeout(() => { const i = Math.round(track.scrollLeft / track.clientWidth); if (i !== page) { page = i; paint(); } }, 80);
  });
  cta.onclick = () => {
    haptic();
    if (page < panels.length - 1) return goTo(page + 1);
    S.profile.handle = handle; S.profile.gender = gender; S.onboarded = true; save();
    sfx.bowl();
    onDone();
  };
  skip.onclick = () => goTo(panels.length - 1);

  paint();
  const goBack = () => { haptic(); if (page > 0) goTo(page - 1); else onBack?.(); };
  const el = h('section', { class: 'screen welcome' }, onBack && cornerBack(goBack), track, h('footer', { class: 'w-foot' }, dots, cta, skip));
  el.goBack = goBack;
  return el;
}
