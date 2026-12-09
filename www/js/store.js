// App state. PROTOTYPE STORAGE: everything lives in this device's localStorage, unencrypted.
// Nothing is sent anywhere. The production plan (blueprint section 11) replaces this with an
// encrypted on-device vault plus a minimal server index; keep all reads/writes behind this file
// so that swap stays contained.

import { LIGHTS, LESSONS, CARDS } from './content/journey.js';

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
  settings: { sound: true, calm: false }, // calm = fewer animations
  taaruf: { done: false, seen: {} },      // the conversation that builds the card
  wali: null,                             // { name, relation, contact }: one wali for every introduction
  noWali: null,                           // { category, reason, at }: declared when a wali is impossible; reason is never shared
  role: null,                             // 'seeker' | 'wali': asked on first opening
  keyAsked: false,                        // the ID-and-password step has been offered once
  account: null,                          // { id, pending, synced }: the account on the server
  waliLink: null,                         // { id, code, status, wali_id }: my invitation to my wali, as the server has it
  session: null,                          // server session tokens (encrypted on the phone with everything else)
  live: { peers: {}, listed: [], sent: [], admirers: [], visible: false, at: 0 }, // real people from the server (live.js); peers are keyed 'u-<id>'
  shared: {},       // candidateId -> the shared path after mutual interest (see shared-path.js)
  reveals: {},      // candidateId -> { promptId, text, at }
  notes: {},        // candidateId -> { chapterId -> { text, done } }
  demo: { unlockAll: false, dayOffset: 0 },
  flags: {},        // one-off UI hints already shown
  push: { on: false },   // notifications while the app is closed (push.js); `token` once registered
  notices: { list: [], seenAt: 0, toasted: {} }, // the Notices list (notices.js); seenAt = when the list was last opened
});

function load(given) {
  try {
    const raw = given ?? localStorage.getItem(KEY);
    if (raw) {
      const old = JSON.parse(raw), defaults = fresh();
      if (!old || typeof old !== 'object' || Array.isArray(old)) return defaults;
      const merged = { ...defaults, ...old, profile: { ...defaults.profile, ...old.profile }, demo: { ...defaults.demo, ...old.demo },
        settings: { ...defaults.settings, ...old.settings }, taaruf: { ...defaults.taaruf, ...old.taaruf } };
      for (const key of ['lessons','answers','share','cards','people','reveals','photoReveals','notes','flags','shared']) {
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
export function resetAll() {
  clearTimeout(saveTimer);
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
  vault?.destroy();
  Object.assign(S, fresh());
}

// ---------- journey progress ----------
export const lessonDone = (id) => !!S.lessons[id];
export const lightLit = (light) => light.lessons.every((l) => lessonDone(l.id));
export const litCount = () => LIGHTS.filter(lightLit).length;
export const currentLesson = () => LESSONS.find((l) => !lessonDone(l.id)) || null;
export function lessonUnlocked(lesson) {
  if (S.demo.unlockAll) return true;
  const i = LESSONS.indexOf(lesson);
  return i === 0 || lessonDone(LESSONS[i - 1].id);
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
export const exploreOpen = () => S.demo.unlockAll || lightLit(LIGHTS[0]);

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
