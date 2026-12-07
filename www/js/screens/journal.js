// Journal: private reflections. Nothing here is matched on, scored or shared (blueprint 6.5).

import { h, icon, go, back, fmtDate, confirmSheet, toast } from '../dom.js';
import { S, save, entryText } from '../store.js';
import { lightById } from '../content/journey.js';
import { PAL, scenePage } from '../art.js';
import { privateBadge } from './lesson.js';

const grow = (ta) => { ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 2 + 'px'; };

export function Journal() {
  const list = S.journal;
  return h('section', { class: 'screen journal' },
    h('header', { class: 'top' },
      h('h1', {}, 'Journal'),
      h('p', { class: 'top-sub', html: icon('lock', 14) + '<span>Private. Kept only on this device.</span>' })),
    h('div', { class: 'scroll' },
      h('button', { class: 'btn btn-quiet jr-new', onclick: () => go('#entry-new'), html: icon('pen', 18) + '<span>Write freely</span>' }),
      list.length
        ? h('div', { class: 'rows jr-list' }, list.map((j) => {
          const light = j.light && lightById(j.light);
          return h('button', { class: 'row jr-row', style: { '--c': light ? PAL[light.color].c : '#B48A48' }, onclick: () => go('#entry-' + j.id) },
            h('span', { class: 'jr-dot' }),
            h('span', { class: 'row-main' },
              h('b', {}, j.title),
              h('span', { class: 'jr-prev' }, entryText(j).slice(0, 110) || 'Empty'),
              h('small', {}, fmtDate(j.at) + (light ? `, from ${light.name}` : '') + (j.mayShare ? ', marked as shareable' : ''))));
        }))
        : h('div', { class: 'empty' },
          h('div', { class: 'empty-art', html: scenePage('lilac') }),
          h('h2', {}, 'Nothing written yet'),
          h('p', {}, 'Reflections you write along the path are kept here and nowhere else. You can also write freely, any time.'))));
}

export function Entry({ id }) {
  let j = id === 'new' ? null : S.journal.find((x) => x.id === id);
  if (id !== 'new' && !j) { go('#journal', true); return h('section', { class: 'screen' }); }
  const draft = j || { id: 'j' + Date.now().toString(36), at: Date.now(), title: 'Free reflection', text: '' };
  const light = draft.light && lightById(draft.light);

  const ensureSaved = () => { if (!j) { j = draft; S.journal.unshift(j); } j.edited = Date.now(); save(); };
  const field = (label, value, onInput, rows = 3) => {
    const ta = h('textarea', { rows, placeholder: 'Write here…' });
    ta.value = value || '';
    ta.addEventListener('input', () => { grow(ta); onInput(ta.value); ensureSaved(); });
    setTimeout(() => grow(ta), 0);
    return h('label', { class: 'rf-field' }, label && h('span', {}, label), ta);
  };

  const fields = draft.parts
    ? Object.keys(draft.parts).map((k) => field(draft.labels?.[k] || k, draft.parts[k], (v) => { draft.parts[k] = v; }))
    : [field(null, draft.text, (v) => { draft.text = v; }, 8)];

  const share = h('input', { type: 'checkbox' });
  share.checked = !!draft.mayShare;
  share.addEventListener('change', () => { draft.mayShare = share.checked; ensureSaved(); });

  return h('section', { class: 'screen entry', style: light ? { '--c': PAL[light.color].c, '--soft': PAL[light.color].soft } : {} },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#journal'), html: icon('back') }),
      h('span', { class: 'top-title' }, fmtDate(draft.at)),
      j && h('button', { class: 'icon-btn', 'aria-label': 'Delete this entry', html: icon('trash'), onclick: async () => {
        if (!(await confirmSheet({ title: 'Delete this reflection?', body: 'It will be erased from this device. This cannot be undone.', yes: 'Delete', danger: true }))) return;
        S.journal.splice(S.journal.indexOf(j), 1); save(); toast('Deleted'); back('#journal');
      } })),
    h('div', { class: 'scroll' },
      h('h1', { class: 'en-title' }, draft.title),
      draft.prompt && h('p', { class: 'rf-prompt' }, draft.prompt),
      privateBadge(),
      h('div', { class: 'rf-fields' }, fields),
      h('label', { class: 'check en-share' }, share,
        h('span', {}, h('b', {}, 'I might share part of this one day'),
          h('small', {}, 'Marking it shares nothing. Later you would choose the exact words, for one person at a time.')))));
}
