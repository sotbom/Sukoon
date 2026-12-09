// First-run welcome: three quiet panels, then a pseudonym and one question.

import { h, icon, haptic, cornerBack } from '../dom.js';
import { S, save } from '../store.js';
import { BRAND } from '../content/brand.js';
import { randomHandle } from '../content/people.js';
import { chooseName } from '../components/name-picker.js';
import { sceneAscent, spot, rosette } from '../art.js';
import { clouds } from '../guide.js';
import { sfx } from '../sound.js';

export function Welcome(onDone, onBack) {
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
        h('p', { class: 'w-tag' }, BRAND.tagline),
        h('p', {}, 'A calm path through seven lights: who you are, how you speak and repair, and the home you hope to build.'))),
    h('div', { class: 'w-panel' },
      h('div', { class: 'art', html: spot('chai', 'honey') }),
      h('h2', {}, 'First, learn'),
      h('p', {}, 'Short steps you do, not lectures you sit through. Cards worth keeping. Reflections only you can read.'),
      h('p', { class: 'muted' }, 'Nothing is graded, and nothing is lost if you miss a day.')),
    h('div', { class: 'w-panel' },
      h('div', { class: 'art', html: spot('arches', 'aqua') }),
      h('h2', {}, 'Then, explore'),
      h('p', {}, 'Meet people through what they say matters to them. No photos at first, no scores, and only a few introductions a day.'),
      h('p', { class: 'muted' }, 'It opens once your first lantern is lit.')),
    h('div', { class: 'w-panel w-setup' },
      h('h2', {}, 'Before you begin'),
      h('div', { class: 'w-id' }, av,
        h('div', {}, h('small', {}, 'You will be known as'), name,
          h('button', { class: 'btn-link', onclick: () => chooseName(handle, value => { handle = value; name.textContent = handle; av.innerHTML = rosette(handle); haptic(); }) }, 'Choose another name'))),
      h('p', { class: 'w-q' }, 'I am'),
      h('div', { class: 'opts' }, gBtns),
      h('p', { class: 'hint', html: icon('lock', 14) + '<span>This prototype keeps everything on this device. The people you will meet in Explore are fictional samples.</span>' })),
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
