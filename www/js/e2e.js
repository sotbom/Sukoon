// PRIVATE CHAT (0.9.7, D-87). Messages are locked on the phone before they leave it, so nobody who runs the
// server can read a conversation. Only the phone's built-in WebCrypto is used: no library.
//
//   * Each account has a key pair (ECDH P-256). The public half goes to the server. The private half stays in the
//     account's locked box on this phone (store.js / vault.js) and travels to a new phone only inside the locked
//     copy (backup.js), which the server cannot open either.
//   * Two people's phones work out the same conversation key from their own private key and the other's public key,
//     mixed (HKDF) with the conversation's id. The server never sees it.
//   * Each message: AES-256-GCM with a fresh random IV; the author's account id is bound in, so a message cannot be
//     passed off as the other person's. Inside it a random "franking" stamp; the server keeps only
//     HMAC(stamp, text), so a report can later prove what was sent (supabase/17_private_chat.sql), and nothing else.
//   * The copy for a wali (D-59) is locked for the wali's public key with a one-time key pair (ECIES).
//
// Formats (all base64url):  message  s1.<kid: 8 hex>.<iv|ciphertext>      wali copy  w1.<one-time public key>.<iv|ciphertext>

const subtle = () => globalThis.crypto.subtle;
const enc = new TextEncoder(), dec = new TextDecoder();
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

export const canSeal = () => typeof globalThis.crypto !== 'undefined' && !!globalThis.crypto.subtle;

export function b64u(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let s = '';
  for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function unb64u(str) {
  const s = String(str).replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(s + '='.repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const random = (n) => globalThis.crypto.getRandomValues(new Uint8Array(n));
const join = (a, b) => { const o = new Uint8Array(a.length + b.length); o.set(a); o.set(b, a.length); return o; };

// ───────────── keys ─────────────
// A new key pair for this account: { priv: JWK, pub: base64url of the 65-byte public point, at }.
export async function makeKeys() {
  const kp = await subtle().generateKey(CURVE, true, ['deriveBits']);
  const priv = await subtle().exportKey('jwk', kp.privateKey);
  const pub = b64u(await subtle().exportKey('raw', kp.publicKey));
  return { priv: { kty: priv.kty, crv: priv.crv, x: priv.x, y: priv.y, d: priv.d }, pub, at: Date.now() };
}
export const isKeys = (k) => !!(k && typeof k === 'object' && typeof k.pub === 'string' && /^[A-Za-z0-9_-]{80,100}$/.test(k.pub)
  && k.priv && typeof k.priv.d === 'string');

const importPriv = (jwk) => subtle().importKey('jwk', { ...jwk, ext: true, key_ops: ['deriveBits'] }, CURVE, false, ['deriveBits']);
const importPub = (pub) => subtle().importKey('raw', unb64u(pub), CURVE, false, []);
async function secret(privJwk, pub) {
  return subtle().deriveBits({ name: 'ECDH', public: await importPub(pub) }, await importPriv(privJwk), 256);
}
async function hkdf(bits, salt, info) {
  const base = await subtle().importKey('raw', bits, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: enc.encode(salt), info: enc.encode(info) },
    base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}

// The key of one conversation, the same on both phones. `kid` names the pair of public keys it was made from, so a
// message locked before a key changed is recognised (and not mistaken for a broken one).
const convCache = new Map();
export async function conversationKey(mine, peerPub, pathId) {
  const pair = [mine.pub, peerPub].sort().join('|');
  const tag = pair + '|' + pathId;
  if (convCache.has(tag)) return convCache.get(tag);
  const kid = hex(await subtle().digest('SHA-256', enc.encode(pair))).slice(0, 8);
  const key = await hkdf(await secret(mine.priv, peerPub), 'sukoon chat v1 ' + pathId, pair);
  const out = { key, kid };
  convCache.set(tag, out);
  return out;
}
export const forgetKeys = () => convCache.clear();

// ───────────── one message ─────────────
// Lock `text`, written by `authorUid`. Returns { body, frank, fk }: body for the server, frank (the fingerprint) for
// the server, fk (the stamp) kept on this phone with the message, so it can be shared in a report later.
export async function sealMessage(conv, text, authorUid) {
  const fkBytes = random(32);
  const mac = await subtle().importKey('raw', fkBytes, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const frank = hex(await subtle().sign('HMAC', mac, enc.encode(text)));
  const fk = b64u(fkBytes), iv = random(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(String(authorUid)) }, conv.key,
    enc.encode(JSON.stringify({ t: text, f: fk })));
  return { body: `s1.${conv.kid}.${b64u(join(iv, new Uint8Array(ct)))}`, frank, fk };
}
// Open a message. Returns { text, fk }; { old: true } if it was locked with keys this phone no longer has;
// throws if it was altered.
export async function openMessage(conv, body, authorUid) {
  const m = /^s1\.([0-9a-f]{8})\.([A-Za-z0-9_-]+)$/.exec(String(body || ''));
  if (!m) throw new Error('not a locked message');
  if (m[1] !== conv.kid) return { old: true };
  const raw = unb64u(m[2]);
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: enc.encode(String(authorUid)) }, conv.key, raw.subarray(12));
  const o = JSON.parse(dec.decode(pt));
  if (typeof o?.t !== 'string' || typeof o?.f !== 'string') throw new Error('not a message');
  return { text: o.t, fk: o.f };
}
// The fingerprint of a message, as the server keeps it (for checks and for reports).
export async function frankOf(fk, text) {
  const mac = await subtle().importKey('raw', unb64u(fk), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await subtle().sign('HMAC', mac, enc.encode(text)));
}

// ───────────── a copy for one person (the wali) ─────────────
export async function sealFor(recipientPub, value) {
  const one = await subtle().generateKey(CURVE, true, ['deriveBits']);
  const onePub = b64u(await subtle().exportKey('raw', one.publicKey));
  const bits = await subtle().deriveBits({ name: 'ECDH', public: await importPub(recipientPub) }, one.privateKey, 256);
  const key = await hkdf(bits, 'sukoon copy v1', onePub + '|' + recipientPub);
  const iv = random(12);
  const ct = await subtle().encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(value)));
  return `w1.${onePub}.${b64u(join(iv, new Uint8Array(ct)))}`;
}
export async function openFor(mine, box) {
  const m = /^w1\.([A-Za-z0-9_-]{80,100})\.([A-Za-z0-9_-]+)$/.exec(String(box || ''));
  if (!m) throw new Error('not a locked copy');
  const key = await hkdf(await secret(mine.priv, m[1]), 'sukoon copy v1', m[1] + '|' + mine.pub);
  const raw = unb64u(m[2]);
  return JSON.parse(dec.decode(await subtle().decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, key, raw.subarray(12))));
}
