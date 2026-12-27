// If you need help (0.18.0, D-115): for someone who is not safe, or is being pushed into a marriage. Opened from Me,
// from a wali's Settings and from the shield on every screen about a real person. Nothing here is sent or saved.
// Each number was checked against its source on 27 Dec 2026 (see the Decision Log, D-115). Check them again before a public launch.
import { h, icon, sheet } from '../dom.js';

export const HELPLINES = [
  ['15', 'Police', 'If you are in danger now'],
  ['1099', 'Ministry of Human Rights', 'Free advice on your rights and the law. All of Pakistan, day and night'],
  ['1043', 'Punjab women’s helpline', 'Free. Punjab, day and night'],
  ['1094', 'Sindh women’s helpline', 'Sindh Women Development Department. Not in every district yet'],
  ['0800-39393', 'Digital Rights Foundation', 'If someone threatens you online or with your pictures. Free and private, 9am to 5pm'],
];
export const telOf = (number) => 'tel:' + number.replace(/\D/g, '');

export function helpSheet() {
  sheet(() => h('div', { class: 'sheet-body help' },
    h('p', {}, 'If someone hurts you, threatens you or locks you in, it is not your fault. Being patient never means accepting harm.'),
    h('p', {}, h('b', {}, 'Nobody may force you to marry.'), ' In Islam a marriage needs your own free yes, and in Pakistan forcing a woman into marriage is a crime.'),
    h('div', { class: 'stack' }, HELPLINES.map(([number, name, note]) => h('a', { class: 'row', href: telOf(number), 'aria-label': `Call ${name}, ${number}` },
      h('span', { class: 'row-ic', html: icon('heart', 18) }),
      h('span', { class: 'row-main' }, h('b', {}, `${name}: ${number}`), h('small', {}, note)),
      h('span', { class: 'row-go', html: icon('next', 18) })))),
    h('p', { class: 'small' }, h('b', {}, 'If someone checks your phone: '), 'a call stays in the list of calls. Delete it after, or call from the phone of someone you trust.'),
    h('p', { class: 'muted small' }, 'Sukoon does not run these helplines, and does not know if you call. If you can, also tell one person you trust.')), { title: 'If you need help' });
}
