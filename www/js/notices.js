// NOTICES INSIDE THE APP (0.8.1, D-60).
// The server works out what happened (supabase/05_family_notices.sql, my_notices()); this file turns it into
// plain sentences, adds the daily review notice (made on the phone), and remembers what was already shown.
// Someone's interest never says who (D-54). A name is given only once the two already know each other.
// Notices while the app is closed come later (v0.8.3, D-55).
import * as Srv from './server.js';
import { S, save, dueCards, canExpress, canAppear } from './store.js';
import { active, idFor } from './live.js';

const name = (v) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '') || 'They';
const UID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// One row from the server -> { key, kind, text, href, at }, or null for anything unexpected.
export function noticeFrom(r) {
  if (!r || typeof r !== 'object') return null;
  const at = Date.parse(r.at);
  if (!at) return null;
  const peer = UID.test(r.peer || '') ? r.peer : null, who = name(r.handle);
  const pid = peer && idFor(peer);
  const make = (text, href) => ({ key: `${r.kind}:${peer || ''}:${at}`, kind: r.kind, text, href, at });
  switch (r.kind) {
    // Before all seven lights (D-102): the person is asked to finish the lessons; after light 3 they may answer.
    case 'interest': return make(canExpress() ? 'Someone is interested in you. Look for the one who glows in Explore.'
      : canAppear() ? 'Someone is interested in you. You can see who in Explore and answer. Finish your lessons to meet them.'
        : 'Someone is interested in you. Finish your lessons to answer them.', '#explore');
    case 'waiting': return pid && make(`It is mutual: you and ${who} are both interested. Your shared path opens when you have both finished the seven lights.`, '#person-' + pid);
    case 'mutual': return pid && make(`It is mutual: you and ${who} are both interested.`, '#mutual-' + pid);
    case 'further': return pid && make(`You and ${who} both said yes to taking it further.`, '#mutual-' + pid);
    case 'wali_approved': return pid && make(`Your wali approved your conversation with ${who}.`, '#mutual-' + pid);
    case 'families': return pid && make(`You and ${who} both wish to take this forward to your families.`, '#chat-' + pid);
    case 'message': return pid && make(`${who} sent you a message.`, '#chat-' + pid);
    case 'ended': return pid && make(`${who} has ended your conversation. There are a few words for you.`, '#chat-' + pid);
    default: return null;
  }
}
// The daily review: one notice a day while cards are waiting.
export function reviewNotice(due, now = Date.now()) {
  if (!(due > 0)) return null;
  const d = new Date(now); d.setHours(0, 0, 0, 0);
  return { key: 'review:' + d.toISOString().slice(0, 10), kind: 'review', text: due === 1 ? 'One card is waiting for today’s review.' : `${due} cards are waiting for today’s review.`, href: '#review', at: d.getTime() };
}

const N = () => S.notices;
export const list = () => N().list;
export const unread = () => N().list.filter((n) => n.at > N().seenAt).length;
export function markSeen() { N().seenAt = Date.now(); save(); }

// Messages from the Sukoon team (D-120): the inbox on Me is red until the person has opened it, even when the words
// were already shown on the full screen (standing.js). rows: my_warnings(), as the server gives them.
export const teamUnread = () => N().team || 0;
export function learnTeam(rows) {
  const n = N(), all = (Array.isArray(rows) ? rows : []).map((r) => ({ at: Date.parse(r?.created_at) || 0, seen: !!r?.seen_at })).filter((r) => r.at);
  // the first time on this phone: what was already read before stays quiet
  if (n.teamSeenAt == null) n.teamSeenAt = Math.max(0, ...all.filter((r) => r.seen).map((r) => r.at));
  const team = all.filter((r) => r.at > n.teamSeenAt).length;
  if (team === (n.team || 0)) return;
  n.team = team; save(); window.dispatchEvent(new Event('app:inbox'));
}
export function markTeamSeen(rows) {
  const n = N();
  n.teamSeenAt = Math.max(n.teamSeenAt || 0, ...(rows || []).map((r) => Date.parse(r?.created_at) || 0)); n.team = 0; save();
}

// Bring the list up to date. Resolves the notices not shown before (for a short toast).
// The first time ever, old notices are kept quietly, so nobody gets a burst of toasts.
export async function pull() {
  let rows = [];
  if (active()) {
    try { rows = await Srv.myNotices(); }
    catch (e) { if (e?.kind !== 'missing') throw e; }   // script 05 not run yet: no server notices
  }
  const items = [reviewNotice(dueCards().length), ...rows.map(noticeFrom)].filter(Boolean).sort((a, b) => b.at - a.at).slice(0, 50);
  const first = !N().list.length && !Object.keys(N().toasted).length;
  const fresh = items.filter((n) => !N().toasted[n.key]);
  for (const n of fresh) N().toasted[n.key] = 1;
  const keep = new Set(items.map((n) => n.key));
  for (const k of Object.keys(N().toasted)) if (!keep.has(k)) delete N().toasted[k];
  N().list = items;
  save();
  return first ? [] : fresh;
}
