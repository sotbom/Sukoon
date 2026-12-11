// What a wali's home shows (0.8.7, D-71), worked out from the server's lists without any screen,
// so it can be tested without a browser: what glows in the middle, what goes in Notices, and how many are new.
import { wardLabel } from './content/together.js';

// The pure part, tested without a browser: from the server's lists, what glows and what goes in Notices.
export function waliEvents({ wards = [], reqs = [], news = [], copies = [] }, known = { families: {}, copies: {} }) {
  const label = new Map(wards.map((w) => [w.link_id, wardLabel(w.relation, w.gender)]));
  const whoOf = (id) => label.get(id) || 'The person you stand beside';
  const mine = (x) => label.has(x.link_id);
  const highlights = [], timeline = [];
  for (const r of reqs.filter(mine)) {
    const who = whoOf(r.link_id), at = Date.parse(r.created_at) || 0;
    if (r.status === 'pending') highlights.push({ key: 'r:' + r.id, kind: 'request', who, at, r });
    timeline.push({ key: 'r:' + r.id, kind: 'request', who, at, r });
  }
  for (const n of news.filter((x) => mine(x) && x.kind === 'families')) {
    const key = 'f:' + n.link_id + ':' + n.at, who = whoOf(n.link_id), at = Date.parse(n.at) || 0;
    if (!known.families[key]) highlights.push({ key, kind: 'families', who, at, n });
    timeline.push({ key, kind: 'families', who, at, n });
  }
  let unread = 0;
  for (const c of copies.filter(mine)) {
    const key = 'c:' + c.link_id + ':' + c.shared_at, fresh = !known.copies[key];
    if (fresh) unread++;
    timeline.push({ key, kind: 'copy', who: whoOf(c.link_id), at: Date.parse(c.shared_at) || 0, c, fresh });
  }
  // a request to talk comes first: it waits for an answer; then the newest
  highlights.sort((a, b) => (a.kind === 'request' ? 0 : 1) - (b.kind === 'request' ? 0 : 1) || b.at - a.at);
  timeline.sort((a, b) => b.at - a.at);
  return { highlights, timeline, unread };
}

