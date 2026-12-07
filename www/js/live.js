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
import { S, save } from './store.js';
import { SECTIONS } from './content/together.js';
import { TOPICS } from './content/people.js';
import * as P from './shared-path.js';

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
export function peerFrom({ uid, handle, gender, card, pathId = null }) {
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
    handle: line(handle, 40) || 'Someone', g: gender === 'man' ? 'man' : 'woman',
    age: line(c.age, 20), region: line(c.region, 40),
    stage: narr.stage || '', about: narr.about || '', hopes: narr.hopes || '', essentials: narr.essentials || '', flexible: narr.flexible || '',
    said, prefs, langs: prefs.languages || [], topics: prefs.topics || [], family: prefs.family_now || null,
  };
}

// ───────────── Explore ─────────────
let busy = null, lastRefresh = 0;
const ids = () => Object.keys(S.live.peers);
const snapshot = () => JSON.stringify([S.live.peers, S.live.listed, S.live.sent, ids().map((id) => [S.people[id], S.shared[id]])]);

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
      const paths = await Srv.myPaths();
      const found = S.live.visible ? await Srv.discover() : [];
      lastRefresh = Date.now();
      return apply(found, paths);
    } finally { busy = null; }
  })();
  return busy;
}

function apply(found, paths) {
  const before = snapshot();
  const was = Object.fromEntries(ids().map((id) => [id, S.people[id]]));
  const peers = {}, listed = [], sent = [];
  for (const row of found) {
    const rec = peerFrom({ uid: row.id, handle: row.handle, gender: row.gender, card: row.card });
    peers[rec.id] = rec;
    if (row.interested) { sent.push(rec.id); if (S.people[rec.id] !== 'mutual') S.people[rec.id] = 'sent'; }
    else { listed.push(rec.id); if (S.people[rec.id] === 'sent') delete S.people[rec.id]; }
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
  // a person who is nowhere any more (turned invisible, never answered) is forgotten, unless I passed or stepped back
  for (const id of Object.keys(S.people)) if (P.isLive(id) && !peers[id] && S.people[id] !== 'ended' && S.people[id] !== 'passed') delete S.people[id];
  S.live.peers = peers; S.live.listed = listed; S.live.sent = sent; S.live.at = Date.now();
  save();
  return { changed: snapshot() !== before, newlyMutual };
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
export function syncPath(id, { force = false } = {}) {
  const p = S.live.peers[id];
  if (!active() || !p?.pathId) return Promise.resolve(false);
  if (running[id]) return running[id];
  if (!force && Date.now() - (lastPath[id] || 0) < 2500) return Promise.resolve(false);
  running[id] = (async () => {
    try {
      const before = JSON.stringify(S.shared[id]);
      const [lights, state, req] = await Promise.all([Srv.pathLights(p.pathId), Srv.pathState(p.pathId), Srv.myRequest(p.pathId).catch(() => null)]);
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
      };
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
