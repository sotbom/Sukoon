// Real people (0.7). Explore, interest, the shared path and the seven lights, between two real accounts.
//
// The SERVER is the source of truth (supabase/03_paths.sql holds the rules). This module asks it, and copies what it
// says into the same shapes the screens already read: S.people['u-<id>'] ('sent' | 'mutual' | 'ended' | 'passed'),
// S.shared['u-<id>'] (the path) and S.live.peers (the other person's card). Nothing here decides a rule: if the
// database refuses, its own words are shown.
//
// Everything arriving from another person is untrusted text. It is cleaned here once (peerFrom), and the screens
// show it as text, never as markup.

import * as Srv from './server.js';
import { S, save, litCount, mayUnlock } from './store.js';
import { SECTIONS } from './content/together.js';
import { TOPICS } from './content/people.js';
import * as P from './shared-path.js';
import * as E from './e2e.js';
import { hasVault } from './vault.js';
import { backupNow } from './backup.js';

export const active = () => Srv.signedIn() && S.role === 'seeker';
export const idFor = (uid) => 'u-' + uid;

// ───────────── cleaning another person's words ─────────────
const line = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n) : '');
const para = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u2028\u2029]/g, '').trim().slice(0, n) : '');
const NARRATIVE = ['stage', 'about', 'hopes', 'essentials', 'flexible'];
const CHOICES = [...TOPICS.map(([k]) => k), 'family_now'];
const SCALES = ['pace', 'social'];
const LISTS = ['languages', 'topics'];

// A person from the server -> the record the screens use. Never trusts the card's shape.
export function peerFrom({ uid, handle, gender, card, pathId = null, lights = null }) {
  const c = card && typeof card === 'object' && !Array.isArray(card) ? card : {};
  const narr = {};
  for (const n of Array.isArray(c.narratives) ? c.narratives.slice(0, 8) : []) if (n && NARRATIVE.includes(n.key)) narr[n.key] = para(n.text, 900);
  const said = (Array.isArray(c.answers) ? c.answers.slice(0, 30) : [])
    .map((a) => ({ key: line(a?.key, 30), label: line(a?.label, 60), text: line(a?.text, 400) })).filter((a) => a.label && a.text);
  const raw = c.prefs && typeof c.prefs === 'object' && !Array.isArray(c.prefs) ? c.prefs : {};
  const prefs = {};
  for (const k of CHOICES) if (typeof raw[k] === 'string') prefs[k] = line(raw[k], 40);
  for (const k of SCALES) if (typeof raw[k] === 'number' && raw[k] >= 0 && raw[k] <= 100) prefs[k] = raw[k];
  for (const k of LISTS) if (Array.isArray(raw[k])) prefs[k] = raw[k].filter((x) => typeof x === 'string').slice(0, 20).map((x) => line(x, 40)).filter(Boolean);
  return {
    id: idFor(uid), uid: String(uid), live: true, pathId,
    lights: Number.isInteger(lights) && lights >= 0 && lights <= 7 ? lights : null,   // lit lights, for the dots (D-102)
    handle: line(handle, 40) || 'Someone', g: gender === 'man' || gender === 'woman' ? gender : null,
    age: line(c.age, 20), region: line(c.region, 40),
    stage: narr.stage || '', about: narr.about || '', hopes: narr.hopes || '', essentials: narr.essentials || '', flexible: narr.flexible || '',
    said, prefs, langs: prefs.languages || [], topics: prefs.topics || [], family: prefs.family_now || null,
  };
}

// ───────────── Explore ─────────────
let busy = null, lastRefresh = 0;
const ids = () => Object.keys(S.live.peers);
const snapshot = () => JSON.stringify([S.live.peers, S.live.listed, S.live.sent, S.live.admirers, S.live.waiting, S.access, ids().map((id) => [S.people[id], S.shared[id], !!S.stars[id]])]);

// ───────────── my lights (D-102, step 27) ─────────────
// Tell the server how many lights are lit on this phone, and learn what Explore allows me. The server cannot read
// the lessons, so this number is all it knows; it only goes up. "Unlock everything" is passed on for admins and
// testers, and switched off here for anyone the server does not allow. Null access: a server without step 27.
export async function syncLights() {
  if (!active()) return null;
  let a = await Srv.setMyLights(litCount());
  if (a) {
    if (S.demo.unlockAll && !a.may_unlock && !S.admin) S.demo.unlockAll = false;
    if (a.may_unlock && !!S.demo.unlockAll !== !!a.unlock_all) a = (await Srv.setUnlockAll(!!S.demo.unlockAll)) || a;
  }
  S.access = a || null;
  save();
  return S.access;
}
export async function setUnlock(on) {
  if (on && !mayUnlock()) throw new Error('Only admins and testers can unlock everything.');
  S.demo.unlockAll = !!on; save();
  if (active()) { const a = await Srv.setUnlockAll(!!on); if (a) { S.access = a; save(); } }
}
// May I look at real people? With step 27, after light 1 (visible or not); before it, only while visible.
export const browsing = () => (S.access ? !!S.access.browse : !!S.live.visible);

// Bring Explore up to date: my card (when I am visible), the people I may see, and my shared paths.
// Resolves { changed, newlyMutual: [ids] }. Calls close together share one request.
export function refresh({ force = false } = {}) {
  if (!active()) return Promise.resolve({ changed: false, newlyMutual: [] });
  if (busy) return busy;
  if (!force && Date.now() - lastRefresh < 2500) return Promise.resolve({ changed: false, newlyMutual: [] });
  busy = (async () => {
    try {
      if (!S.live.at) await learnVisibility().catch(() => {}); // first time on this device: the server knows whether I am visible
      if (S.live.visible) await Srv.syncProfile();
      await syncLights().catch(() => {});
      ensureChatKey().catch(() => {});   // so that the other person can write to me as soon as a conversation opens
      const paths = await Srv.myPaths();
      const found = browsing() ? await Srv.exploreList() : [];
      const stars = browsing() ? await Srv.myStars().catch(() => null) : null;
      lastRefresh = Date.now();
      return apply(found, paths, stars);
    } finally { busy = null; }
  })();
  return busy;
}

function apply(found, paths, stars = null) {
  const before = snapshot();
  // My stars on real people (D-81): the server's list is the truth. Null: an older server, keep what this phone has.
  if (Array.isArray(stars)) {
    for (const id of Object.keys(S.stars)) if (id.startsWith('u-')) delete S.stars[id];
    for (const uid of stars) S.stars[idFor(uid)] = true;
  }
  const was = Object.fromEntries(ids().map((id) => [id, S.people[id]]));
  const peers = {}, listed = [], sent = [], admirers = [], waiting = [];
  for (const row of found) {
    const rec = peerFrom({ uid: row.id, handle: row.handle, gender: row.gender, card: row.card, lights: row.lights });
    peers[rec.id] = rec;
    if (row.interested) { sent.push(rec.id); if (S.people[rec.id] !== 'mutual') S.people[rec.id] = 'sent'; }
    else { listed.push(rec.id); if (S.people[rec.id] === 'sent') delete S.people[rec.id]; }
    if (row.admires === true && !row.interested) admirers.push(rec.id);   // interested in me, not yet answered (D-65)
    if (row.admires === true && row.interested) waiting.push(rec.id);     // mutual, waiting for the lessons (D-102)
  }
  const newlyMutual = [];
  for (const row of paths) {
    const rec = peerFrom({ uid: row.peer_id, handle: row.peer_handle, gender: row.peer_gender, card: row.peer_card, pathId: row.path_id });
    peers[rec.id] = rec;
    const closed = row.status === 'closed';
    if (closed && row.closed_by_me) S.people[rec.id] = 'ended';
    else if (!(closed && S.people[rec.id] === 'ended')) {
      if (S.people[rec.id] !== 'mutual' && was[rec.id] === 'sent') newlyMutual.push(rec.id);
      S.people[rec.id] = 'mutual';
      P.mirror(rec.id, { closed, closedByMe: !!row.closed_by_me, pathId: row.path_id });
    }
  }
  forgetVanished(paths);
  // a person who is nowhere any more (turned invisible, never answered) is forgotten, unless I passed or stepped back
  for (const id of Object.keys(S.people)) if (P.isLive(id) && !peers[id] && S.people[id] !== 'ended' && S.people[id] !== 'passed') delete S.people[id];
  S.live.peers = peers; S.live.listed = listed; S.live.sent = sent; S.live.admirers = admirers; S.live.waiting = waiting; S.live.at = Date.now();
  save();
  return { changed: snapshot() !== before, newlyMutual };
}

// Star a person (D-81): kept for me only, the other person is never told. Real people: on the server too.
export async function star(p, on) {
  if (p?.live) await Srv.starPerson(p.uid, on);
  if (on) S.stars[p.id] = true; else delete S.stars[p.id];
  save();
}

export async function setVisible(on) {
  await Srv.setVisible(on);
  S.live.visible = !!on;
  if (!on) { S.live.listed = []; S.live.sent = []; for (const id of ids()) if (S.people[id] === 'sent') delete S.people[id]; }
  save();
  if (on) await refresh({ force: true });
}
// On sign-in or start-up: learn from the server whether I am visible (it is the one who knows).
export async function learnVisibility() {
  if (!active()) return;
  const row = await Srv.pullProfile();
  if (row && !!row.visible !== !!S.live.visible) { S.live.visible = !!row.visible; save(); }
}

export async function interest(p) {
  const r = await Srv.expressInterest(p.uid);
  await refresh({ force: true });
  return r || { mutual: false };
}
export async function withdraw(p) {
  await Srv.withdrawInterest(p.uid);
  delete S.people[p.id];
  save();
  await refresh({ force: true });
}

// ───────────── one shared path ─────────────
const running = {}, lastPath = {};
// Bring one path up to date: the seven lights (mine, theirs once both are sealed), where it stands, and my own
// wali's answer. Resolves true when something changed.
// An introduction the server no longer has (0.9.2): the other person deleted their account, so everything
// shared with them went too. Forget it here as well, so no Chat tab or path points at nothing.
export function forgetVanished(paths) {
  const still = new Set((paths || []).map((row) => row.path_id));
  for (const [id, st] of Object.entries(S.shared || {})) {
    if (!P.isLive(id) || !st?.pathId || still.has(st.pathId)) continue;
    delete S.shared[id]; delete S.people[id];
  }
}

export function syncPath(id, { force = false } = {}) {
  const p = S.live.peers[id];
  if (!active() || !p?.pathId) return Promise.resolve(false);
  if (running[id]) return running[id];
  if (!force && Date.now() - (lastPath[id] || 0) < 2500) return Promise.resolve(false);
  running[id] = (async () => {
    try {
      const before = JSON.stringify(S.shared[id]);
      const [lights, state, req, conv] = await Promise.all([Srv.pathLights(p.pathId), Srv.pathState(p.pathId), Srv.myRequest(p.pathId).catch(() => null),
        Srv.conversationState(p.pathId).catch(() => null)]); // no conversation yet (or step 6 not run): the path still works
      lastPath[id] = Date.now();
      const answers = {}, peerAnswers = {}, peerSealed = {};
      for (const row of lights) {
        if (!SECTIONS.some((s) => s.id === row.light)) continue;
        if (row.mine) answers[row.light] = { text: row.mine, at: Date.parse(row.mine_at) || 0 };
        if (row.theirs_sealed) peerSealed[row.light] = true;
        if (row.theirs != null) peerAnswers[row.light] = { text: row.theirs, at: Date.parse(row.theirs_at) || 0 };
      }
      const patch = {
        answers, peerAnswers, peerSealed, pathId: p.pathId,
        further: state.my_further ?? null, peerFurther: state.peer_further ?? null,
        closed: state.status === 'closed', closedByMe: !!state.closed_by_me,
        peerWali: state.peer_wali ?? null,
        conv: convFrom(conv),
      };
      if (patch.conv?.state === 'open') S.live.visible = false; // exclusive mode: the server took us both out of Explore
      // my wali: the server's request is what they answered; "no wali" is my own declaration on this path
      const mine = P.path(id).waliStatus;
      if (state.my_waiver) patch.waliStatus = 'none';
      else if (mine === 'none') patch.waliStatus = null;
      else if (req && mine) patch.waliStatus = req.status; // pending | approved | declined
      P.mirror(id, patch);
      if (state.status === 'closed' && state.closed_by_me) S.people[id] = 'ended';
      return JSON.stringify(S.shared[id]) !== before;
    } finally { delete running[id]; }
  })();
  return running[id];
}

export async function seal(p, sectionId, text) {
  await Srv.sealLight(p.pathId, sectionId, text);
  await syncPath(p.id, { force: true });
}
export async function sayFurther(p) {
  await Srv.chooseFurther(p.pathId, true);
  await syncPath(p.id, { force: true });
}
// Stepping back (or saying no). The other person is told it has come to rest, never why.
export async function stepBack(p) {
  await Srv.endPath(p.pathId);
}

// ───────────── private chat: this account's key (0.9.7, D-87) ─────────────
// Made on this phone the first time it is needed, kept only in the account's locked box (and its locked copy on the
// server). The public half is sent to the server. Resolves the key pair, or null where private chat cannot work
// (no locked box, no WebCrypto, or a server without step 19: then the chat works as before).
let keyTask = null, keyChecked = '';
export function ensureChatKey() {
  if (!Srv.signedIn() || !hasVault() || !E.canSeal()) return Promise.resolve(null);
  const uid = S.session?.uid || '';
  if (E.isKeys(S.chatKey) && keyChecked === uid + S.chatKey.pub) return Promise.resolve(S.chatKey);
  if (keyTask) return keyTask;
  keyTask = (async () => {
    try {
      let k = E.isKeys(S.chatKey) ? S.chatKey : null, made = false;
      if (!k) { k = await E.makeKeys(); made = true; }
      try { await Srv.setChatKey(k.pub, false); }
      catch (e) {
        if (e?.kind === 'missing') return null;
        if (!/different security key/i.test(e?.message || '')) throw e;
        // The server has another key for this account. If this phone has none of its own, the old one is lost (a
        // forgotten password): replace it openly, and the other person is told. If this phone has its own, another
        // phone made a newer one: this phone keeps quiet, so the two do not take turns replacing each other.
        if (!made) { S.chatKey = { ...k, stale: true }; save(); throw Object.assign(new Error('This phone’s chat key is out of date. Sign out of this phone and sign in again to bring the current one.'), { kind: 'stale' }); }
        await Srv.setChatKey(k.pub, true);
      }
      if (made || S.chatKey?.stale) { S.chatKey = k; save(); backupNow({ force: true }); }
      keyChecked = uid + k.pub;
      return k;
    } finally { keyTask = null; }
  })();
  return keyTask;
}
const peerKeyFrom = (x) => (x && typeof x === 'object' && /^[A-Za-z0-9_-]{80,100}$/.test(x.pub || '') ? { pub: x.pub, changes: Number(x.changes) || 0 } : null);
// The other person's key for this conversation. The first one seen is remembered on this phone; if it changes later,
// the path is marked (keyChangedAt) and the chat says "Their security key changed".
async function peerKey(p) {
  let got;
  try { got = peerKeyFrom(await Srv.chatPeerKey(p.pathId)); } catch (e) { if (e?.kind === 'missing') return null; throw e; }
  const st = P.path(p.id);
  if (got && st.peerKey?.pub && st.peerKey.pub !== got.pub) P.mirror(p.id, { peerKey: got, keyChangedAt: Date.now() });
  else if (got && st.peerKey?.pub !== got.pub) P.mirror(p.id, { peerKey: got });
  return got;
}
async function convKeyFor(p) {
  const mine = await ensureChatKey();
  if (!mine) return null;
  const theirs = await peerKey(p);
  if (!theirs) return { mine, conv: null };
  return { mine, conv: await E.conversationKey(mine, theirs.pub, p.pathId) };
}
// A locked message from the server -> its text, or a note in its place. Never throws.
const OLD_KEY = 'This message was locked with an earlier key and cannot be opened on this phone.';
const BROKEN = 'This message could not be opened.';
async function openRow(m, keys, p) {
  if (m.sealed !== true || m.deleted === true) return m;
  if (!keys?.conv) return { ...m, body: OLD_KEY, locked: true };
  try {
    const got = await E.openMessage(keys.conv, m.body, m.mine === true ? S.session.uid : p.uid);
    return got.old ? { ...m, body: OLD_KEY, locked: true } : { ...m, body: got.text, fk: got.fk };
  } catch { return { ...m, body: BROKEN, locked: true }; }
}

// ───────────── the conversation (0.8) ─────────────
// The server decides when it opens, who may read it, and when it ends. Here its answers are copied into the path:
// `conv` (where it stands) and `lchat` (the messages, kept on this phone, encrypted with everything else).
const TOPIC_IDS = SECTIONS.map((s) => s.id);
const topicList = (v) => (Array.isArray(v) ? v.filter((t) => TOPIC_IDS.includes(t)) : []);
export function convFrom(c) {
  if (!c || typeof c !== 'object' || typeof c.state !== 'string') return null;
  return {
    state: ['waiting', 'ready', 'paused', 'open', 'ended', 'closed'].includes(c.state) ? c.state : 'waiting',
    lastId: Number(c.last_id) || 0, endedByMe: !!c.ended_by_me, endReason: typeof c.end_reason === 'string' ? c.end_reason : null,
    myTopics: topicList(c.my_topics), peerTopics: topicList(c.peer_topics),
  };
}
// One message from the server -> what the chat screen shows. Another person's words are text only.
// A deleted message keeps its place but has no text; `replyTo` is the id of the message it answers.
export const messageFrom = (m) => {
  const deleted = m.deleted === true;
  return { id: Number(m.id) || 0, mine: m.mine === true, text: deleted ? '' : para(m.body, 2000), topic: !deleted && TOPIC_IDS.includes(m.topic) ? m.topic : null,
    replyTo: Number(m.reply_to) > 0 ? Number(m.reply_to) : null, deleted, at: Date.parse(m.created_at) || Date.now(),
    ...(m.locked === true ? { locked: true } : {}), ...(typeof m.fk === 'string' && !deleted ? { fk: m.fk } : {}) };
};
// Mark the messages the server says were deleted. Returns the new list, or null when nothing changed.
export function applyDeleted(list, ids) {
  const gone = new Set((Array.isArray(ids) ? ids : []).map(Number).filter((n) => n > 0));
  if (!gone.size || !Array.isArray(list)) return null;
  let changed = false;
  const out = list.map((m) => (gone.has(m.id) && !m.deleted ? ((changed = true), { ...m, text: '', topic: null, deleted: true }) : m));
  return changed ? out : null;
}
// "Take this forward to our families?" (D-58): my own answer, whether both said yes, and whether I may answer yet.
export const familyFrom = (f) => (f && typeof f === 'object'
  ? { mine: f.mine === true, both: f.both === true, ready: f.ready === true, at: Date.parse(f.at) || null } : null);
// Whether I have shared a copy of this conversation with my own wali (D-59), and when.
export const receiptFrom = (r) => (r && typeof r === 'object' && Date.parse(r.shared_at) ? { at: Date.parse(r.shared_at) } : null);
// Messages after `after`, and every deleted id. Falls back to the 0.8 call if script 05 has not been run yet.
async function fetchChat(pathId, after) {
  try { const r = await Srv.chatSince(pathId, after); return { rows: r.messages || [], deleted: r.deleted || [], family: familyFrom(r.family), receipt: receiptFrom(r.receipt) }; }
  catch (e) { if (e?.kind !== 'missing') throw e; return { rows: await Srv.messagesSince(pathId, after), deleted: [], family: null, receipt: null }; }
}

const pulling = {}, numbersAt = {};
// Bring the conversation up to date: where it stands, and any messages newer than the last one on this phone.
// Resolves { changed, fromThem } (fromThem = how many new messages the other person wrote).
export function pullChat(p) {
  if (!active() || !p?.pathId) return Promise.resolve({ changed: false, fromThem: 0 });
  if (pulling[p.id]) return pulling[p.id];
  pulling[p.id] = (async () => {
    try {
      const st = P.path(p.id), after = st.lastMsgId || 0;
      const [conv, got] = await Promise.all([Srv.conversationState(p.pathId), fetchChat(p.pathId, after)]);
      const keys = got.rows.some((m) => m.sealed === true) ? await convKeyFor(p).catch(() => null) : null;
      const rows = [];
      for (const m of got.rows) rows.push(await openRow(m, keys, p));
      const fresh = rows.map(messageFrom).filter((m) => m.id > after && (m.text || m.deleted));
      const c = convFrom(conv);
      const patch = { conv: c, family: got.family, receipt: got.receipt };
      if (st.readId == null) patch.readId = after;   // before 0.8.8 nothing was counted: what was already here counts as read
      const marked = applyDeleted(st.lchat, got.deleted);
      if (fresh.length || marked) patch.lchat = [...(marked || st.lchat || []), ...fresh].slice(-2000);
      if (fresh.length) patch.lastMsgId = fresh[fresh.length - 1].id;
      if (c && (c.state === 'ended' || c.state === 'closed')) { patch.closed = true; patch.closedByMe = c.endedByMe; }
      if (c && (c.state === 'ended' || c.state === 'closed') && !st.parting) {
        const w = await Srv.parting(p.pathId).catch(() => null);
        patch.parting = partingFrom(w);
      }
      // after the families met: how the rishta went (D-111, step 33)
      if (got.family?.both || st.family?.both) {
        const r = rishtaFrom(await Srv.rishtaOutcome(p.pathId).catch(() => null));
        if (r) patch.rishta = r;
        if (!st.numbers || Date.now() - (numbersAt[p.id] || 0) > 15000) {   // the chat asks every five seconds; this can wait
          numbersAt[p.id] = Date.now();
          const n = await readNumbers(p).catch(() => null);
          if (n) patch.numbers = n;
        }
      }
      if (c && (c.state === 'ended' || c.state === 'closed')) patch.numbers = null;   // the server deleted them; so does this phone
      const before = JSON.stringify([st.conv, st.lastMsgId, st.family, st.rishta, st.numbers ?? null]);
      P.mirror(p.id, patch);
      if (patch.rishta?.state === 'married') becomeMarried();
      if (c?.state === 'open') S.live.visible = false;
      if (c?.state === 'ended' && c.endedByMe) S.people[p.id] = 'ended';
      save();
      return { changed: !!fresh.length || !!marked || JSON.stringify([patch.conv, patch.lastMsgId ?? st.lastMsgId, patch.family, patch.rishta ?? st.rishta, (patch.numbers === undefined ? st.numbers : patch.numbers) ?? null]) !== before, fromThem: fresh.filter((m) => !m.mine).length };
    } finally { delete pulling[p.id]; }
  })();
  return pulling[p.id];
}
// Open it, for both. From here both are out of Explore and other introductions pause, until it ends.
export async function startChat(p) {
  const c = convFrom(await Srv.startConversation(p.pathId));
  P.mirror(p.id, { conv: c });
  S.live.visible = false; S.live.listed = []; S.live.sent = [];
  save();
  return c;
}
// The text is locked on this phone (D-87). On a server without step 19 it goes as before.
export async function sendChat(p, text, topic, replyTo) {
  const keys = await convKeyFor(p);
  if (keys) {
    if (!keys.conv) throw new Error(`${p.handle || 'The other person'} needs to open the updated Sukoon once before you can write. Your message was not sent.`);
    const s = await E.sealMessage(keys.conv, text, S.session.uid);
    await Srv.sendSealed(p.pathId, s.body, s.frank, topic, replyTo);
    return pullChat(p);
  }
  try { await Srv.sendChat(p.pathId, text, topic, replyTo); }
  catch (e) { if (e?.kind !== 'missing' || replyTo) throw e; await Srv.sendMessage(p.pathId, text, topic); }
  return pullChat(p);
}
// Delete one of my own messages for both of us. There is no "delete for me only" (D-57).
export async function deleteMessage(p, msgId) {
  await Srv.deleteMessage(msgId);
  const marked = applyDeleted(P.path(p.id).lchat, [msgId]);
  if (marked) { P.mirror(p.id, { lchat: marked }); save(); }
  return pullChat(p).catch(() => ({ changed: true, fromThem: 0 }));
}
// The copy for my wali (D-59) is locked on this phone for my wali's key: what this phone has, up to now, without
// deleted messages. It does not follow the conversation by itself; sharing again brings it up to date.
export async function shareReceipt(p) {
  const r = await shareSealed(p).catch(async (e) => { if (e?.kind !== 'missing') throw e; return Srv.shareReceipt(p.pathId); });
  P.mirror(p.id, { receipt: receiptFrom(r) || { at: Date.now() } }); save();
}
async function shareSealed(p) {
  const mine = await ensureChatKey();
  if (!mine) throw Object.assign(new Error('old server'), { kind: 'missing' });
  const w = await Srv.myWaliKey();
  if (!w?.pub) throw new Error('Your wali needs to open the updated Sukoon once before you can share.');
  await pullChat(p).catch(() => {});
  const all = P.path(p.id).lchat || [];
  const lines = all.filter((m) => !m.deleted && !m.locked && m.text).slice(-1500).map((m) => ({ id: m.id, mine: m.mine, text: m.text, at: m.at }));
  const upto = all.length ? all[all.length - 1].id : 0;
  if (!lines.length || !upto) throw new Error('There are no messages to share yet.');
  return Srv.shareSealedCopy(p.pathId, await E.sealFor(w.pub, { v: 1, lines }), upto);
}
export async function unshareReceipt(p) {
  await Srv.unshareReceipt(p.pathId);
  P.mirror(p.id, { receipt: null }); save();
}
// For a wali: each copy shared with them, as lines of text. `mine` = written by the person they stand beside.
// For a wali: the copies shared with me, opened on this phone. Older servers send them readable (my_receipts).
export async function wardCopies() {
  let boxes;
  try { boxes = await Srv.mySealedCopies(); } catch (e) { if (e?.kind !== 'missing') throw e; return Srv.myReceipts(); }
  const mine = await ensureChatKey().catch(() => null);
  const out = [];
  for (const c of Array.isArray(boxes) ? boxes : []) {
    const gone = new Set((Array.isArray(c?.deleted) ? c.deleted : []).map(Number));
    let lines = [], unreadable = false;
    try { lines = (await E.openFor(mine, c.box)).lines || []; } catch { unreadable = true; }
    out.push({ link_id: c?.link_id, shared_at: c?.shared_at, unreadable,
      lines: (Array.isArray(lines) ? lines : []).filter((l) => !gone.has(Number(l?.id))).map((l) => ({ mine: l?.mine === true, body: l?.text, at: l?.at ? new Date(l.at).toISOString() : null })) });
  }
  return out;
}
export const receiptLinesFrom = (lines) => (Array.isArray(lines) ? lines : []).slice(0, 2000)
  .map((l) => ({ mine: l?.mine === true, text: para(l?.body, 2000), at: Date.parse(l?.at) || null })).filter((l) => l.text);
export async function chooseFamily(p, yes) {
  const f = familyFrom(await Srv.chooseFamily(p.pathId, yes));
  P.mirror(p.id, { family: f }); save();
  return f;
}
// ───────────── one family number each (0.19.0, D-116) ─────────────
// After both chose their families, each may give ONE number and say whose it is. It is locked on this phone with the
// key of the conversation, like a message (D-87). The server shows the other's only once both are there, and deletes
// both when the conversation ends.
export const NUMBER_OWNERS = ['Father', 'Mother', 'Brother', 'Sister', 'Uncle', 'Aunt', 'Grandparent', 'Another elder', 'My own number'];
// '0300 123-4567' -> '03001234567'; '0092…' -> '+92…'. Null when it is not a phone number.
export function cleanNumber(v) {
  const n = String(v ?? '').replace(/[\s().-]/g, '').replace(/^00/, '+');
  return /^\+?\d{10,15}$/.test(n) ? n : null;
}
// What was inside the box. It was written by the other person's phone, so nothing in it is trusted.
export function numberFrom(text) {
  let x; try { x = JSON.parse(text); } catch { return null; }
  const number = cleanNumber(x?.number);
  return number && NUMBER_OWNERS.includes(x.who) ? { number, who: x.who } : null;
}
async function readNumbers(p) {
  const r = await Srv.familyNumber(p.pathId);
  return r && openNumbers(p, r);
}
async function openNumbers(p, r) {
  if (r?.state !== 'open') return null;
  const keys = r.mine || r.theirs ? await convKeyFor(p) : null;
  // { unreadable: true }: locked with a key one of the two phones no longer has. Writing it again mends it.
  const open = async (box, by) => {
    if (typeof box !== 'string') return null;
    try { const got = await E.openMessage(keys.conv, box, by); return (!got.old && numberFrom(got.text)) || { unreadable: true }; } catch { return { unreadable: true }; }
  };
  return { mine: await open(r.mine, S.session.uid), theirs: await open(r.theirs, p.uid), peerGiven: r.peer_given === true };
}
// Give or correct mine ({ number, who }), or take it back (null).
export async function giveNumber(p, value) {
  let box = null;
  if (value) {
    const keys = await convKeyFor(p);
    if (!keys?.conv) throw new Error(`Your number could not be locked. ${p.handle} needs to open the updated Sukoon once first. Nothing was sent.`);
    box = (await E.sealMessage(keys.conv, JSON.stringify({ number: value.number, who: value.who }), S.session.uid)).body;
  }
  const n = await openNumbers(p, await Srv.giveFamilyNumber(p.pathId, box));
  P.mirror(p.id, { numbers: n }); save();
  return n;
}
// ───────────── how the rishta went (0.16.0, D-111) ─────────────
// After both took it to their families, each can tell Sukoon: married (both must say it), still talking, or it did
// not work out (one is enough; the reason is optional and only counted for the admins). The server decides; here
// its answer is copied into the path as `rishta`.
export const RISHTA_REASONS = [
  ['families', 'Our families could not agree'],
  ['differences', 'We found differences we could not bridge'],
  ['changed_mind', 'One of us changed their mind'],
  ['other', 'Something else'],
];
export function rishtaFrom(r) {
  if (!r || typeof r !== 'object' || !['open', 'married', 'ended'].includes(r.state)) return null;
  return { state: r.state, due: r.due === true, mine: ['waiting', 'married', 'ended'].includes(r.mine) ? r.mine : null,
    peerMarried: r.peer_married === true, askFrom: Date.parse(r.ask_from) || null, at: Date.parse(r.at) || null };
}
export async function tellRishta(p, answer, reason) {
  const r = rishtaFrom(await Srv.tellRishta(p.pathId, answer, reason));
  if (r) P.mirror(p.id, { rishta: r });
  save();
  await pullChat(p).catch(() => {});
  if (r?.state === 'ended') { S.people[p.id] = 'ended'; save(); }
  return r;
}
// Both said "we are married": the server made them learners on the married path. This phone follows.
// Returns true when it changed something (the first time only).
export function becomeMarried() {
  if (S.role !== 'seeker') return false;
  S.role = 'learner'; S.track = 'married';
  S.live.visible = false; S.live.listed = []; S.live.sent = [];
  for (const st of Object.values(S.shared || {})) if (st?.numbers) st.numbers = null;
  S.flags.marriedAt = S.flags.marriedAt || Date.now();
  save();
  return true;
}
// Checked with the notices: a path that reached the families and has no outcome yet. If the other person's "yes,
// we are married" completed it while this phone was away, this phone follows. Resolves the paths now due to ask.
export async function checkRishta() {
  if (!active()) return { married: false, due: [] };
  const due = [];
  for (const [id, st] of Object.entries(S.shared || {})) {
    if (!id.startsWith('u-') || !st?.family?.both || ['married', 'ended'].includes(st.rishta?.state)) continue;
    if (!st.pathId) continue;
    const r = rishtaFrom(await Srv.rishtaOutcome(st.pathId).catch(() => null));
    if (!r) continue;
    P.mirror(id, { rishta: r });
    if (r.state === 'married') { save(); return { married: becomeMarried(), due: [] }; }
    if (r.due) due.push(id);
  }
  save();
  return { married: false, due };
}
export async function markTopic(p, topic, done) {
  const c = convFrom(await Srv.markTopic(p.pathId, topic, done));
  if (c) P.mirror(p.id, { conv: c });
  return c;
}
// ───────────── the messenger tab (0.8.8, D-73) ─────────────
// In exclusive mode there is at most one open conversation. Its id, or null.
export function openChatId() {
  if (!active()) return null;
  for (const [id, st] of Object.entries(S.shared || {})) if (id.startsWith('u-') && st?.conv?.state === 'open') return id;
  return null;
}
// Messages from the other person that arrived after I last looked at the chat.
export function unreadCount(id) {
  const st = S.shared[id];
  if (!st || !Array.isArray(st.lchat)) return 0;
  const seen = Number(st.readId) || 0;
  return st.lchat.filter((m) => !m.mine && !m.deleted && m.id > seen).length;
}
export function markRead(id) {
  const st = S.shared[id], last = st?.lchat?.length ? st.lchat[st.lchat.length - 1].id : 0;
  if (st && last > (Number(st.readId) || 0)) P.mirror(id, { readId: last });
}

// The words someone left when they ended a conversation (0.8.5): the writer sees theirs; the other only if shared.
export function partingFrom(w) {
  if (!w || typeof w !== 'object') return { reason: null, mine: false, shared: false };
  return { reason: typeof w.reason === 'string' ? w.reason.slice(0, 400) : null, mine: w.mine === true, shared: w.shared === true };
}
// Ending, or blocking, closes the path too. The other person is told that it has ended, and the reason only if shared.
export async function endChat(p, reason, share) {
  await Srv.endConversationKindly(p.pathId, reason, share);
  await pullChat(p).catch(() => {});
  S.people[p.id] = 'ended'; save();
}
// Without a shared path (someone in Explore, 0.18.0, D-115) the server is told who the person is, not which path.
export async function block(p) {
  if (p.pathId) { await Srv.blockPerson(p.pathId); await pullChat(p).catch(() => {}); } else await Srv.blockProfile(p.uid);
  S.people[p.id] = 'ended'; save();
}
export const report = (p, category, note) => (p.pathId ? Srv.reportPerson(p.pathId, category, note) : Srv.reportCard(p.uid, category, note));
// The messages on this phone that a report can share (D-91): readable, not deleted, oldest first.
export const reportable = (p) => (P.path(p.id).lchat || []).filter((m) => m.id > 0 && !m.deleted && !m.locked && m.text);
// A report with chosen messages. The server proves each one against the fingerprint it kept when it was sent.
// Resolves { shared: true }, or { shared: false } when the server does not know step 23 yet (then the report goes
// without the messages, as before).
export async function reportWith(p, category, note, msgs) {
  if (!msgs?.length) { await report(p, category, note); return { shared: false }; }
  try {
    await Srv.reportWithMessages(p.pathId, category, note, msgs.map((m) => ({ id: m.id, text: m.text, ...(m.fk ? { fk: m.fk } : {}) })));
    return { shared: true };
  } catch (e) {
    if (e?.kind !== 'missing') throw e;
    await report(p, category, note);
    return { shared: false };
  }
}

// ───────────── a wali, or none ─────────────
// "Ask again" after a no: withdraw the old request so the wali is asked afresh.
export async function askAgain(p) {
  await Srv.withdrawRequest(p.pathId);
  P.inviteWali(p.id);
}
// Going on without a wali: the reason goes to the service's admin (and stays readable by me), the pledge was given
// in the sheet; the other side learns THAT, never why.
export async function proceedWithoutWali(p) {
  if (!S.noWali) throw new Error('Give your reason and your word first.');
  await Srv.declareNoWali(S.noWali.category, S.noWali.reason);
  await Srv.proceedWithoutWali(p.pathId);
  P.proceedWithoutWali(p.id);
  await syncPath(p.id, { force: true });
}
export async function takeBackNoWali() {
  if (active()) await Srv.withdrawNoWali();
}
// when the declaration is first made (from Me, with no path yet) the server's copy waits until it is needed
