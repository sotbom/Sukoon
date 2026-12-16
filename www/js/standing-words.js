// The words and the countdown for the full-screen warning and suspension (0.10.2, D-92).
// Plain functions with no screen and no server, so the unit tests can check them.

// Milliseconds -> whole days, hours, minutes and seconds (never below zero).
export function parts(ms) {
  const s = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

const unit = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`;

// "2 days and 4 hours", "3 hours and 10 minutes", "5 minutes", "less than a minute".
export function timeLeft(ms) {
  const { d, h, m } = parts(ms);
  if (d > 0) return h ? `${unit(d, 'day')} and ${unit(h, 'hour')}` : unit(d, 'day');
  if (h > 0) return m ? `${unit(h, 'hour')} and ${unit(m, 'minute')}` : unit(h, 'hour');
  if (m > 0) return unit(m, 'minute');
  return 'less than a minute';
}

export const dayText = (ts) => new Date(ts).toLocaleDateString([], { weekday: 'long', day: 'numeric', month: 'long' });
export const whenText = (ts) => new Date(ts).toLocaleString([], { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' });

// What the server's my_standing() says, made safe: { suspended, since, until, deletedAfter } with times in ms.
export function standingFrom(x, now = Date.now()) {
  if (!x || typeof x !== 'object' || x.suspended !== true) return { suspended: false };
  const since = Date.parse(x.since) || now;
  const until = x.until ? Date.parse(x.until) || null : null;
  const deletedAfter = !until && x.deleted_after ? Date.parse(x.deleted_after) || null : null;
  if (until && until <= now) return { suspended: false };   // the days are over, even before the server tidies up
  return { suspended: true, since, until, deletedAfter, appeal: SIDE.has(x.appeal) ? x.appeal : null };
}

// ───────────── your side (0.11.0, D-96) ─────────────
const SIDE = new Set(['sent', 'answered']);
export const SIDE_MAX = 2000;   // characters in a reply, as the database allows
export const TAG_MAX = 30;      // tagged messages in one reply

// One row of my_warnings(), made safe. A note (an answer to my side, a photo removed) is not a warning and takes no reply.
export function warningFrom(w) {
  if (!w || typeof w !== 'object' || typeof w.id !== 'string') return null;
  const kind = w.kind === 'note' ? 'note' : 'warning';
  const withdrawn = !!w.withdrawn_at;
  const appeal = SIDE.has(w.appeal) ? w.appeal : null;
  return { id: w.id, message: typeof w.message === 'string' ? w.message : '', at: Date.parse(w.created_at) || 0, seen: !!w.seen_at,
    kind, withdrawn, appeal, canReply: kind === 'warning' && !withdrawn && !appeal };
}

// The conversations on this phone whose messages can be tagged: readable, not deleted, oldest first.
// shared: S.shared ({ [personId]: { pathId, lchat } }); nameOf(id) gives the other person's name.
export function taggable(shared, nameOf = () => 'Someone') {
  return Object.entries(shared || {}).map(([id, st]) => ({
    id, pathId: st?.pathId || null, name: nameOf(id) || 'Someone',
    msgs: (Array.isArray(st?.lchat) ? st.lchat : []).filter((m) => m && m.id > 0 && !m.deleted && !m.locked && typeof m.text === 'string' && m.text),
  })).filter((c) => c.pathId && c.msgs.length);
}
// What the server is sent for one tagged message.
export const tagOf = (pathId, m) => ({ path: pathId, id: m.id, text: m.text.slice(0, 2000), at: m.at ? new Date(m.at).toISOString() : null, mine: !!m.mine, ...(m.fk ? { fk: m.fk } : {}) });

// One line for places like Explore: how long Explore and conversations stay closed.
export function pausedLine(st, now = Date.now()) {
  if (!st?.suspended) return '';
  if (st.until) return `Explore and conversations open again in ${timeLeft(st.until - now)}, on ${dayText(st.until)}.`;
  return 'Explore and conversations are closed until the Sukoon team lifts the suspension.';
}
