// The shared path: everything that happens between two people after mutual interest.
// Two kinds of person share it. A SAMPLE person lives on this device only: sample replies, no server. A REAL person
// (id 'u-…', live.js) lives on the server, which enforces every rule up to "take it further" and the wali's part
// (supabase/03_paths.sql); here the server's answer is copied in (`mirror`) and only decides what the screen shows.
// The rules below are the same for both.
//
//   lights   seven written answers, one light at a time, each sealed before the other is shown
//   further  each person is asked privately whether to go on; a one-sided yes reveals nothing
//   wali     each names a wali; the wali approves on their own device
//   chat     opens only when both walis have approved; closes again if either withdraws
//   decide   after all seven lights are talked through, each is asked privately once more
//   families both said yes: both walis are told, and the families take it from there

import { S, save } from './store.js';
import { SECTIONS, sampleReply, OPENING, GUIDE } from './content/together.js';
import { personById } from './content/people.js';

const blank = () => ({ answers: {}, further: null, peerFurther: null, waliStatus: null, peerWali: null, chat: [], talked: {}, decision: null, peerDecision: null });
// A person from the server (0.7). Their id starts with 'u-'.
export const isLive = (id) => typeof id === 'string' && id.startsWith('u-');
export const path = (id) => ({ ...blank(), ...(S.shared[id] || {}) });
function own(id) { return (S.shared[id] = { ...blank(), ...(S.shared[id] || {}) }); }

export const isMutual = (id) => S.people[id] === 'mutual';
// A light is "lit together" once both are sealed. A sample person has always sealed theirs; a real person may not have yet.
export const litIds = (id) => { const st = path(id); return SECTIONS.filter((s) => st.answers[s.id] && (!isLive(id) || st.peerAnswers?.[s.id])).map((s) => s.id); };
export const allLit = (id) => litIds(id).length === SECTIONS.length;
export const nextSection = (id) => SECTIONS.find((s) => !path(id).answers[s.id]) || null;
export const mySealedCount = (id) => SECTIONS.filter((s) => path(id).answers[s.id]).length;
// What the server said, copied in. Only live.js calls this.
export function mirror(id, data) {
  const o = own(id);
  if ('peerWali' in data && data.peerWali !== o.peerWali) o.peerNoWaliSeen = false; // a changed answer must be acknowledged afresh
  Object.assign(o, data);
  save();
}

// The one photo question at the end of the seven lights (0.13.0, D-102): asked once on this phone.
export function markPhotoAsked(id) { own(id).photoAsked = true; save(); }

// ── 1. seven lights ──
export function commitAnswer(id, sectionId, text) {
  text = String(text || '').trim();
  const next = nextSection(id);
  if (isLive(id)) return false; // a real person's answer is sealed on the server, by live.js
  if (!isMutual(id) || !text || !next || next.id !== sectionId) return false; // in order, never rewritten
  own(id).answers[sectionId] = { text: text.slice(0, 1200), at: Date.now() };
  save();
  return true;
}

// ── 2. take it further? ──
export function chooseFurther(id) {
  if (isLive(id)) return false; // sealed on the server, by live.js
  if (!isMutual(id) || !allLit(id)) return false;
  own(id).further = true;
  save();
  return true;
}
export function simulatePeerFurther(id, yes) {
  if (isLive(id)) return false; // nothing about a real person is simulated
  if (!isMutual(id) || path(id).further !== true) return false; // theirs is only learned after yours
  own(id).peerFurther = !!yes;
  save();
  return true;
}
export const bothFurther = (id) => path(id).further === true && path(id).peerFurther === true;

// ── 3. wali ──
export const BY_CODE = 'invited by code';
export function setWali({ name, relation, contact }) {
  name = String(name || '').trim().slice(0, 60);
  relation = String(relation || '').trim().slice(0, 40);
  contact = String(contact || '').trim().slice(0, 40);
  if (!name || !relation || (contact !== BY_CODE && contact.replace(/\D/g, '').length < 7)) return false;
  const changed = S.wali && (S.wali.contact !== contact || S.wali.name !== name);
  S.wali = { name, relation, contact };
  if (changed) resetWaliApprovals(); // a different person has approved nothing yet
  save();
  return true;
}
// An approval belongs to the person who gave it. Change or remove the wali and every
// conversation that rested on their approval closes until the new wali is asked.
function resetWaliApprovals() {
  for (const st of Object.values(S.shared)) if (st && st.waliStatus && st.waliStatus !== 'none') { st.waliStatus = null; st.transcripts = []; }
}

// ── Without a wali (0.4) ──
// A wali is required. The one exception: a person for whom a wali is impossible, or would sabotage the
// process, may go on alone after giving a reason and making three pledges. The reason is for the person
// and the service's admin only; the other person and their wali are told THAT there is no wali, never why.
export const NO_WALI_REASONS = {
  none: 'I have no wali who can take this part',
  unsafe: 'Involving my family would not be safe for me',
  blocking: 'My family would stop any match, however suitable',
  other: 'Something else',
};
export const NO_WALI_PLEDGES = [
  'I am free and able to marry if this goes well, even without my family’s approval.',
  'If my family objects later, I will face it myself. I will not leave the other person to carry it.',
  'I understand the other person and their wali will be told I am proceeding without a wali, but not why.',
];
export function declareNoWali({ category, reason, pledges }) {
  reason = String(reason || '').trim().slice(0, 500);
  if (!NO_WALI_REASONS[category] || reason.length < 10) return false;
  if (!Array.isArray(pledges) || pledges.length !== NO_WALI_PLEDGES.length || !pledges.every((x) => x === true)) return false;
  S.noWali = { category, reason, at: Date.now() };
  save();
  return true;
}
export function proceedWithoutWali(id) {
  if (!isMutual(id) || !bothFurther(id) || !S.noWali) return false;
  own(id).waliStatus = 'none';
  save();
  return true;
}
// Taking the declaration back closes every conversation that rested on it.
export function withdrawNoWali() {
  S.noWali = null;
  for (const st of Object.values(S.shared)) if (st && st.waliStatus === 'none') st.waliStatus = null;
  save();
}
// What the other side may be shown about me: that there is no wali. Never the reason.
export const noWaliNotice = () => (S.noWali ? { withoutWali: true, since: S.noWali.at } : null);
// The other person is proceeding without a wali: I am told, and must acknowledge it, before any conversation.
export function acknowledgePeerNoWali(id) {
  if (!isMutual(id) || path(id).peerWali !== 'none') return false;
  own(id).peerNoWaliSeen = true;
  save();
  return true;
}
const mineReady = (st) => st.waliStatus === 'approved' || (st.waliStatus === 'none' && !!S.noWali);
const theirsReady = (st) => st.peerWali === 'approved' || (st.peerWali === 'none' && st.peerNoWaliSeen === true);
export function forgetWali() {
  S.wali = null;
  resetWaliApprovals();
  save();
}
export function inviteWali(id) {
  if (!isMutual(id) || !bothFurther(id) || !S.wali) return false;
  own(id).waliStatus = 'pending';
  save();
  return true;
}
// Played on this device in the prototype; in the real service this arrives from the wali's own phone.
export function waliRespond(id, response) {
  const now = path(id).waliStatus;
  if (!isMutual(id) || !now || now === 'none' || !['approved', 'declined'].includes(response)) return false;
  own(id).waliStatus = response;
  save();
  return true;
}
export function simulatePeerWali(id, response) {
  if (isLive(id)) return false;
  if (!isMutual(id) || !bothFurther(id) || !['approved', 'declined', 'none'].includes(response)) return false;
  own(id).peerWali = response;
  if (response !== 'none') own(id).peerNoWaliSeen = false;
  save();
  return true;
}

// ── 4. conversation ──
// A real person's conversation (0.8) is on the server (live.js); no sample chat is ever opened with one.
export const chatOpen = (id) => !isLive(id) && isMutual(id) && bothFurther(id) && mineReady(path(id)) && theirsReady(path(id));

// The wali never reads the conversation. The person may send them a copy of it, whenever they choose.
export function shareTranscript(id) {
  const st = path(id);
  if (!chatOpen(id) || st.waliStatus !== 'approved' || !S.wali) return 0;
  const now = Date.now(), count = st.chat.filter((m) => (m.from === 'me' || m.from === 'them') && m.at <= now).length;
  if (!count) return 0;
  const o = own(id);
  o.transcripts = [...(o.transcripts || []), { at: now, count }];
  o.chat.push({ from: 'sys', text: `You sent this conversation to ${S.wali.name}.`, at: now });
  save();
  return count;
}
// What the wali can read: only what was sent, as it stood at the moment of the latest sending.
export function sharedTranscript(id) {
  const st = path(id), last = (st.transcripts || []).slice(-1)[0];
  if (!last) return null;
  return { at: last.at, messages: st.chat.filter((m) => (m.from === 'me' || m.from === 'them') && m.at <= last.at).slice(0, last.count) };
}
export function openChat(id) {
  if (!chatOpen(id)) return false;
  const st = own(id);
  if (!st.chat.length) {
    const t = Date.now();
    const mine = st.waliStatus === 'none', theirs = st.peerWali === 'none';
    st.chat.push({ from: 'sys', text: mine && theirs ? 'Neither of you has a wali here. Either may step back at any time.' : mine || theirs ? 'One wali approved this conversation. One of you has none.' : 'Both walis approved this conversation.', at: t });
    st.chat.push({ from: 'sys', text: 'A wali cannot read this. Either of you may send yours a copy.', at: t });
    st.chat.push({ from: 'guide', text: GUIDE.chat, at: t + 1 });
    st.chat.push({ from: 'them', text: OPENING, at: t + 1400 });
    save();
  }
  return true;
}
export function sendMessage(id, text) {
  text = String(text || '').trim().slice(0, 2000);
  if (!chatOpen(id) || !text) return 0;
  const st = own(id), now = Date.now();
  st.chat.push({ from: 'me', text, at: now });
  const replies = st.chat.filter((m) => m.from === 'them').length;
  // A sample reply follows by itself only when "Automatic sample responses" is on (Me > Prototype controls).
  const delay = S.demo.auto ? 1500 + Math.min(2600, text.length * 22) : 1;
  if (S.demo.auto) st.chat.push({ from: 'them', text: sampleReply(personById(id), text, replies), at: now + delay, sample: true });
  save();
  return delay;
}
// The manual version: one sample reply to the last thing I wrote, now.
export function simulateReply(id) {
  if (isLive(id) || !chatOpen(id)) return false;
  const st = own(id), last = [...st.chat].reverse().find((m) => m.from === 'me');
  st.chat.push({ from: 'them', text: sampleReply(personById(id), last?.text || '', st.chat.filter((m) => m.from === 'them').length), at: Date.now(), sample: true });
  save();
  return true;
}
export function markTalked(id, sectionId, done) {
  if (!chatOpen(id) || !SECTIONS.some((s) => s.id === sectionId)) return false;
  const st = own(id);
  if (done) st.talked[sectionId] = Date.now(); else delete st.talked[sectionId];
  save();
  return true;
}
// A real conversation: is it open, and which topics have I marked as talked through (the server keeps both).
export const liveChatOpen = (id) => isLive(id) && path(id).conv?.state === 'open';
export const liveTalked = (id, sectionId) => (path(id).conv?.myTopics || []).includes(sectionId);
export const liveTalkedCount = (id) => SECTIONS.filter((s) => liveTalked(id, s.id)).length;
export const talkedCount = (id) => SECTIONS.filter((s) => path(id).talked[s.id]).length;
export const allTalked = (id) => talkedCount(id) === SECTIONS.length;

// ── 5. the question ──
export function decide(id, choice) {
  if (!chatOpen(id) || !allTalked(id) || choice !== 'yes') return false;
  own(id).decision = 'yes';
  save();
  return true;
}
export function simulatePeerDecision(id, yes) {
  if (isLive(id)) return false;
  if (!chatOpen(id) || path(id).decision !== 'yes') return false; // a one-sided yes is never shown to the other
  own(id).peerDecision = yes ? 'yes' : 'no';
  save();
  return true;
}
export const familiesInformed = (id) => chatOpen(id) && path(id).decision === 'yes' && path(id).peerDecision === 'yes';

export function endIntroduction(id) {
  S.people[id] = 'ended';
  delete S.shared[id]; delete S.notes[id]; delete S.reveals[id]; delete S.photoReveals[id];
  save();
}

export function stageOf(id) {
  if (!isMutual(id)) return 'none';
  const st = path(id);
  if (isLive(id) && st.closed) return 'closed'; // either of us stepped back, or said no
  if (!allLit(id)) return isLive(id) && mySealedCount(id) === SECTIONS.length ? 'wait-lights' : 'lights';
  if (st.further !== true) return 'further';
  if (st.peerFurther === null) return 'wait-further';
  if (st.peerFurther === false) return 'closed';
  if (st.waliStatus === 'none' ? !S.noWali : (!S.wali || !st.waliStatus)) return 'wali';
  if (st.waliStatus === 'pending') return 'wali-pending';
  if (st.waliStatus === 'declined') return 'wali-declined';
  if (st.peerWali === 'declined') return 'closed';
  if (st.peerWali === 'none' && !st.peerNoWaliSeen) return 'peer-nowali';
  if (!theirsReady(st)) return 'peer-wali';
  if (isLive(id)) { // the real conversation (0.8): the server says where it stands
    const c = st.conv?.state;
    if (c === 'open') return 'live-chat';
    if (c === 'ready') return 'chat-ready';
    if (c === 'paused') return 'chat-paused';
    return 'chat-soon'; // the server has not agreed yet (or step 6 has not been run)
  }
  if (!allTalked(id)) return 'chat';
  if (st.decision !== 'yes') return 'decision';
  if (st.peerDecision === null) return 'wait-decision';
  if (st.peerDecision === 'no') return 'closed';
  return 'families';
}
export function stageLabel(id) {
  const n = litIds(id).length;
  return {
    lights: n ? `${n} of 7 lights lit together` : 'Ready for the first light, together',
    'wait-lights': 'All seven written. Waiting for them to finish',
    'chat-soon': 'Both agreed. Waiting for the conversation to open',
    'chat-ready': 'Both agreed. The conversation can open',
    'chat-paused': 'Paused while one of you is in another conversation',
    'live-chat': `Conversation open, ${liveTalkedCount(id)} of 7 talked through`,
    further: 'Seven lights lit. A question is waiting.',
    'wait-further': 'Waiting to hear from them',
    wali: 'Time to bring your wali in',
    'wali-pending': 'Waiting for your wali',
    'wali-declined': 'Your wali has not approved yet',
    'peer-wali': 'Waiting for their wali',
    'peer-nowali': 'Something you should know before you talk',
    chat: `Conversation open, ${talkedCount(id)} of 7 talked through`,
    decision: 'All seven talked through. A question is waiting.',
    'wait-decision': 'Waiting to hear from them',
    families: 'Both said yes. Your families have been told.',
    closed: 'This introduction has come to rest',
  }[stageOf(id)] || '';
}
