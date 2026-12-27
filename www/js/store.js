// App state, kept in this device's localStorage. With an ID and password it is encrypted (vault.js), one box
// per account, and a locked copy is kept on the server (backup.js). Without an ID it is stored readable.
// Keep all reads/writes behind this file.

import { LESSONS, CARDS, PATHS } from './content/journey.js';
import { hasVault } from './vault.js';

const KEY = 'sukoon.state.v1';
const DAY = 86400000;

const fresh = () => ({
  v: 1,
  onboarded: false,
  profile: { handle: '', gender: null, age: '', region: '', stage: '', about: '', hopes: '', essentials: '', flexible: '', photoId: '' },
  profileDraft: null, // private editor draft; never part of discoveryData()
  lessons: {},      // lessonId -> { at }
  answers: {},      // preference key -> value (inputs to the discovery card and comparisons)
  share: {},        // preference key -> boolean (would appear on discovery card)
  cards: {},        // cardId -> { box, due }
  journal: [],      // private reflections
  people: {},       // candidateId -> 'sent' | 'mutual' | 'passed' | 'ended'
  photoReveals: {}, // per-prospect demo photo permissions; independent of written answers
  settings: { sound: true, calm: false, sky: 'day' }, // calm = fewer animations
  taaruf: { done: false, seen: {} },      // the conversation that builds the card
  wali: null,                             // { name, relation, contact }: one wali for every introduction
  noWali: null,                           // { category, reason, at }: declared when a wali is impossible; reason is never shared
  role: null,                             // 'seeker' | 'wali' | 'learner': asked on first opening (learner: D-104)
  track: null,                            // a learner's path (D-104): 'single' | 'married'. Kept on this phone only, never sent
  keyAsked: false,                        // the ID-and-password step has been offered once
  account: null,                          // { id, pending, synced }: the account on the server
  waliLink: null,                         // { id, code, status, wali_id }: my invitation to my wali, as the server has it
  session: null,                          // server session tokens (encrypted on the phone with everything else)
  admin: false,                           // the server said this account is an admin (only shows the row; the server checks every action)
  access: null,                           // what the server allows me in Explore, by my lights (D-102, step 27): { counted, browse, appear, answer, express, may_unlock, … }. Null: no server, or an older one
  live: { peers: {}, listed: [], sent: [], admirers: [], visible: false, at: 0 }, // real people from the server (live.js); peers are keyed 'u-<id>'
  shared: {},       // candidateId -> the shared path after mutual interest (see shared-path.js)
  reveals: {},      // candidateId -> { promptId, text, at }
  notes: {},        // candidateId -> { chapterId -> { text, done } }
  demo: { unlockAll: false, dayOffset: 0 },
  flags: {},        // one-off UI hints already shown
  stars: {},        // personId -> true: people starred in Explore (D-81). Private: for real people the server keeps them, and never tells
  push: { on: false },   // notifications while the app is closed (push.js); `token` once registered
  notices: { list: [], seenAt: 0, toasted: {} }, // the Notices list (notices.js); seenAt = when the list was last opened
  waliSeen: {},     // a wali's phone: news already acknowledged and shared conversations already opened (screens/wali.js)
  backup: null,     // { at }: when the locked copy of this state last reached the server (backup.js)
  chatKey: null,    // { priv, pub, at }: this account's key pair for private chat (e2e.js, D-87). Only ever stored locked
});

function load(given) {
  try {
    // While an account's locked box is chosen, its state arrives through adopt(); the readable copy (if any)
    // belongs to using the app without an ID, and is not mixed in.
    const raw = given ?? (hasVault() ? null : localStorage.getItem(KEY));
    if (raw) {
      const old = JSON.parse(raw), defaults = fresh();
      if (!old || typeof old !== 'object' || Array.isArray(old)) return defaults;
      const merged = { ...defaults, ...old, profile: { ...defaults.profile, ...old.profile }, demo: { ...defaults.demo, ...old.demo },
        settings: { ...defaults.settings, ...old.settings }, taaruf: { ...defaults.taaruf, ...old.taaruf } };
      for (const key of ['lessons','answers','share','cards','people','reveals','photoReveals','notes','flags','shared','stars']) {
        if (!merged[key] || typeof merged[key] !== 'object' || Array.isArray(merged[key])) merged[key] = {};
      }
      if (!Array.isArray(merged.journal)) merged.journal=[];
      const nt = merged.notices && typeof merged.notices === 'object' && !Array.isArray(merged.notices) ? merged.notices : {};
      merged.notices = { list: Array.isArray(nt.list) ? nt.list : [], seenAt: Number(nt.seenAt) || 0,
        toasted: nt.toasted && typeof nt.toasted === 'object' && !Array.isArray(nt.toasted) ? nt.toasted : {} };
      const lv = merged.live && typeof merged.live === 'object' && !Array.isArray(merged.live) ? merged.live : {};
      merged.live = { ...defaults.live, ...lv };
      if (!merged.live.peers || typeof merged.live.peers !== 'object' || Array.isArray(merged.live.peers)) merged.live.peers = {};
      for (const k of ['listed', 'sent']) if (!Array.isArray(merged.live[k])) merged.live[k] = [];
      if (!merged.taaruf.seen || typeof merged.taaruf.seen !== 'object') merged.taaruf.seen = {};
      // 0.1/0.2 kept one revealed answer per person under `reveals`; carry it onto the shared path.
      for (const [id, r] of Object.entries(merged.reveals)) {
        const section = { conflict: 'sulh', evening: 'ghar' }[r?.promptId];
        if (!section || !r.text || merged.shared[id]) continue;
        merged.shared[id] = { legacy: { [section]: { text: String(r.text), at: r.at || 0 } } };
      }
      return merged;
    }
  } catch { /* storage unavailable: run in memory */ }
  return fresh();
}

export const S = load();

// When the app is locked with a password (vault.js), nothing readable is ever written: saves go through the
// vault, and while it is still locked nothing is saved at all. The vault is handed in by app.js.
let vault = null;
export function useVault(v) { vault = v; }
// After unlocking: put the decrypted state in place of the empty one.
export function adopt(raw) {
  const next = load(raw);
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, next);
}

let saveTimer;
export function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    flushSave();
  }, 60);
}
export function flushSave() {
  clearTimeout(saveTimer);
  if (vault?.has()) { if (vault.locked()) return false; vault.seal(JSON.stringify(S)); return true; }
  try { localStorage.setItem(KEY, JSON.stringify(S)); return true; }
  catch { if(typeof window !== 'undefined')window.dispatchEvent(new Event('app:storageerror')); return false; }
}
if(typeof window !== 'undefined')window.addEventListener('pagehide', flushSave);
// Erase: the open account's data on this phone, or, without an ID, the readable state. Other accounts stay.
export function resetAll() {
  clearTimeout(saveTimer);
  if (vault?.has()) vault.destroy();
  else { try { localStorage.removeItem(KEY); } catch { /* ignore */ } }
  for (const k of Object.keys(S)) delete S[k];
  Object.assign(S, fresh());
}
// After signing in brought back an account's own copy: what was here without an ID stays for using the app
// without an ID, readable as before (never with a server session in it), or goes if nothing was begun.
export function keepGuest(guest) {
  try {
    const begun = guest?.onboarded || Object.keys(guest?.lessons || {}).length || guest?.journal?.length;
    if (begun) localStorage.setItem(KEY, JSON.stringify({ ...guest, session: null, account: null, chatKey: null }));
    else localStorage.removeItem(KEY);
  } catch { /* ignore */ }
}

// ---------- the two ways to use the app (D-104) ----------
// A learner came only to learn: no Explore, no card, no wali. A married learner follows the married path.
export const learner = () => S.role === 'learner';
export const track = () => (learner() && S.track === 'married' ? 'married' : 'single');
export const myLights = () => PATHS[track()];
export const myLessons = () => myLights().flatMap((l) => l.lessons);
// The number of a light on my own path (Guftagu is the third light on the married path, not the second).
export const lightNo = (light) => myLights().indexOf(light) + 1 || light.n || 1;

// ---------- journey progress ----------
export const lessonDone = (id) => !!S.lessons[id];
// A light that is named but not written yet (`soon`) is never lit.
export const lightLit = (light) => light.lessons.length > 0 && light.lessons.every((l) => lessonDone(l.id));
export const litCount = () => myLights().filter(lightLit).length;
export const currentLesson = () => myLessons().find((l) => !lessonDone(l.id)) || null;
export function lessonUnlocked(lesson) {
  if (unlocked()) return true;
  let all = myLessons(), i = all.indexOf(lesson);
  if (i < 0) { all = LESSONS; i = all.indexOf(lesson); }   // a lesson from the other path, opened by its address
  return i <= 0 || lessonDone(all[i - 1].id);
}
export function completeLesson(lesson) {
  const first = !S.lessons[lesson.id];
  S.lessons[lesson.id] = { at: S.lessons[lesson.id]?.at || Date.now() };
  let added = 0;
  for (const id of lesson.cards || []) {
    if (!S.cards[id]) { S.cards[id] = { box: 0, due: Date.now() }; added++; }
  }
  save();
  return { first, added };
}
// Explore opens step by step with the lights (D-102): look after 1, appear and answer after 3, send interest after 7.
// The server holds the rule (supabase/25_light_steps.sql); these only decide what to show.
// "Unlock everything" is for admins and testers only (the server says who); for anyone else it does nothing.
export const mayUnlock = () => !!S.admin || !!S.access?.may_unlock;
export const unlocked = () => !!S.demo.unlockAll && mayUnlock();
export const exploreLights = () => (learner() ? 0 : Math.max(unlocked() ? 7 : litCount(), Number(S.access?.counted) || 0));   // a learner has no Explore
export const exploreOpen = () => exploreLights() >= 1;
export const canAppear = () => exploreLights() >= 3;
export const canExpress = () => exploreLights() >= 7;

// ---------- answers ----------
export function setAnswer(key, value, { sensitive } = {}) {
  S.answers[key] = value;
  if (!(key in S.share)) S.share[key] = !sensitive; // sensitive answers stay off the card until switched on
  save();
}

// ---------- flashcards (gentle Leitner boxes; nothing is lost by missing a day) ----------
const GAPS = [0, 1, 3, 7, 21]; // days until a card returns, by box
export const myCards = () => CARDS.filter((c) => S.cards[c.id]);
export const dueCards = (now = Date.now()) => myCards().filter((c) => S.cards[c.id].due <= now);
export function gradeCard(id, known) {
  const c = S.cards[id] || (S.cards[id] = { box: 0, due: 0 });
  c.box = known ? Math.min(c.box + 1, GAPS.length - 1) : 0;
  c.due = Date.now() + (known ? GAPS[c.box] * DAY : 0);
  c.seen = (c.seen || 0) + 1;
  save();
}

// ---------- journal ----------
export function upsertReflection(entry) {
  const i = entry.key ? S.journal.findIndex((j) => j.key === entry.key) : -1;
  if (i >= 0) Object.assign(S.journal[i], entry, { edited: Date.now() });
  else S.journal.unshift({ id: 'j' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), at: Date.now(), ...entry });
  save();
}
export const reflectionByKey = (key) => S.journal.find((j) => j.key === key);
export const entryText = (j) => (j.parts ? Object.values(j.parts).filter(Boolean).join('\n\n') : j.text || '');

export const today = () => Math.floor(Date.now() / DAY) + (S.demo.dayOffset || 0);
