// Quick unlock on screen (0.10.3, D-93): the PIN pad, setting a PIN (and a fingerprint), and the Me sheet.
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
      busy = true;
      try { await onFull(pin); } finally { busy = false; pin = ''; setTimeout(paint, 120); }
    }
  };
  const back = () => { if (!busy && pin) { pin = pin.slice(0, -1); paint(); } };
  const key = (d) => h('button', { type: 'button', class: 'pin-key', onclick: () => press(d) }, d);
  const pad = h('div', { class: 'pin-pad' },
    ...'123456789'.split('').map(key),
    bio ? h('button', { type: 'button', class: 'pin-key pin-aux', 'aria-label': 'Use fingerprint', onclick: () => bio(), html: icon('finger', 26) }) : h('span'),
    key('0'),
    h('button', { type: 'button', class: 'pin-key pin-aux', 'aria-label': 'Delete the last digit', onclick: back, html: icon('back', 22) }));
  const el = h('div', { class: 'pin' }, dots, pad);
  // A keyboard works too (a computer, or a phone with a keyboard attached).
  el.tabIndex = -1;
  el.addEventListener('keydown', (e) => { if (/^\d$/.test(e.key)) press(e.key); else if (e.key === 'Backspace') back(); });
  el.shake = () => { dots.classList.remove('shake'); void dots.offsetWidth; dots.classList.add('shake'); haptic('medium'); };
  return el;
}

// Set a PIN with the key bytes from the password just typed, then offer the fingerprint. Resolves true when set.
export function setupSheet(bits, { title = 'Unlock with a PIN' } = {}) {
  const id = vaultId();
  return new Promise((resolve) => {
    let first = null, done = false;
    sheet((close) => {
      const say = h('p', { class: 'muted', 'aria-live': 'polite' }, 'Choose 4 digits. Next time, they open Sukoon on this phone instead of your password.');
      const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
      const body = h('div', { class: 'sheet-body quick-sheet' });
      const pad = pinPad(async (pin) => {
        msg.textContent = '';
        if (!first) {
          const weak = Q.weakPin(pin);
          if (weak) { msg.textContent = weak; pad.shake(); return; }
          first = pin; say.textContent = 'Enter the same 4 digits again.'; return;
        }
        if (pin !== first) { first = null; msg.textContent = 'The two PINs were not the same. Choose again.'; say.textContent = 'Choose 4 digits.'; pad.shake(); return; }
        try { await Q.setPin(id, pin, bits); } catch (e) { msg.textContent = e.message || 'The PIN could not be set.'; first = null; return; }
        done = true; haptic('success');
        const av = await Q.available();
        body.replaceChildren(
          h('p', { class: 'quick-done', html: icon('check', 22) + '<span>Your PIN is set.</span>' }),
          h('p', { class: 'muted small' }, `Five wrong tries and the PIN is deleted; then your password opens the app, and you can set a new PIN. Your password still matters: keep it safe. If you forget it, your progress cannot be recovered.`),
          av.bio && h('button', { class: 'btn btn-quiet', onclick: async (e) => {
            e.target.disabled = true;
            try { await Q.setBio(id, bits); toast('Fingerprint unlock is on.'); close(); resolve(true); }
            catch { e.target.disabled = false; toast('The fingerprint was not set. You can turn it on later in Me › Your key.', 4200); }
          } }, 'Also use my fingerprint'),
          h('button', { class: 'btn btn-primary', onclick: () => { close(); resolve(true); } }, 'Done'));
      }, { label: 'New PIN' });
      body.append(say, pad, msg, h('button', { class: 'btn-link', onclick: () => { close(); } }, 'Not now'));
      setTimeout(() => pad.focus(), 50);
      return body;
    // Closed by a change of screen, not by the person: the offer comes again at the next password (fix, 0.10.4).
    }, { title, onDismiss: (why) => { if (why !== 'route' || done) Q.markOffered(id); if (done) redraw(); resolve(done); } });
  });
}

// The screen behind (Me) shows whether quick unlock is on: draw it again after a change.
const redraw = () => window.dispatchEvent(new Event('app:refresh'));

// After the password opened the app, made the account or signed in: offer a PIN once (and again after 5 wrong
// PINs or a password change). Resolves when the offer is closed (true when a PIN was set), or at once when there is none.
export async function offerAfterPassword(password) {
  const id = vaultId();
  if (!id || Q.status(id).pin || Q.status(id).offered) return false;
  if (!(await Q.available()).pin) return false;
  const bits = await keyBytes(password);
  return bits ? setupSheet(bits, { title: 'Open Sukoon faster?' }) : false;
}

// Me › Your key › Quick unlock: turn the PIN or fingerprint on or off. Turning on asks for the password first.
export async function quickSheet() {
  const id = vaultId();
  const av = await Q.available();
  if (!av.pin) return toast('Quick unlock needs the Sukoon app on Android. In a browser, your password opens the app.', 4500);
  const st = Q.status(id);
  sheet((close) => {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Password' });
    const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
    const withPassword = (label, then) => {
      const go = h('button', { class: 'btn btn-primary' }, label);
      go.onclick = async () => {
        go.disabled = true; msg.textContent = '';
        const bits = await keyBytes(pw.value);
        if (!bits) { go.disabled = false; msg.textContent = 'That is not your password.'; return; }
        close(); then(bits);
      };
      return h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Your password, to turn it on'), withEye(pw)), msg, go);
    };
    return h('div', { class: 'sheet-body' },
      h('p', { class: 'muted' }, st.pin ? `A PIN${st.bio ? ' and your fingerprint' : ''} open${st.bio ? '' : 's'} Sukoon on this phone.` : 'Open Sukoon on this phone with 4 digits, or your fingerprint, instead of your password.'),
      h('p', { class: 'muted small' }, 'Your password stays the key: it is kept, locked, by this phone’s secure hardware, and never leaves it. Five wrong PINs and only the password opens the app.'),
      st.pin
        ? h('div', { class: 'stack' },
          withPassword('Choose a new PIN', (bits) => setupSheet(bits)),
          av.bio && !st.bio && h('button', { class: 'btn btn-quiet', onclick: () => { close(); passwordThen('fingerprint'); } }, 'Also use my fingerprint'),
          h('button', { class: 'btn btn-quiet adm-danger', onclick: async () => { await Q.clear(id); close(); redraw(); toast('Quick unlock is off. Your password opens the app.'); } }, 'Turn quick unlock off'))
        : withPassword('Set a PIN', (bits) => setupSheet(bits)));
  }, { title: 'Quick unlock' });
}
function passwordThen(what) {
  const id = vaultId();
  sheet((close) => {
    const pw = h('input', { type: 'password', autocomplete: 'current-password', 'aria-label': 'Password' });
    const msg = h('p', { class: 'lock-msg', 'aria-live': 'polite' });
    const go = h('button', { class: 'btn btn-primary' }, 'Continue');
    go.onclick = async () => {
      go.disabled = true;
      const bits = await keyBytes(pw.value);
      if (!bits) { go.disabled = false; msg.textContent = 'That is not your password.'; return; }
      try { if (what === 'fingerprint') await Q.setBio(id, bits); close(); redraw(); toast('Fingerprint unlock is on.'); }
      catch { go.disabled = false; msg.textContent = 'The fingerprint was not set. Try again.'; }
    };
    return h('div', { class: 'sheet-body wali-form' }, h('label', {}, h('span', {}, 'Your password'), withEye(pw)), msg, go);
  }, { title: 'Use my fingerprint' });
}
