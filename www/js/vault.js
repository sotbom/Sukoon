// The app's data on this device, locked with the person's password (0.4).
//
// What it does: the whole saved state is encrypted with AES-256-GCM. The key is derived from the password
// with PBKDF2-SHA-256 (310,000 rounds) and a random salt, and is never stored. Without the password the
// saved data cannot be read, by anyone, including us: a forgotten password means the data is gone.
// What it does not do: protect a phone that is unlocked and in someone else's hands while the app is open,
// or anything that has been shared with another person (that will live on the server, under its rules).
//
// Storage: META = { id, salt, iter } (not secret); DATA = { iv, ct } (the encrypted state).
const META = 'sukoon.vault.v1', DATA = 'sukoon.vault.data', PLAIN = 'sukoon.state.v1', ITER = 310000;
let key = null, queue = Promise.resolve();

const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (str) => Uint8Array.from(atob(str), (c) => c.charCodeAt(0));
const read = (k) => { try { return JSON.parse(localStorage.getItem(k) || 'null'); } catch { return null; } };

export const canVault = () => typeof crypto !== 'undefined' && !!crypto.subtle && typeof localStorage !== 'undefined';
export const hasVault = () => !!read(META);
export const vaultLocked = () => hasVault() && !key;
export const vaultId = () => read(META)?.id || null;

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
async function write(json) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(json));
  localStorage.setItem(DATA, JSON.stringify({ iv: b64(iv), ct: b64(ct) }));
}

// Lock the app for the first time. The readable copy of the state is removed once the locked copy is written.
export async function createVault(password, id, json) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  key = await derive(password, salt, ITER);
  await write(json);
  localStorage.setItem(META, JSON.stringify({ id, salt: b64(salt), iter: ITER }));
  localStorage.removeItem(PLAIN);
}
// Returns the saved state as text, or throws if the password is wrong.
export async function unlock(password) {
  const meta = read(META), data = read(DATA);
  if (!meta || !data) throw new Error('nothing to unlock');
  const k = await derive(password, unb64(meta.salt), meta.iter);
  const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(data.iv) }, k, unb64(data.ct)); // throws on a wrong password
  key = k;
  return new TextDecoder().decode(plain);
}
// Save, in order, one write at a time.
export function seal(json) {
  if (!key) return;
  queue = queue.then(() => write(json)).catch(() => { if (typeof window !== 'undefined') window.dispatchEvent(new Event('app:storageerror')); });
  return queue;
}
export const settled = () => queue;
// Forgotten password, or "start over": the locked data is deleted. There is no way back.
export function destroyVault() {
  key = null;
  try { localStorage.removeItem(META); localStorage.removeItem(DATA); } catch { /* ignore */ }
}
// Remove the password: the state goes back to being stored readable on this device.
export async function removeVault(json) {
  await queue;
  localStorage.setItem(PLAIN, json);
  destroyVault();
}
