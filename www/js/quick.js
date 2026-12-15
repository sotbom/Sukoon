// Quick unlock: a 4-digit PIN or a fingerprint instead of the password, on this phone only (D-93, 0.10.3).
//
// The password is still the key: it alone derives the key that opens this account's box (vault.js), signs in and
// opens the copy on the server. Quick unlock only keeps that key on this phone, so the password is not needed
// every time. Owner's design, 12 Dec: no recovery keys; a forgotten PIN is replaced with the password.
//
//   Fingerprint: the key is kept by the Android Keystore, released only after the phone checks a fingerprint
//                (a BiometricPrompt bound to the Keystore key). A newly enrolled fingerprint cancels it.
//   PIN:         a random device secret is kept by the Android Keystore (it cannot be copied off the phone).
//                The key is locked with PBKDF2(PIN + device secret) and kept here. A copy of this phone's storage
//                is useless elsewhere, and on this phone 5 wrong PINs delete it: then only the password opens.
//   In a browser there is no Keystore, so there is no quick unlock: a 4-digit PIN alone would be too weak there.
// Nothing here goes to the server.
const REC = 'sukoon.quick.v1:', ITER = 200000;
export const MAX_TRIES = 5;
const BIOMETRY_CURRENT_SET = 1;

export class QuickError extends Error { constructor(kind, message, left) { super(message); this.kind = kind; this.left = left; } }

let backend;           // the NativeBiometric plugin, or a stand-in in tests; null where there is none
export function useBackend(b) { backend = b ? plain(b) : b; }
async function plugin() {
  if (backend !== undefined) return backend;
  // The browser tests put a stand-in Keystore here (tests/browser-quick.mjs). Only code already running in the page
  // can set it, and such code could read the open app anyway.
  if (typeof window !== 'undefined' && window.__sukoonKeystore) { backend = plain(window.__sukoonKeystore); return backend; }
  const cap = typeof window !== 'undefined' ? window.Capacitor : null;
  if (!cap?.isNativePlatform?.() || !cap.isPluginAvailable?.('NativeBiometric')) { backend = null; return null; }
  try { const core = await import('./vendor/capacitor-core.js'); backend = plain(core.registerPlugin('NativeBiometric')); }
  catch { backend = null; }
  return backend;
}
// A Capacitor plugin is a Proxy that answers every name, `then` too, with a call to Android. Returned from an async
// function it looks like a promise, so `await plugin()` called Android's "then", which does not exist: on the
// phone nothing opened (B-43, 0.10.5). Only these plain functions leave this file.
function plain(x) {
  return {
    isAvailable: (o) => x.isAvailable(o), setData: (o) => x.setData(o), getData: (o) => x.getData(o),
    getSecureData: (o) => x.getSecureData(o), deleteData: (o) => x.deleteData(o),
  };
}

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
const read = (id) => { try { return JSON.parse(localStorage.getItem(REC + id) || 'null') || {}; } catch { return {}; } };
const write = (id, r) => localStorage.setItem(REC + id, JSON.stringify(r));
const secretName = (id) => 'sukoon-pin-' + id, bioName = (id) => 'sukoon-bio-' + id;

// What this phone offers. pin: a Keystore to keep the device secret; bio: a fingerprint (or face) enrolled.
export async function available() {
  const p = await plugin();
  if (!p) return { pin: false, bio: false };
  let bio = false;
  try { const r = await p.isAvailable({ useFallback: false }); bio = !!r?.isAvailable; } catch { /* no biometrics */ }
  return { pin: true, bio };
}
// Without waiting: is this the Android app with the Keystore plugin inside? (Me shows the Quick unlock row then.)
export function availableNow() {
  if (typeof window === 'undefined') return false;
  if (window.__sukoonKeystore) return true;
  const cap = window.Capacitor;
  return !!(cap?.isNativePlatform?.() && cap.isPluginAvailable?.('NativeBiometric'));
}
// offered: the PIN was offered once by itself. 0.10.3 kept `true`, but its offer could be lost to a change of
// screen (B-42), so from 0.10.4 only OFFERED counts: everyone who has no PIN yet is asked once more.
const OFFERED = 2;
export function status(id) {
  const r = id ? read(id) : {};
  return { pin: !!r.pin, bio: !!r.bio, tries: r.tries || 0, left: MAX_TRIES - (r.tries || 0), offered: r.offered === OFFERED };
}
export function markOffered(id) { const r = read(id); r.offered = OFFERED; write(id, r); }

// A PIN that is easy to guess from the outside is refused: one digit four times, or a straight run.
export function weakPin(pin) {
  if (!/^\d{4}$/.test(pin)) return 'Use exactly 4 digits.';
  if (/^(\d)\1{3}$/.test(pin) || '0123456789'.includes(pin) || '9876543210'.includes(pin)) return 'That PIN is too easy to guess. Choose another.';
  return null;
}
async function pinKey(pin, secret, salt) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(pin + ':' + secret), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ITER }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// bits: the account's key (vault.keyBytes(password)). Replaces any earlier PIN and starts the count again.
export async function setPin(id, pin, bits) {
  const weak = weakPin(pin);
  if (weak) throw new QuickError('weak', weak);
  const p = await plugin();
  if (!p) throw new QuickError('none', 'Quick unlock needs the Sukoon app on Android.');
  const secret = b64(crypto.getRandomValues(new Uint8Array(32)));
  await p.setData({ key: secretName(id), value: secret });
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await pinKey(pin, secret, salt), bits);
  const r = read(id);
  r.pin = { salt: b64(salt), iv: b64(iv), ct: b64(ct), iter: ITER }; r.tries = 0; r.offered = OFFERED;
  write(id, r);
}
// Returns the key bytes. A wrong PIN counts; the fifth deletes quick unlock and asks for the password.
export async function openPin(id, pin) {
  const r = read(id);
  if (!r.pin) throw new QuickError('off', 'No PIN is set on this phone. Use your password.');
  const p = await plugin();
  let secret = null;
  try { secret = p ? (await p.getData({ key: secretName(id) }))?.value : null; } catch { secret = null; }
  if (!secret) { await clear(id, { keepOffered: false }); throw new QuickError('lost', 'This phone no longer holds the PIN’s lock. Use your password, then set a new PIN.'); }
  try {
    const bits = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(r.pin.iv) }, await pinKey(pin, secret, unb64(r.pin.salt)), unb64(r.pin.ct));
    if (r.tries) { r.tries = 0; write(id, r); }
    return new Uint8Array(bits);
  } catch {
    r.tries = (r.tries || 0) + 1;
    if (r.tries >= MAX_TRIES) { await clear(id, { keepOffered: false }); throw new QuickError('locked', `${MAX_TRIES} wrong PINs. Use your password; then you can set a new PIN.`, 0); }
    write(id, r);
    const left = MAX_TRIES - r.tries;
    throw new QuickError('wrong', `That PIN is not right. ${left} ${left === 1 ? 'try' : 'tries'} left before the password is needed.`, left);
  }
}

// The fingerprint keeps the key itself, in the Keystore, behind the phone's own fingerprint check.
export async function setBio(id, bits) {
  const p = await plugin();
  if (!p) throw new QuickError('none', 'Quick unlock needs the Sukoon app on Android.');
  await p.setData({ key: bioName(id), value: b64(bits), accessControl: BIOMETRY_CURRENT_SET });
  const r = read(id); r.bio = true; r.offered = OFFERED; write(id, r);
}
export async function openBio(id) {
  const p = await plugin();
  if (!p || !read(id).bio) throw new QuickError('off', 'Fingerprint unlock is off. Use your PIN or password.');
  try {
    const got = await p.getSecureData({ key: bioName(id), reason: 'Open Sukoon', title: 'Open Sukoon' });
    return unb64(got.value);
  } catch (e) {
    // A new fingerprint was enrolled, or the Keystore item is gone: fingerprint unlock must be set again.
    if (/No protected data|invalidated|KeyPermanentlyInvalidated/i.test(String(e?.message || ''))) { await clearBio(id); throw new QuickError('lost', 'Fingerprints on this phone changed. Use your PIN or password, then turn fingerprint unlock on again.'); }
    throw new QuickError('cancel', 'Fingerprint not checked. Use your PIN or password.');
  }
}
async function clearBio(id) {
  const p = await plugin();
  try { await p?.deleteData({ key: bioName(id) }); } catch { /* nothing kept */ }
  const r = read(id); delete r.bio; write(id, r);
}
// Turn quick unlock off for this account on this phone (also after a password change or erasing the account).
export async function clear(id, { keepOffered = true } = {}) {
  if (!id) return;
  const p = await plugin();
  for (const k of [secretName(id), bioName(id)]) { try { await p?.deleteData({ key: k }); } catch { /* nothing kept */ } }
  const was = read(id);
  try { if (keepOffered && was.offered) write(id, { offered: was.offered }); else localStorage.removeItem(REC + id); } catch { /* storage */ }
}
