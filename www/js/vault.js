// The app's data on this device, locked with the person's password (0.4), one locked box per account (0.8.6).
//
// What it does: the whole saved state is encrypted with AES-256-GCM. The key is derived from the password
// with PBKDF2-SHA-256 (310,000 rounds) and a random salt, and is never stored. Without the password the
// saved data cannot be read, by anyone, including us: a forgotten password means the data is gone.
// What it does not do: protect a phone that is unlocked and in someone else's hands while the app is open,
// or anything that has been shared with another person (that will live on the server, under its rules).
//
// Several accounts on one phone (D-70): each sign-in ID has its own box. ACCOUNTS lists the IDs kept on this
// phone; ACTIVE says which box the app opens. Switching account locks the open box and leaves it on the phone.
// Storage, per ID: META:<ID> = { id, salt, iter } (not secret); DATA:<ID> = { iv, ct } (the encrypted state).
// The locked copy on the server (backup.js, D-69) is the same box: { salt, iter, iv, ct }, so the same
// password opens it on a new phone or after the app was removed.
const META = 'sukoon.vault.v1', DATA = 'sukoon.vault.data', PLAIN = 'sukoon.state.v1', ITER = 310000;
const ACCOUNTS = 'sukoon.accounts', ACTIVE = 'sukoon.active', GUEST = '-';
let key = null, queue = Promise.resolve();

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };
const put = (k, v) => localStorage.setItem(k, JSON.stringify(v));
const drop = (k) => { try { localStorage.removeItem(k); } catch { /* ignore */ } };

// ── which accounts are on this phone ──
export const accounts = () => { const a = read(ACCOUNTS); return Array.isArray(a) ? a.filter((x) => typeof x === 'string') : []; };
const active = () => { try { return localStorage.getItem(ACTIVE) || ''; } catch { return ''; } };
const metaKey = (id = active()) => META + ':' + id, dataKey = (id = active()) => DATA + ':' + id;
function remember(id) { put(ACCOUNTS, [id, ...accounts().filter((x) => x !== id)]); localStorage.setItem(ACTIVE, id); }

// 0.4 to 0.8.5 kept one box under fixed names. Move it into its own account's place, once.
function migrate() {
  try {
    const old = read(META);
    if (!old?.id) return;
    const data = localStorage.getItem(DATA);
    if (data) localStorage.setItem(dataKey(old.id), data);
    put(metaKey(old.id), old);
    remember(old.id);
    drop(META); drop(DATA);
  } catch { /* storage unavailable */ }
}
if (typeof localStorage !== 'undefined') migrate();

export const canVault = () => typeof crypto !== 'undefined' && !!crypto.subtle && typeof localStorage !== 'undefined';
const myMeta = () => { const id = active(); return id && id !== GUEST ? read(metaKey(id)) : null; };
export const hasVault = () => !!myMeta();
export const vaultLocked = () => hasVault() && !key;
export const vaultId = () => myMeta()?.id || null;
// No account chosen yet, but some are kept here: the app asks who is using it.
export const choosing = () => !active() && accounts().length > 0;
// Open the box of this ID (it asks for the password next), or carry on without an ID (GUEST).
export function useAccount(id) {
  key = null;
  if (!id) { drop(ACTIVE); return; }
  if (id === GUEST) { localStorage.setItem(ACTIVE, GUEST); return; }
  if (accounts().includes(id)) localStorage.setItem(ACTIVE, id);
}
export const useGuest = () => useAccount(GUEST);

// A sign-in ID that says nothing about the person: SK-XXXX-XXXX, from letters and digits that are hard to confuse.
export function newId() {
  const abc = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(8));
  const pick = (i) => abc[r[i] % abc.length];
  return `SK-${[0, 1, 2, 3].map(pick).join('')}-${[4, 5, 6, 7].map(pick).join('')}`;
}

async function derive(password, salt, iter) {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
async function encrypt(json) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json));
  return { iv: b64(iv), ct: b64(ct) };
}
async function write(json) { put(dataKey(), await encrypt(json)); }

// Lock the app for the first time, for this ID. The readable copy of the state is removed once the locked copy is written.
export async function createVault(password, id, json) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(password, salt, ITER);
  remember(id);
  await write(json);
  put(metaKey(id), { id, salt: b64(salt), iter: ITER });
  drop(PLAIN);
}
// Returns the saved state as text, or throws if the password is wrong.
export async function unlock(password) {
  const meta = myMeta(), data = read(dataKey());
  if (!meta || !data) throw new Error('nothing to unlock');
  const k = await derive(password, unb64(meta.salt), meta.iter);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(data.iv) }, k, unb64(data.ct)); // throws on a wrong password
  key = k;
  return new TextDecoder().decode(plain);
}
// Change the password (0.8.7): does this password open the box that is open now?
export async function checkPassword(password) {
  const meta = myMeta(), data = read(dataKey());
  if (!meta || !data || !password) return false;
  try {
    const k = await derive(password, unb64(meta.salt), meta.iter);
    await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(data.iv) }, k, unb64(data.ct));
    return true;
  } catch { return false; }
}
// Seal the open box again with a new password: a new salt, a new key. Both parts are written together, after
// the slow work, so the box is never left half old and half new.
export async function rekey(password, json) {
  const meta = myMeta();
  if (!meta || !key) throw new Error('nothing to change');
  await queue;
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const next = await derive(password, salt, ITER), was = key;
  key = next;
  let box;
  try { box = await encrypt(json); } catch (e) { key = was; throw e; }
  put(dataKey(meta.id), box);
  put(metaKey(meta.id), { id: meta.id, salt: b64(salt), iter: ITER });
}
// ── quick unlock (D-93, 0.10.3): the key itself, as raw bytes, so a PIN or a fingerprint can keep it ──
// The derived key is never stored by this file. With the password just typed, `keyBytes` gives the same 256 bits
// that PBKDF2 makes for the key (deriveBits and deriveKey agree), after checking that they open this box.
// quick.js keeps them wrapped by the Android Keystore; `openWithBytes` opens the box with them.
export async function keyBytes(password) {
  const meta = myMeta(), data = read(dataKey());
  if (!meta || !data || !password) return null;
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64(meta.salt), iterations: meta.iter }, base, 256));
  try { await openBox(bits, data); } catch { return null; }
  return bits;
}
async function openBox(bits, data) {
  const k = await crypto.subtle.importKey('raw', bits, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(data.iv) }, k, unb64(data.ct));
  return { k, text: new TextDecoder().decode(plain) };
}
// Returns the saved state as text, or throws if these bytes do not open the box.
export async function openWithBytes(bits) {
  const data = read(dataKey());
  if (!myMeta() || !data) throw new Error('nothing to unlock');
  const { k, text } = await openBox(bits, data);
  key = k;
  return text;
}

// Save, in order, one write at a time.
export function seal(json) {
  if (!key) return;
  queue = queue.then(() => write(json)).catch(() => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('app:storageerror')); });
  return queue;
}
export const settled = () => queue;
// Lock the open box (switching account). Its data stays on this phone.
export async function lockNow() { await queue; key = null; drop(ACTIVE); }
// Forgotten password, "start over", or "remove this account from this phone": this ID's box is deleted.
export function destroyVault(id = vaultId()) {
  if (!id) { key = null; return; }
  if (id === vaultId()) { key = null; drop(ACTIVE); }
  drop(metaKey(id)); drop(dataKey(id));
  try { put(ACCOUNTS, accounts().filter((x) => x !== id)); } catch { /* ignore */ }
}
// Remove the password: the state goes back to being stored readable on this device.
export async function removeVault(json) {
  await queue;
  localStorage.setItem(PLAIN, json);
  destroyVault();
  useGuest();
}

// ── the locked copy kept on the server (backup.js) ──
// The state, sealed with the key of the open box, with what a new phone needs to open it with the password.
export async function lockedCopy(json) {
  const meta = myMeta();
  if (!key || !meta) return null;
  return { salt: meta.salt, iter: meta.iter, ...(await encrypt(json)) };
}
// A new phone, or the app installed again: open the copy with the password and make it this ID's box.
// Throws if the password does not open it. Returns the saved state as text.
export async function restoreVault(password, id, copy) {
  const k = await derive(password, unb64(copy.salt), copy.iter);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(copy.iv) }, k, unb64(copy.ct));
  key = k;
  remember(id);
  put(dataKey(id), { iv: copy.iv, ct: copy.ct });
  put(metaKey(id), { id, salt: copy.salt, iter: copy.iter });
  return new TextDecoder().decode(plain);
}
