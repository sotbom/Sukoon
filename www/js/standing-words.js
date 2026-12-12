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
  return { suspended: true, since, until, deletedAfter };
}

// One line for places like Explore: how long Explore and conversations stay closed.
export function pausedLine(st, now = Date.now()) {
  if (!st?.suspended) return '';
  if (st.until) return `Explore and conversations open again in ${timeLeft(st.until - now)}, on ${dayText(st.until)}.`;
  return 'Explore and conversations are closed until the Sukoon team lifts the suspension.';
}
