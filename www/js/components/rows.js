// The rows of Me and Settings (0.21.0, D-118): a coloured tile, a name, what is chosen now, and an arrow or a switch.
import { h, icon } from '../dom.js';
import { PAL } from '../art.js';

export const tile = (name, color) => h('span', { class: 'row-ic tile', style: { '--t': PAL[color].dk }, html: icon(name, 20) });
const main = (title, sub) => h('span', { class: 'row-main' }, h('b', {}, title), sub && h('small', {}, sub));
const ic = (t) => t && tile(...t);

// t: [icon, colour] or null. to: a route to open, or what to do when tapped.
export const row = (t, title, sub, to, { cls = '', go = true, ...props } = {}) =>
  h('button', { class: 'row' + (cls && ' ' + cls), onclick: to, ...props }, ic(t), main(title, sub), go && h('span', { class: 'row-go', html: icon('next', 18) }));

export const toggle = (on, fn, label) => {
  const input = h('input', { type: 'checkbox', class: 'switch', 'aria-label': label });
  input.checked = !!on;
  input.addEventListener('change', () => fn(input.checked, input));
  return input;
};
export const switchRow = (t, title, sub, on, fn, label = title) => h('label', { class: 'row' }, ic(t), main(title, sub), toggle(on, fn, label));

// A card of rows, with or without a title; nothing at all when every row in it is hidden.
export const card = (title, ...rows) => rows.flat().some(Boolean) && h('div', { class: 'block' }, title && h('h2', { class: 'block-h' }, title), h('div', { class: 'rows' }, rows));
export const foot = (text) => h('p', { class: 'set-foot' }, text);
