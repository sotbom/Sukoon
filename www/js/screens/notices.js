// The inbox (0.22.0, D-120; the Notices list of 0.8.1, D-60). Above: messages from the Sukoon team, with "Give my side".
// Below: what happened, newest first; tapping one goes there. Opened from the tray at the top of Me.
import { h, icon, back, go } from '../dom.js';
import { S, learner } from '../store.js';
import * as Notices from '../notices.js';
import * as Srv from '../server.js';
import { active } from '../live.js';
import { teamMessages } from './side.js';

const ICON = { interest: 'star', mutual: 'star', further: 'next', wali_approved: 'check', families: 'check', message: 'send', review: 'cards' };
const when = (at) => {
  const d = new Date(at), today = new Date(); today.setHours(0, 0, 0, 0);
  return d >= today ? d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : d.toLocaleDateString();
};

// The tray at the top of Me: red with a count while the team has written something not opened yet; a small dot for the rest.
export function inboxButton() {
  const el = h('button', { class: 'icon-btn in-btn', onclick: () => go('#notices') });
  const paint = () => {
    const team = Notices.teamUnread(), rest = learner() ? 0 : Notices.unread();
    el.classList.toggle('red', team > 0);
    el.setAttribute('aria-label', team ? `Inbox, ${team} new from Sukoon` : rest ? `Inbox, ${rest} new` : 'Inbox');
    el.innerHTML = icon('inbox', 24);
    if (team) el.append(h('span', { class: 'in-count', 'aria-hidden': 'true' }, team > 9 ? '9+' : String(team)));
    else if (rest) el.append(h('span', { class: 'in-dot', 'aria-hidden': 'true' }));
  };
  paint();
  return { el, paint };
}

export function NoticesScreen() {
  const body = h('div', { class: 'notice-list', 'aria-live': 'polite' });
  const team = h('div', { class: 'side-list in-team', 'aria-live': 'polite' });
  const calm = (text) => h('p', { class: 'muted small in-calm' }, text);
  const paint = () => {
    const items = Notices.list();
    body.replaceChildren(...(items.length ? items.map((n) => h('button', { class: 'row notice', onclick: () => go(n.href) },
      h('span', { class: 'row-ic', html: icon(ICON[n.kind] || 'star', 18) }),
      h('span', { class: 'row-main' }, h('b', {}, n.text), h('small', {}, when(n.at))),
      h('span', { class: 'row-go', html: icon('next', 18) })))
      : [calm('Nothing new. Interest, replies and your daily review show here.')]));
  };
  const paintTeam = async () => {
    if (!active()) return team.replaceChildren(calm('Nothing yet. If the Sukoon team writes to you, it is here.'));
    let rows, standing;
    try { [rows, standing] = await Promise.all([Srv.myWarnings(), Srv.myStanding().catch(() => null)]); }
    catch (e) { return team.replaceChildren(calm(e.message || 'Could not reach the server.')); }
    const was = S.notices.teamSeenAt ?? Infinity;
    const items = teamMessages(rows, standing, was, paintTeam);
    team.replaceChildren(...(items.length ? items : [calm('Nothing yet. If the Sukoon team writes to you, it is here, and your inbox turns red.')]));
    if (el.isConnected) Notices.markTeamSeen(rows);
  };
  if (!learner()) paint();
  const el = h('section', { class: 'screen notices' },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#me'), html: icon('back') }),
      h('span', { class: 'top-title' }, 'Inbox')),
    h('div', { class: 'scroll' },
      h('h2', { class: 'block-h' }, 'From Sukoon'), team,
      !learner() && [h('h2', { class: 'block-h in-h' }, 'Your news'), h('div', { class: 'rows' }, body),
        h('p', { class: 'fineprint' }, 'A notice never names a person who is interested in you. The name comes only when you are both interested.')]));
  el.onShown = () => {
    paintTeam();
    if (learner()) return;
    Notices.markSeen(); Notices.pull().then(paint).catch(() => {});
  };
  return el;
}
