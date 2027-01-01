// Settings (0.21.0, D-118): a short list, and each part on a page of its own (#settings, #settings-sound, …).
// The layout follows the owner's other app, Struct. Going into a part, its name flies from the row to the top of
// the page, and back again. A choice counts at once; there is nothing to save.

import * as Quick from '../quick.js';
import { quickSheet } from './quickui.js';
import { h, icon, go, back, toast, refresh } from '../dom.js';
import { S, save, mayUnlock, learner } from '../store.js';
import { BRAND } from '../content/brand.js';
import { row, switchRow, card, foot } from '../components/rows.js';
import { modeName, skyPanel } from './sky.js';
import { soundOn, setSound, sfx } from '../sound.js';
import { helpSheet } from './help.js';
import { canVault, hasVault, vaultId, settled } from '../vault.js';
import { backupLine, saveNow, passwordSheet, switchAccount, signOut, removePassword, eraseAll, deleteAccount } from './account.js';
import * as Push from '../push.js';
import * as Live from '../live.js';
import * as Update from '../update.js';

const canPush = () => Push.availableNow() && Live.active();
const pinSet = () => Quick.status(vaultId()).pin;
const open = (page) => () => go('#settings-' + page);

// ───────────── the pages: a title, and what is on it ─────────────
const PAGES = {
  home: ['Settings', () => [
    card('',
      row(['bell', 'peri'], canPush() ? 'Sound and notifications' : 'Sound', soundLine(), open('sound'), { 'data-to': 'sound' }),
      row(['star', 'honey'], 'Display', modeName() + (S.settings.calm ? ', less motion' : ''), open('display'), { 'data-to': 'display' }),
      row(['lock', 'aqua'], 'Account and lock', hasVault() ? `${vaultId()}. Password${Quick.availableNow() ? ', PIN' : ''} and signing out` : 'Not locked with a password yet', open('account'), { 'data-to': 'account' })),
    card('',
      row(['heart', 'rose'], 'If you need help', 'If you are not safe at home, or are being forced into a marriage', () => helpSheet()),
      row(['info', 'sage'], 'About this prototype', 'What works, what does not yet, and our promises to you', () => go('#about')),
      Update.available() && row(['refresh', 'apricot'], 'Check for updates', `Version ${BRAND.version}. See if a newer one is ready, and what is new`, () => Update.check({ manual: true })),
      row(['compass', 'lilac'], 'Prototype controls', 'For testing the app', open('testing'), { 'data-to': 'testing' })),
    foot('Your journal and reflections are private. Only you can read them.'),
    h('p', { class: 'fineprint' }, `${BRAND.name} prototype ${BRAND.version}. Working title.`),
  ]],

  sound: [() => (canPush() ? 'Sound and notifications' : 'Sound'), () => [
    card('', switchRow(null, 'Sound', 'Soft tones on each touch, and a bowl when a lantern is lit', soundOn(), (v) => { setSound(v); if (v) sfx.select(); }, 'Sound')),
    canPush() && card('', switchRow(null, 'Notifications', 'On this phone, when the app is closed', Push.isOn(), async (v, input) => {
      input.disabled = true;
      if (!v) { await Push.turnOff(); toast('Notifications are off on this phone'); return refresh(); }
      const ok = await Push.turnOn(() => go('#notices')).catch(() => false);
      toast(ok ? 'Notifications are on. They never show a name or a message.' : 'Notifications were not allowed. You can allow them in Android settings.', 4200);
      refresh();
    })),
    canPush() && foot('A notification never shows a name or a message.'),
  ]],

  display: ['Display', (el) => {
    const sky = skyPanel();
    el.onHide = sky.end;   // the colours being looked at go back to the chosen ones
    return [
      h('div', { class: 'block' }, h('h2', { class: 'block-h' }, 'The sky'), h('div', { class: 'rows set-sky' }, sky.el)),
      card('Movement', switchRow(null, 'Stillness', 'Fewer animations and no mist between screens', S.settings.calm, (v) => {
        S.settings.calm = v; save(); document.documentElement.classList.toggle('still', v);
      }, 'Reduce motion')),
    ];
  }],

  account: ['Account and lock', () => (hasVault() ? [
    h('div', { class: 'key-id' }, h('small', {}, 'Your sign-in ID'), h('b', {}, vaultId()),
      h('span', {}, S.account?.pending ? 'Locked on this phone. Your account is created when you are next online.' : S.session ? 'Account active on the server.' : 'Not signed in to the server now.')),
    card('Opening the app',
      row(null, pinSet() ? 'Change your PIN' : 'Set your PIN', '4 digits open Sukoon on this phone instead of your password', () => quickSheet()),
      row(null, 'Change password', 'Signs you in, and opens your saved progress', () => passwordSheet()),
      row(null, 'Lock now', 'Ask before anyone opens it', async () => { await settled(); location.reload(); })),
    foot('Everything this app keeps on this phone is encrypted with your password. If you forget it, that data cannot be recovered.'),
    S.session && card('Your progress', row(null, 'Save my progress now', '', async (e) => { e.currentTarget.disabled = true; await saveNow(); }, { go: false })),
    foot(backupLine()),
    card('This phone',
      row(null, 'Switch account', 'Keep this one locked here, and open another', () => switchAccount()),
      row(null, 'Sign out of this phone', 'Sign in again any time with your ID and password', () => signOut()),
      row(null, 'Remove the password', 'Keep the app open to anyone who holds this phone', () => removePassword())),
    card('Leaving', eraseRow(),
      S.session && row(null, 'Delete my account', 'Deleted for good after 14 days', () => deleteAccount(), { cls: 'danger' })),
  ] : [
    canVault() && card('', row(null, 'Lock this app with a password', 'Get a sign-in ID, create your account and encrypt everything kept on this phone', () => { S.role = S.role || 'seeker'; S.keyAsked = false; save(); refresh(); })),
    foot(backupLine()),
    card('This phone', eraseRow()),
  ])],

  // "Unlock everything" is only for admins and testers (D-102): an admin marks a tester in Admin › People. The server checks it too.
  testing: ['Prototype controls', () => [
    card('',
      mayUnlock() && switchRow(null, 'Unlock everything', S.admin ? 'Open all lessons and all of Explore. For admins and testers only' : 'You are a tester: open all lessons and all of Explore', !!S.demo.unlockAll, async (v) => {
        try { await Live.setUnlock(v); toast(v ? 'Everything is unlocked' : 'Back to the normal order'); }
        catch (e) { S.demo.unlockAll = false; save(); toast(e.message || 'That did not work.'); }
        refresh();
      }),
      mayUnlock() && row(null, 'Check my card', 'A trial: your phone reads both sides of your CNIC. Nothing is saved or sent', () => go('#cnic')),
      !learner() && switchRow(null, 'Automatic sample responses', 'When on, sample people answer by themselves after a moment. When off, nothing happens until you press a “Prototype: simulate” control', !!S.demo.auto, (v) => { S.demo.auto = v; save(); toast(v ? 'Sample people now answer by themselves' : 'Nothing answers by itself now'); }),
      Live.active() && switchRow(null, 'Show fictional sample people', 'In Explore, under the real people. They are made up, and answer only if “Automatic sample responses” is on', !!S.demo.samples, (v) => { S.demo.samples = v; save(); refresh(); }),
      !learner() && row(null, 'Jump to tomorrow', 'See the next set of introductions', () => { S.demo.dayOffset = (S.demo.dayOffset || 0) + 1; save(); toast('Explore now shows tomorrow’s introductions'); }, { go: false })),
    foot('These are here only while Sukoon is being tested.'),
  ]],
};
const eraseRow = () => row(null, 'Erase everything on this device', 'Start again from the welcome screen', () => eraseAll(), { cls: 'danger' });
const soundLine = () => `Sound ${soundOn() ? 'on' : 'off'}${canPush() ? `, notifications ${Push.isOn() ? 'on' : 'off'}` : ''}`;
// A page with nothing on it for this person is not offered (a learner who may not unlock has no prototype controls).
const hasTesting = () => mayUnlock() || !learner() || Live.active();

// ───────────── going in and out ─────────────
let last = null, homeAt = 0;   // the settings page on screen before this one, and how far the list was scrolled
const still = () => document.documentElement.classList.contains('still');
const EASE = { duration: 380, easing: 'cubic-bezier(.22, .8, .26, 1)', fill: 'both' };

// The name of the part, between its row in the list and the title of its page.
function fly(title, rowName, reverse) {
  const a = rowName.getBoundingClientRect(), b = title.getBoundingClientRect();
  const k = parseFloat(getComputedStyle(rowName).fontSize) / parseFloat(getComputedStyle(title).fontSize);
  const there = `translate(${a.left - b.left}px, ${a.top - b.top}px) scale(${k})`;
  title.animate(reverse ? [{ transform: 'none' }, { transform: there }] : [{ transform: there }, { transform: 'none' }], EASE);
}
function change(old, el, page, was) {
  const into = was === 'home', list = into ? old : el, part = into ? el : old;
  old.classList.remove('enter-push', 'enter-pop', 'enter-fade');
  old.classList.add('set-leaving'); old.inert = true; el.after(old);
  if (into) old.querySelector('.scroll').scrollTop = homeAt;
  const name = list.querySelector(`[data-to="${into ? page : was}"] .row-main b`), title = part.querySelector('h1');
  const w = el.clientWidth, off = (x) => ({ transform: `translateX(${x}px)`, opacity: 0 }), here = { transform: 'none', opacity: 1 };
  const away = (x) => [here, { opacity: 0, offset: .5 }, off(x)];   // gone early, so that the two pages are not read through each other
  if (name) { fly(title, name, !into); name.style.visibility = 'hidden'; }
  el.querySelector('.scroll').animate([off(into ? w * .42 : -w * .22), here], EASE);
  old.querySelector('.scroll').animate(away(into ? -w * .22 : w * .42), EASE);
  list.querySelector('h1').animate(into ? away(-w * .16) : [off(-w * .16), here], EASE);
  setTimeout(() => { if (name) name.style.visibility = ''; old.remove(); }, EASE.duration);
}

export function Settings({ id }) {
  const page = PAGES[id] && (id !== 'testing' || hasTesting()) ? id : 'home', [title, body] = PAGES[page];
  const el = h('section', { class: 'screen set settings' });
  const scroll = h('div', { class: 'scroll', onscroll: () => { if (page === 'home' && !el.inert) homeAt = scroll.scrollTop; } }, body(el));
  if (page === 'home' && !hasTesting()) scroll.querySelector('[data-to="testing"]').remove();
  el.append(
    h('header', { class: 'top set-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back(page === 'home' ? '#me' : '#settings'), html: icon('back') }),
      h('h1', { tabindex: '-1' }, typeof title === 'function' ? title() : title)),
    scroll);
  const prev = last;
  last = { el, page };
  el.onShown = () => {
    const from = prev && prev.page !== page ? prev : null;
    if (page === 'home') scroll.scrollTop = from ? homeAt : 0;
    if (!from) return;
    if (!still()) change(from.el, el, page, from.page);
    el.querySelector('h1').focus({ preventScroll: true });
  };
  return el;
}
// Leaving Settings altogether: the next opening starts at the top of the list.
export const leftSettings = () => { last = null; homeAt = 0; };
