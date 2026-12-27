// The path: seven lights, climbed from the bottom of the screen upward.
// Colour arrives in each stretch of sky as its lantern is lit.

import { h, icon, toast, sheet, go, ordinal } from '../dom.js';
import { S, lessonDone, lightLit, litCount, currentLesson, lessonUnlocked, myCards, myLights, lightNo, learner } from '../store.js';
import { PAL, lantern, starPath, starTile, rosette } from '../art.js';
import { TAARUF } from '../content/taaruf.js';
import { taarufCount } from './taaruf.js';
import { clouds } from '../guide.js';
import { skyOrb } from './sky.js';

const BASE = 176, GAP = 116, TOP = 214; // px: banner zone, distance between steps, lantern zone
const ARCH = 'M22 159Q1 159 1 138V90C1 58 52 54 98 38C126 28 139 17 145 3C151 17 164 28 192 38C238 54 289 58 289 90V138Q289 159 268 159Z';
const arch = `<svg viewBox="0 0 290 160" preserveAspectRatio="none" aria-hidden="true"><path d="${ARCH}"/><path d="${ARCH}"/></svg>`;
const doneStar = `<svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="${starPath(12, 12, 10, 7.300)}" fill="#fff"/></svg>`;

function lightSheet(light) {
  const pal = PAL[light.color];
  const lit = lightLit(light);
  const cards = myCards().filter((c) => c.light === light.id).length;
  const head = h('div', { class: 'ls-head' },
    h('span', { class: 'ls-lantern', html: lantern(light.color, lit) }),
    h('div', {},
      h('em', {}, `${ordinal[lightNo(light) - 1]} light`),
      h('h3', {}, light.name, ' ', h('span', { class: 'ur', lang: 'ur' }, light.ur)),
      h('p', { class: 'muted' }, light.line)));
  // a light of the married path that is named but not written yet (D-104)
  if (light.soon) return sheet(() => h('div', { class: 'sheet-body ls', style: { '--c': pal.c, '--soft': pal.soft, '--deep': pal.deep } },
    head, h('p', { class: 'muted' }, 'These lessons are being written, and will be checked by scholars before they arrive. They come in a later update, by themselves.')));
  sheet((close) => h('div', { class: 'sheet-body ls', style: { '--c': pal.c, '--soft': pal.soft, '--deep': pal.deep } },
    h('div', { class: 'ls-head' },
      h('span', { class: 'ls-lantern', html: lantern(light.color, lit) }),
      h('div', {},
        h('em', {}, `${ordinal[lightNo(light) - 1]} light`),
        h('h3', {}, light.name, ' ', h('span', { class: 'ur', lang: 'ur' }, light.ur)),
        h('p', { class: 'muted' }, light.line))),
    h('ul', { class: 'ls-list' }, light.lessons.map((lesson) => {
      const done = lessonDone(lesson.id), open = lessonUnlocked(lesson);
      return h('li', {},
        h('button', { class: 'row' + (open ? '' : ' is-off'), onclick: () => { if (!open) return toast('Finish the step before this one first'); close(); go('#lesson-' + lesson.id); } },
          h('span', { class: 'row-ic ' + (done ? 'on' : ''), html: icon(done ? 'check' : open ? 'next' : 'lock', 18) }),
          h('span', { class: 'row-main' }, h('b', {}, lesson.title), h('small', {}, `${lesson.mins} min${lesson.kind === 'reflect' ? ', private reflection' : ''}${done ? ', done' : ''}`))));
    })),
    h('p', { class: 'muted small' }, lit
      ? `${light.name} is lit. You can repeat any step; your answers can change as you do.`
      : `Finish all ${light.lessons.length} steps to light this lantern.`),
    cards > 0 && h('button', { class: 'btn btn-quiet', onclick: () => { close(); go('#review', true); } }, `Review ${cards} card${cards > 1 ? 's' : ''} from this light`),
  ));
}

export function Journey() {
  const LIGHTS = myLights(), total = LIGHTS.length;   // the married path or the first one (D-104)
  const cur = currentLesson();
  const lit = litCount();
  const started = Object.keys(S.lessons).length > 0;
  let target = null;

  const sections = LIGHTS.map((light, li) => {
    const pal = PAL[light.color];
    const next = PAL[(LIGHTS[li + 1] || light).color];
    const n = light.lessons.length;
    const isLit = lightLit(light);
    const hasCur = !!cur && cur.light === light;
    const doneCount = light.lessons.filter((l) => lessonDone(l.id)).length;
    const reached = isLit || hasCur || doneCount > 0;
    const H = BASE + n * GAP + TOP;
    const xs = light.lessons.map((_, k) => { const x = [30, 68, 34, 64][k % 4]; return li % 2 ? 100 - x : x; });
    const ys = light.lessons.map((_, k) => BASE + 34 + k * GAP);
    const lanternY = BASE + n * GAP + 62;

    // the thread: points are [x in %, y in px from the bottom of this light]
    const pts = [[50, 0], [50, 64], ...xs.map((x, k) => [x, ys[k]]), [50, lanternY], ...(li < total - 1 ? [[50, H]] : [])];   // the last thread ends at its lantern
    const toPath = (P) => P.map(([x, y], i) => {
      const Y = H - y;
      if (!i) return `M${x} ${Y}`;
      const PY = H - P[i - 1][1], mid = (PY + Y) / 2;
      return `C${P[i - 1][0]} ${mid} ${x} ${mid} ${x} ${Y}`;
    }).join('');
    const donePts = isLit ? pts : reached ? pts.slice(0, 2 + doneCount + (hasCur ? 1 : 0)) : [];

    const nodes = light.lessons.map((lesson, k) => {
      const done = lessonDone(lesson.id), isCur = cur === lesson, open = lessonUnlocked(lesson);
      const state = done ? 'done' : isCur ? 'cur' : open ? 'open' : 'locked';
      const btn = h('button', {
        class: `j-node ${state} side-${xs[k] < 50 ? 'r' : 'l'}`,
        style: { left: xs[k] + '%', bottom: ys[k] + 'px' },
        'aria-label': `${lesson.title}. ${done ? 'Completed.' : open ? `${lesson.mins} minutes.` : 'Locked.'}`,
        onclick: () => (open ? go('#lesson-' + lesson.id) : toast('Finish the step before this one first')),
      },
        h('span', { class: 'j-bead', html: done ? doneStar : icon(open ? (lesson.kind === 'reflect' ? 'pen' : 'next') : 'lock', open ? 24 : 19) }),
        h('span', { class: 'j-label' },
          h('b', {}, lesson.title),
          h('small', {}, done ? 'Done' : lesson.kind === 'reflect' ? `${lesson.mins} min, reflection` : `${lesson.mins} min`)),
        isCur && h('span', { class: 'j-cue' }, started ? 'Continue' : 'Start here'));
      if (isCur) target = btn;
      return btn;
    });

    const left = n - doneCount;
    const lan = h('button', {
      class: 'j-lantern' + (isLit ? ' lit' : ''), style: { bottom: lanternY + 'px' },
      'aria-label': `${light.name}, ${light.gloss}. ${light.soon ? 'Coming in a later update.' : isLit ? 'Lit.' : `${left} step${left > 1 ? 's' : ''} left to light it.`}`,
      onclick: () => lightSheet(light),
    }, h('span', { class: 'j-halo' }), h('span', { class: 'j-lan', html: lantern(light.color, isLit) }));

    return h('section', {
      class: 'j-light' + (isLit ? ' is-lit' : reached ? ' is-cur' : ' is-far') + (light.soon ? ' is-soon' : ''),
      style: { height: H + 'px', '--c': pal.c, '--soft': pal.soft, '--deep': pal.deep, '--next': next.soft },
    },
      h('div', { class: 'j-sky' }),
      h('div', { class: 'j-thread', html: `<svg viewBox="0 0 100 ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="t-all" d="${toPath(pts)}"/>${donePts.length > 1 ? `<path class="t-glow" d="${toPath(donePts)}"/><path class="t-done" d="${toPath(donePts)}"/>${hasCur ? `<path class="t-pulse" d="${toPath(donePts)}"/>` : ''}` : ''}</svg>` }),
      h('div', { class: 'j-banner' }, h('span', { class: 'j-arch', html: arch }),
        h('em', {}, `${ordinal[li]} light`),
        h('h2', {}, light.name, h('span', { class: 'ur', lang: 'ur' }, light.ur)),
        h('p', {}, light.gloss),
        light.soon && h('small', { class: 'j-soon' }, 'Coming soon')),
      nodes, lan);
  });

  const foot = h('div', { class: 'j-ground', html: `<svg viewBox="0 0 320 120" preserveAspectRatio="none" aria-hidden="true"><path d="M0 50Q80 10 160 44T320 30V120H0Z" fill="var(--ground-1)"/><path d="M0 82Q90 44 190 76T320 62V120H0Z" fill="var(--ground-2)"/></svg>` },
    h('span', { class: 'j-root', html: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${starPath(12, 12, 11, 8)}" fill="#fff"/><path d="${starPath(12, 12, 6, 4.3)}" fill="${PAL.rose.c}"/></svg>` }),
    h('p', {}, started ? 'Where you began' : 'Your path begins here'));
  const allLit = lit === total, written = LIGHTS.some((l) => l.soon);
  const summit = h('div', { class: 'j-summit' + (allLit ? ' is-lit' : '') },
    h('span', { html: `<svg viewBox="0 0 120 90" width="120" height="90" aria-hidden="true"><path d="M74 18A29 29 0 1 0 74 72A22 22 0 1 1 74 18Z" fill="currentColor"/><path d="${starPath(92, 30, 7, 5)}" fill="currentColor"/></svg>` }),
    h('p', {}, allLit ? `All ${total === 7 ? 'seven' : total} lights are lit. Return to any of them whenever you like.`
      : !cur && written ? 'You have finished every light written so far. The next ones come in a later update.'
        : `The horizon. ${total === 7 ? 'Seven' : total} lights from here.`));
  if (!cur) target = summit;

  const scroll = h('div', { class: 'j-scroll', style: { '--tile': starTile('#ffffff', 0.9) } },
    h('div', { class: 'j-path' }, foot, sections, summit));

  const el = h('section', { class: 'screen journey' },
    h('header', { class: 'j-head' },
      h('div', { class: 'j-who' }, skyOrb(),
        h('div', { class: 'j-hello' }, h('small', {}, 'Assalamu alaikum'), h('strong', {}, S.profile.handle || 'Traveller'))),
      h('div', { class: 'j-lits', role: 'img', 'aria-label': `${lit} of ${total} lights lit` },
        LIGHTS.map((l) => h('i', { class: lightLit(l) ? 'on' : '', style: { '--c': PAL[l.color].c } })),
        h('span', {}, `${lit} of ${total}`))),
    scroll,
    clouds('j-clouds'),
    h('div', { class: 'motes', 'aria-hidden': 'true' }, Array.from({ length: 9 }, (_, i) => h('i', { style: { '--i': i } }))),
    started && !S.taaruf.done && !learner() && h('button', { class: 'invite j-invite', onclick: () => go('#taaruf') },
      h('span', { class: 'invite-av', html: rosette(S.profile.handle) }),
      h('span', { class: 'invite-main' }, h('b', {}, taarufCount() ? 'Shall we finish your card?' : 'Tell me about you'), h('small', {}, taarufCount() ? `${taarufCount()} of ${TAARUF.length} answered` : 'A two-minute conversation that writes your card')),
      h('span', { class: 'row-go', html: icon('next', 18) })));

  el.onShown = () => { if (target) target.scrollIntoView({ block: 'center' }); };
  return el;
}
