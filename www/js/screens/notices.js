// The Notices list (0.8.1, D-60): what happened, newest first. Tapping one goes there.
import { h, icon, back, go } from '../dom.js';
import * as Notices from '../notices.js';

const ICON = { interest: 'star', mutual: 'star', further: 'next', wali_approved: 'check', families: 'check', message: 'send', review: 'cards' };
const when = (at) => {
  const d = new Date(at), today = new Date(); today.setHours(0, 0, 0, 0);
  return d >= today ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString();
};
export function NoticesScreen() {
  const body = h('div', { class: 'notice-list', 'aria-live': 'polite' });
  const paint = () => {
    const items = Notices.list();
    body.replaceChildren(...(items.length ? items.map((n) => h('button', { class: 'row notice', onclick: () => go(n.href) },
      h('span', { class: 'row-ic', html: icon(ICON[n.kind] || 'star', 18) }),
      h('span', { class: 'row-main' }, h('b', {}, n.text), h('small', {}, when(n.at))),
      h('span', { class: 'row-go', html: icon('next', 18) })))
      : [h('p', { class: 'muted' }, 'Nothing new. Interest, replies and your daily review will show here.')]));
  };
  paint();
  const el = h('section', { class: 'screen notices' },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#me'), html: icon('back') }),
      h('span', { class: 'top-title' }, 'Notices')),
    h('div', { class: 'scroll' }, h('div', { class: 'rows' }, body),
      h('p', { class: 'fineprint' }, 'A notice never names a person who is interested in you. The name comes only when you are both interested.')));
  el.onShown = () => { Notices.markSeen(); Notices.pull().then(paint).catch(() => {}); };
  return el;
}
