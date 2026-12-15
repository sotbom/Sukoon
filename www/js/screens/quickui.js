// Quick unlock on screen (0.10.3, D-93): the PIN pad, the required PIN screen (D-95), and the Me sheet.
// The locking itself is in quick.js; nothing here is sent anywhere.
import { h, icon, haptic, toast, sheet, withEye } from '../dom.js';
import * as Q from '../quick.js';
import { keyBytes, vaultId } from '../vault.js';

// Four dots and a keypad. onFull(pin) runs when the fourth digit is typed; the pad empties itself after.
// bio: a function for the fingerprint key, or null.
export function pinPad(onFull, { bio = null, label = 'PIN' } = {}) {
  let pin = '', busy = false;
  const dots = h('div', { class: 'pin-dots', role: 'img', 'aria-label': `${label}: 0 of 4 digits` }, [0, 1, 2, 3].map(() => h('i')));
  const paint = () => {
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i < pin.length));
    dots.setAttribute('aria-label', `${label}: ${pin.length} of 4 digits`);
  };
  const press = async (d) => {
    if (busy || pin.length >= 4) return;
    haptic(); pin += d; paint();
    if (pin.length === 4) {
      busy = true; el.classList.add('busy');
      try { await onFull(pin); } finally { busy = false; el.classList.remove('busy'); pin = ''; setTimeout(paint, 120); }
    }
  };
  const back = () => { if (!busy && pin) { pin = pin.slice(0, -1); paint(); } };
  const key = (d) => h('button', { type: 'button', class: 'pin-key', onclick: () => press(d) }, d);
  const pad = h('div', { class: 'pin-pad' },
    ...'123456789'.split('').map(key),
    bio ? h('button', { type: 'button', class: 'pin-key pin-aux', 'aria-label': 'Use fingerprint', onclick: () => bio(), html: icon('finger', 26) }) : h('span'),
    key('0'),
    h('button', { type: 'button', class: 'pin-key pin-aux', 'aria-label': 'Delete the last digit', onclick: back, html: icon('back', 22) }));
  const el = h('div', { class: 'pinpad' }, dots, pad);
  // A keyboard works too (a computer, or a phone with a keyboard attached).
  el.tabIndex = -1;
  el.addEventListener('keydown', (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') back(); });
  el.shake = () => { dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); haptic('medium'); };
  return el;
}

// Choose 4 digits twice, then keep them. The steps shared by the required screen and the Me sheet.
// bits: the key bytes, or a promise of them. say/msg: the lines that guide; onSet() runs once the PIN is kept.
function choosePin(bits, say, msg, onSet) {
  const id = vaultId();
  let first = null;
  const pad = pinPad(async (pin) => {
    msg.textContent = '';
    if (!first) {
      const weak = Q.weakPin(pin);
      if (weak) { msg.textContent = weak; pad.shake(); return; }
      first = pin; say.textContent = 'Enter the same 4 digits again.'; return;
    }
    if (pin !== first) { first = null; msg.textContent = 'The two PINs were not the same. Choose again.'; say.textContent = 'Choose 4 digits.'; pad.shake(); return; }
    say.textContent = 'Saving your PIN…';
    try {
      const key = await bits;    // the required screen shows at once; the key from the password may still be on its way
      if (!key) throw new Error('Your password could not be checked just now. Try again.');
      await Q.setPin(id, pin, key);
    }
    catch (e) { first = null; say.textContent = 'Choose 4 digits.'; msg.textContent = e.message || 'The PIN could not be set. Try again.'; pad.shake(); onSet(false, e); return; }
    haptic('success'); onSet(true);
  }, { label: 'New PIN' });
  return pad;
}
const DONE_TEXT = 'Five wrong tries and the PIN is deleted; then your password opens the app, and you choose a new PIN. Your password still matters: keep it safe. If you forget it, your progress cannot be recovered.';

// A new PIN from Me or the wali's Settings, after the password. Resolves true when set.
export function setupSheet(bits, { title = 'Choose your PIN' } = {}) {
  return new Promise((resolve) => {
    let done = false;
    sheet((close) => {
      const say = h('p', { class: 'muted', 'aria-live': 'polite' }, 'Choose 4 digits. They open Sukoon on this phone instead of your password.');
      const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
      const body = h('div', { class: 'sheet-body quick-sheet' });
      const pad = choosePin(bits, say, msg, (ok) => {
        if (!ok) return;
        done = true;
        body.replaceChildren(
          h('p', { class: 'quick-done', html: icon('check', 22) + '<span>Your PIN is set.</span>' }),
          h('p', { class: 'muted small' }, DONE_TEXT),
          h('button', { class: 'btn btn-primary', onclick: () => close() }, 'Done'));
      });
      body.append(say, pad, msg, h('button', { class: 'btn-link', onclick: () => close() }, 'Cancel'));
      setTimeout(() => pad.focus(), 50);
      return body;
    }, { title, onDismiss: () => { if (done) redraw(); resolve(done); } });
  });
}

// The required PIN (D-95, 0.10.5): a whole screen over the app, with no way past it but a PIN. It is not a sheet,
// so a change of screen, the back button or a tap outside cannot close it. Only if this phone fails to keep the
// PIN does a way on appear, so that a broken Keystore never locks a person out; the PIN is asked for again next time.
function pinGate(bits) {
  return new Promise((resolve) => {
    const app = document.getElementById('app') || document.body;
    const say = h('p', { class: 'muted', 'aria-live': 'polite' }, 'Choose 4 digits.');
    const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
    const finish = (ok) => { gate.remove(); document.documentElement.classList.remove('pin-gated'); if (ok) redraw(); resolve(ok); };
    const later = h('button', { class: 'btn-link', hidden: true, onclick: () => finish(false) }, 'Continue without a PIN for now');
    const body = h('div', { class: 'pin-gate-body' });
    const gate = h('div', { class: 'pin-gate', role: 'dialog', 'aria-modal': 'true', 'aria-label': 'Set your PIN' }, body);
    const pad = choosePin(bits, say, msg, (ok) => {
      if (!ok) { later.hidden = false; return; }
      body.replaceChildren(
        h('span', { class: 'gate-lan', html: icon('lock', 34) }),
        h('h1', {}, 'Your PIN is set'),
        h('p', { class: 'muted small' }, DONE_TEXT),
        h('button', { class: 'btn btn-primary', onclick: () => finish(true) }, 'Continue'));
    });
    body.append(
      h('span', { class: 'gate-lan', html: icon('lock', 34) }),
      h('h1', {}, 'Set your PIN'),
      h('p', { class: 'prose-s' }, 'Every account on Sukoon opens with a 4-digit PIN on this phone. Your password stays the key: you need it on a new phone, and if you forget the PIN.'),
      say, pad, msg, later);
    app.append(gate);
    document.documentElement.classList.add('pin-gated');
    setTimeout(() => pad.focus(), 50);
  });
}

// The screen behind (Me, Settings) shows whether a PIN is set: draw it again after a change.
const redraw = () => window.dispatchEvent(new Event('app:refresh'));

// After the password opened the app, made the account or signed in (and after a password change): an account
// on this phone with no PIN must set one now (D-95). Resolves when it is set, or at once when nothing is needed
// (a PIN already set, or a browser, which has no Keystore to keep a PIN safely).
export async function offerAfterPassword(password) {
  const id = vaultId();
  if (!id || Q.status(id).pin) return false;
  if (!(await Q.available()).pin) return false;
  // The screen comes at once; the key from the password (a slow, deliberate calculation) is made meanwhile,
  // so the keypad answers from the first tap (B-44, 0.10.6).
  return pinGate(keyBytes(password).catch(() => null));
}

// Me, and the wali's Settings: set the PIN, or choose a new one. The password comes first. The PIN is required
// (D-95), so it cannot be turned off here; the fingerprint is not offered (owner, 15 Dec).
export async function quickSheet() {
  const av = await Q.available();
  if (!av.pin) return toast('A PIN needs the Sukoon app on Android. In a browser, your password opens the app.', 4500);
  const st = Q.status(vaultId());
  sheet((close) => {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Password' });
    const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
    const go = h('button', { class: 'btn btn-primary' }, st.pin ? 'Choose a new PIN' : 'Set my PIN');
    go.onclick = async () => {
      go.disabled = true; msg.textContent = '';
      const bits = await keyBytes(pw.value);
      if (!bits) { go.disabled = false; msg.textContent = 'That is not your password.'; return; }
      close(); setupSheet(bits);
    };
    return h('div', { class: 'sheet-body' },
      h('p', { class: 'muted' }, st.pin ? 'Your PIN opens Sukoon on this phone. To choose a new one, type your password first.' : 'Open Sukoon on this phone with 4 digits instead of your password.'),
      h('p', { class: 'muted small' }, 'Your password stays the key: it is kept, locked, by this phone’s secure hardware, and never leaves it. Five wrong PINs and only the password opens the app.'),
      h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your password'), withEye(pw)), msg, go));
  }, { title: st.pin ? 'Change your PIN' : 'Set your PIN' });
}
