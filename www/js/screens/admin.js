// The admin console (0.9.8, D-88; first built as the Admin screen in 0.9.1, D-63, D-76). Opened from Me › Admin
// controls; a full screen with its own tabs: Overview (counts and weekly graphs), Cases (reports), People, Admins,
// Log and Pilot (invitations). On a wide screen the tabs move to a side bar. Shown only to accounts the server
// calls admins. The screen only asks and shows: every function in
// supabase/11_admin.sql checks on the server that the caller is an admin, and refuses everyone else.
// Everything people wrote (names, notes, reasons) is shown as text only.
import { h, icon, back, toast, sheet, confirmSheet, haptic } from '../dom.js';
import { S } from '../store.js';
import * as Srv from '../server.js';
import { lightById } from '../content/journey.js';
import { sectionById } from '../content/together.js';

const CATEGORY = { disrespect: 'Disrespect', pressure: 'Pressure', inappropriate: 'Inappropriate', not_genuine: 'Not genuine', safety: 'Safety', other: 'Other',
  not_them: 'Not this person', indecent: 'Indecent or sensitive', off_question: 'Did not answer the question', beyond_question: 'Asked for more than the question' };
// Smart reports (0.11.0, D-96): what a report is about, and the answers to a person's side.
// The copy of a reported card (step 34), as plain lines. The server keeps it as JSON; anything else is shown as it is.
export function cardText(evidence) {
  let x; try { x = JSON.parse(evidence); } catch { return String(evidence); }
  const c = x?.card || {}, list = (v) => (Array.isArray(v) ? v : []);
  return [x?.handle, [c.age, c.region].filter(Boolean).join(', '),
    ...[...list(c.narratives), ...list(c.answers)].map((a) => `${a?.label}: ${a?.text}`)].filter(Boolean).join('\n');
}
const OUTCOME = { kept: 'Kept', withdrawn: 'Warning withdrawn', lifted: 'Suspension lifted' };
const NO_WALI = { none: 'Has no wali', unsafe: 'Not safe to involve family', blocking: 'Family is blocking', other: 'Other' };
const ACTION = { ban: 'Suspended', unban: 'Lifted the suspension of', resolve_report: 'Dealt with a report about', add_admin: 'Made an admin:', purge_suspended: 'Deleted after 30 days suspended:',
  set_role: 'Changed the role of', remove_admin: 'Removed as admin:', propose: 'Proposed, about', approve: 'Approved a proposal about', decline: 'Declined a proposal about',
  warn: 'Warned', suspension_ended: 'The suspension ended for', read_messages: 'Read the shared messages about',
  answer_appeal: 'Answered the side of', remove_photo: 'Removed the picture of' };
const AUTOMATIC = new Set(['purge_suspended', 'suspension_ended']);
// Roles (0.9.9, D-89). The server checks every action; the app only shows the buttons a role may use.
const ROLES = { owner: 'Owner', moderator: 'Independent moderator', dependent: 'Dependent moderator', viewer: 'Viewer' };
const ROLE_NOTE = { owner: 'Everything, and adds, changes or removes admins.', moderator: 'Acts at once: warn, suspend, lift, close cases, invitations.',
  dependent: 'Proposes; an owner or an independent moderator approves.', viewer: 'Looks, never acts.' };
const PROPOSE = { ban: 'Suspend', unban: 'Lift the suspension of', resolve_report: 'Close a case', invite: 'Make an invitation code', warn: 'Warn', suspend: 'Suspend',
  answer_appeal: 'Answer the side of', remove_photo: 'Remove the picture of' };
// Suspensions for some days end by themselves (D-90); "until lifted" is the 0.9 kind, deleted after 30 days if not lifted.
const DAYS = [[1, '1 day'], [3, '3 days'], [7, '7 days'], [14, '14 days'], [30, '30 days'], [null, 'Until lifted']];
const forDays = (d) => (d == null ? 'until lifted' : d === 1 ? 'for 1 day' : `for ${d} days`);
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
// A person's record in one line: warnings, suspensions, reports. From step 22 (20_cases.sql).
const history = (x) => (x ? [plural(Number(x.warnings) || 0, 'warning', 'warnings'), plural(Number(x.suspensions) || 0, 'suspension', 'suspensions'),
  `${Number(x.reports_against) || 0} reported about them`, `${Number(x.reports_made) || 0} made`].join(' · ') : '');
const until = (p) => (p?.banned ? (p.banned_until ? `suspended until ${new Date(p.banned_until).toLocaleDateString([], { dateStyle: 'medium' })}` : 'suspended until lifted') : '');
const day = (at) => (at ? new Date(at).toLocaleDateString([], { dateStyle: 'medium' }) : '');
const when = (at) => (at ? new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : '');
const who = (p) => (p ? `${p.handle || (p.role === 'wali' ? 'A wali' : 'No name')} (${p.sign_in || '?'})` : 'An account that was deleted');

let tab = 'overview';      // kept while the app is open, so a redraw stays on the same tab
let showAll = false;      // reports: open only, or all

export function Admin() {
  const counts = h('div', { class: 'adm-counts' });
  const steps = h('p', { class: 'muted small adm-steps' });
  const body = h('div', { class: 'adm-body', 'aria-live': 'polite' });
  const tabs = h('div', { class: 'adm-tabs', role: 'tablist' });
  const TABS = [['overview', 'Overview', 'compass'], ['reports', 'Cases', 'shield'], ['people', 'People', 'me'], ['approvals', 'Approvals', 'check'], ['admins', 'Admins', 'lock'], ['log', 'Log', 'journal'], ['invites', 'Pilot', 'seal']];
  let openReports = 0, openProposals = 0, openAppeals = 0;
  let role = 'owner';                       // until the server says (a server without step 21 has owners only)
  const acts = () => role === 'owner' || role === 'moderator' || role === 'dependent';
  const proposes = () => role === 'dependent';

  const busy = (text = 'Loading…') => body.replaceChildren(h('p', { class: 'muted' }, text));
  const failed = (e) => body.replaceChildren(h('p', { class: 'lock-msg' }, e?.message || 'That did not work. Check the connection and try again.'));

  async function paintCounts() {
    try {
      const o = await Srv.adminOverview();
      openReports = Number(o.open_reports) || 0; openAppeals = Number(o.open_appeals) || 0; paintTabs();
      counts.replaceChildren(...[[o.open_reports, 'open reports'], ...(o.open_appeals != null ? [[o.open_appeals, 'sides waiting']] : []), [o.no_wali, 'without a wali'], [o.banned, 'suspended'], [o.seekers, 'seekers'], [o.walis, 'walis'], [o.visible, 'in Explore'], [o.conversations, 'conversations open']]
        .map(([n, l]) => h('div', {}, h('b', {}, String(n ?? 0)), h('span', {}, l))));
    } catch (e) {
      if (/Only an admin/.test(e.message || '')) { S.admin = false; }
      counts.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'The overview could not be read.'));
    }
  }

  // A dependent moderator's way to act: a proposal with a reason, for an owner or an independent moderator to decide.
  function proposeSheet(action, target, args, after, hint = '') {
    const why = h('textarea', { rows: 3, maxlength: 500, placeholder: 'Why? For example: insulting messages, reported twice', 'aria-label': 'Reason' });
    sheet((close) => {
      const go = h('button', { class: 'btn btn-primary' }, 'Send the proposal');
      go.onclick = async () => {
        go.disabled = true;
        try { await Srv.adminPropose(action, target?.id || null, args || {}, why.value); haptic('success'); toast('Proposed. An owner or an independent moderator will decide.', 4200); close(); after(); }
        catch (e) { go.disabled = false; toast(e.message || 'That did not work.', 4500); }
      };
      return h('div', { class: 'sheet-body wali-form' },
        h('p', { class: 'muted small' }, `${PROPOSE[action]}${target ? ' ' + who(target) : ''}. ${hint}Your role proposes; it happens only when someone else approves.`),
        h('label', {}, h('span', {}, 'Reason (only admins read it)'), why), go);
    }, { title: 'Propose this?' });
  }
  // Suspend for some days, or until lifted (D-90). A dependent moderator proposes the same choice.
  function suspendSheet(person, after) {
    let days = 3;
    const why = h('textarea', { rows: 3, maxlength: 500, placeholder: 'For example: insulting messages, reported twice', 'aria-label': 'Reason' });
    const note = h('p', { class: 'muted small' });
    const chips = h('div', { class: 'adm-chips', role: 'radiogroup', 'aria-label': 'How long' });
    const paint = () => {
      chips.replaceChildren(...DAYS.map(([d, label]) => h('button', { type: 'button', class: 'adm-chip' + (d === days ? ' on' : ''), role: 'radio', 'aria-checked': String(d === days),
        onclick: () => { days = d; paint(); } }, label)));
      note.textContent = days == null
        ? `${who(person)} cannot sign in until an admin lifts it. If it is not lifted within 30 days, the account and its data are deleted for good. For something that cannot be tolerated.`
        : `${who(person)} cannot sign in ${forDays(days)}; then they can, by themselves. For a smaller wrong.`;
      go.textContent = proposes() ? 'Send the proposal' : `Suspend ${forDays(days)}`;
    };
    const go = h('button', { class: proposes() ? 'btn btn-primary' : 'btn btn-danger' });
    sheet((close) => {
      go.onclick = async () => {
        go.disabled = true;
        try {
          if (proposes()) { await Srv.adminPropose('suspend', person.id, { days }, why.value); toast('Proposed. An owner or an independent moderator will decide.', 4200); }
          else {
            await Srv.adminSuspend(person.id, why.value, days).catch((e) => { if (e.kind === 'missing' && days == null) return Srv.adminBan(person.id, why.value); throw e; });
            toast(`Suspended ${forDays(days)}. They cannot sign in, and are out of Explore.`, 4200);
          }
          haptic('success'); close(); after();
        } catch (e) { go.disabled = false; toast(e.message || 'That did not work.', 4500); }
      };
      paint();
      return h('div', { class: 'sheet-body wali-form' },
        h('label', {}, h('span', {}, 'How long'), chips), note,
        h('p', { class: 'muted small' }, 'They leave Explore at once, their interest is withdrawn, and their open introductions and conversation come to rest. Nobody is told why.'),
        h('label', {}, h('span', {}, 'Reason (only admins read it)'), why),
        proposes() && h('p', { class: 'muted small' }, 'Your role proposes; it happens only when someone else approves.'), go);
    }, { title: proposes() ? 'Propose a suspension?' : 'Suspend this person?' });
  }
  // A written warning the person reads in the app as "A message from Sukoon" (D-90). It never names the reporter.
  const WARN_TEXT = ['Please speak with respect. Another report like this will mean a suspension.',
    'Please keep to what was agreed: no pressure, and no asking for contact details outside Sukoon.',
    'Please report only what happened. Reports are for keeping people safe.'];
  function warnSheet(person, report, after) {
    const msg = h('textarea', { rows: 4, maxlength: 1000, placeholder: 'Write to them plainly and kindly. They will read exactly this.', 'aria-label': 'The warning' });
    const why = h('textarea', { rows: 2, maxlength: 500, placeholder: 'Why? Only admins read it.', 'aria-label': 'Reason' });
    sheet((close) => {
      const go = h('button', { class: 'btn btn-primary' }, proposes() ? 'Send the proposal' : 'Send the warning');
      go.onclick = async () => {
        go.disabled = true;
        try {
          if (proposes()) { await Srv.adminPropose('warn', person.id, { message: msg.value.trim(), ...(report ? { report } : {}) }, why.value); toast('Proposed. An owner or an independent moderator will decide.', 4200); }
          else { await Srv.adminWarn(person.id, msg.value, report); toast('Sent. They will see it next time they open Sukoon.', 4200); }
          haptic('success'); close(); after();
        } catch (e) { go.disabled = false; toast(e.message || 'That did not work.', 4500); }
      };
      return h('div', { class: 'sheet-body wali-form' },
        h('p', { class: 'muted small' }, `${who(person)} reads this as “A message from Sukoon”, with a notification that names nobody. They are not told who reported them, or which admin wrote.`),
        h('div', { class: 'adm-chips' }, WARN_TEXT.map((t) => h('button', { type: 'button', class: 'adm-chip', onclick: () => { msg.value = t; msg.focus(); } }, t.split('.')[0]))),
        h('label', {}, h('span', {}, 'The warning'), msg),
        proposes() && h('label', {}, h('span', {}, 'Reason for the proposal'), why), go);
    }, { title: proposes() ? 'Propose a warning?' : `Warn ${person.handle || person.sign_in}?` });
  }
  async function unban(person, after) {
    if (proposes()) return proposeSheet('unban', person, {}, after);
    if (!(await confirmSheet({ title: 'Lift the suspension?', body: `${who(person)} can sign in again. They stay out of Explore until they switch it on themselves. Introductions that came to rest do not come back.`, yes: 'Lift it', no: 'Cancel' }))) return;
    try { await Srv.adminUnban(person.id); toast('The suspension is lifted.'); after(); } catch (e) { toast(e.message || 'That did not work.'); }
  }
  const personActions = (p, after, report = null) => p && !p.admin && p.id !== S.session?.uid && acts() && h('div', { class: 'adm-actions' },
    h('button', { class: 'btn btn-quiet', onclick: () => warnSheet(p, report, after) }, proposes() ? 'Propose a warning' : 'Warn'),
    p.banned ? h('button', { class: 'btn btn-quiet', onclick: () => unban(p, after) }, proposes() ? 'Propose lifting' : 'Lift the suspension')
      : h('button', { class: 'btn btn-quiet adm-danger', onclick: () => suspendSheet(p, after) }, proposes() ? 'Propose suspension' : 'Suspend'));
  // One side of a case: the ID large enough to read out, the record, and what can be done.
  const party = (label, p, hist, report) => h('section', { class: 'adm-party' },
    h('div', { class: 'adm-party-head' }, h('small', {}, label),
      p ? h('b', { class: 'adm-id', title: 'Sign-in ID' }, p.sign_in || '?') : h('b', {}, 'Deleted'),
      p?.banned ? h('em', { class: 'adm-tag' }, until(p)) : null, p?.admin ? h('em', { class: 'adm-tag adm-tag-quiet' }, 'admin') : null),
    p && h('p', {}, p.handle || (p.role === 'wali' ? 'A wali' : 'No name'), h('span', { class: 'muted' }, p.role === 'wali' ? ' · wali' : ' · seeker')),
    hist && h('p', { class: 'muted small adm-hist' }, history(hist)),
    !report?.resolved_at && personActions(p, reload, report?.id));
  // Another admin, by sign-in ID (D-77, 0.9.6). Only the SQL Editor can remove an admin (remove_admin).
  async function makeAdmin(p, after) {
    if (!(await confirmSheet({ title: `Make ${who(p)} an admin?`, body: 'They start as a viewer: they can look, but not act. Choose another role for them in the Admins tab.', yes: 'Make admin', no: 'Cancel' }))) return;
    try { await Srv.adminAddAdmin(p.sign_in); haptic('success'); toast(`${p.handle || p.sign_in} is an admin now.`); after(); } catch (e) { toast(e.message || 'That did not work.', 4500); }
  }

  // ── Reports ──
  async function reports() {
    busy();
    try {
      const [list, sides] = await Promise.all([Srv.adminReports(!showAll), Srv.adminAppeals(!showAll).catch(() => [])]);
      const sideBlock = sides.length ? [h('h3', { class: 'adm-sub' }, showAll ? 'Sides people gave' : 'Sides waiting for an answer'), ...sides.map(sideCard), h('h3', { class: 'adm-sub' }, 'Reports')] : [];
      const toggle = h('button', { class: 'btn-link', onclick: () => { showAll = !showAll; reports(); } }, showAll ? 'Show open reports only' : 'Show all reports, also those dealt with');
      if (!list.length) return body.replaceChildren(...sideBlock, h('p', { class: 'muted' }, showAll ? 'No reports yet.' : 'No open reports. Nothing waits for you.'), toggle);
      body.replaceChildren(...sideBlock, ...list.map((r) => {
        const resolve = !r.resolved_at && acts() && h('button', { class: 'btn btn-quiet', onclick: () => resolveSheet(r) }, proposes() ? 'Propose closing' : 'Mark as dealt with');
        const warned = Array.isArray(r.warned) ? r.warned : [];
        return h('article', { class: 'adm-card adm-case' + (r.resolved_at ? ' done' : '') },
          h('div', { class: 'adm-head' }, h('b', {}, CATEGORY[r.category] || r.category), h('small', {}, when(r.created_at))),
          subjectLine(r),
          r.note ? h('blockquote', { class: 'adm-note' }, r.note) : h('p', { class: 'muted small' }, 'No note.'),
          h('div', { class: 'adm-parties' },
            party('Reported', r.reported, r.reported_history || (r.against ? { reports_against: r.against } : null), r),
            party('Reporter', r.reporter, r.reporter_history, r)),
          warned.length > 0 && h('div', { class: 'adm-warned' }, h('small', { class: 'muted' }, 'Warnings in this case'),
            ...warned.map((w) => h('p', { class: 'small' }, h('b', {}, w.who || '?'), ` · ${when(w.at)} · by ${w.by || 'a removed admin'}${w.withdrawn_at ? ' · withdrawn' : w.appeal ? ' · they gave their side' : ''}: `, h('span', { class: 'muted' }, w.message)))),
          sharedLine(r),
          evidenceLine(r),
          r.resolved_at && h('p', { class: 'muted small' }, `Dealt with ${when(r.resolved_at)}${r.resolution ? ': ' + r.resolution : ''}`),
          resolve && h('div', { class: 'adm-actions adm-close' }, resolve));
      }), toggle);
    } catch (e) { failed(e); }
  }
  // Messages the reporter chose to share (D-91). Each was proven by the server against its fingerprint.
  // A viewer sees only how many; every reading is logged.
  function sharedLine(r) {
    const n = Number(r.shared) || 0;
    if (!n) return null;
    if (r.shared_erased_at) return h('p', { class: 'muted small' }, `${plural(n, 'message was', 'messages were')} shared; erased ${day(r.shared_erased_at)}, 90 days after the case was closed.`);
    if (role === 'viewer') return h('p', { class: 'muted small' }, `${plural(n, 'message was', 'messages were')} shared. A viewer cannot read them.`);
    return h('div', { class: 'adm-actions' }, h('button', { class: 'btn btn-quiet', onclick: () => readShared(r) }, `Read the ${plural(n, 'shared message', 'shared messages')}`));
  }
  async function readShared(r) {
    let x;
    try { x = await Srv.adminReportMessages(r.id); } catch (e) { return toast(e.message || 'That did not work.', 4500); }
    const side = { reporter: 'Reporter', reported: 'Reported' };
    const list = Array.isArray(x?.messages) ? x.messages : [];
    sheet(() => h('div', { class: 'sheet-body' },
      h('p', { class: 'muted small' }, `Shared by the reporter, ${who(r.reporter)}. Each one matches what was sent: the server checked it against the fingerprint kept when it was written.`),
      list.length ? h('div', { class: 'adm-msgs' }, list.map((m) => h('div', { class: 'adm-msg ' + (m.side || '') },
        h('small', {}, `${side[m.side] || 'Someone'} · ${m.author || 'a deleted account'} · ${when(m.at)}`), h('span', {}, m.text))))
        : h('p', { class: 'muted' }, x?.erased_at ? `Erased ${day(x.erased_at)}.` : 'No messages.'),
      h('p', { class: 'muted small' }, x?.erase_at ? `They will be erased on ${day(x.erase_at)}.` : 'They are erased 90 days after the case is closed. Your reading is written to the log.')),
    { title: `${plural(list.length, 'shared message', 'shared messages')}` });
  }
  // ── Smart reports (0.11.0, D-96) ──
  // What a report is about: the conversation (as before), a picture, one answer of the seven lights, or a card.
  function subjectLine(r) {
    if (r.subject === 'photo') return h('p', { class: 'small adm-subject' }, h('b', {}, 'About a picture'), ' shown to the reporter after both agreed');
    if (r.subject === 'card') return h('p', { class: 'small adm-subject' }, h('b', {}, 'About a card in Explore'), ' before any introduction');
    if (r.subject === 'answer') {
      const l = lightById(r.light), q = sectionById(r.light)?.q;
      return h('p', { class: 'small adm-subject' }, h('b', {}, `About an answer: ${l?.name || r.light}`), q ? h('span', { class: 'muted' }, ` · the question: ${q}`) : null);
    }
    return null;
  }
  function evidenceLine(r) {
    if (!r.subject || r.subject === 'conversation') return null;
    const what = r.subject === 'photo' ? 'picture' : r.subject === 'card' ? 'card' : 'answer';
    if (r.evidence_erased_at) return h('p', { class: 'muted small' }, `The copied ${what} was erased ${day(r.evidence_erased_at)}, 90 days after the case was closed.`);
    if (!r.evidence) return null;
    if (role === 'viewer') return h('p', { class: 'muted small' }, `A copy of the ${what} is kept. A viewer cannot see it.`);
    return h('div', { class: 'adm-actions' }, h('button', { class: 'btn btn-quiet', onclick: () => seeEvidence(r) }, r.subject === 'photo' ? 'See the picture' : `Read the ${what}`));
  }
  async function seeEvidence(r) {
    let x;
    try { x = await Srv.adminReportEvidence(r.id); } catch (e) { return toast(e.message || 'That did not work.', 4500); }
    const pic = r.subject === 'photo' && typeof x?.evidence === 'string' && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(x.evidence) ? x.evidence : null;
    sheet((close) => h('div', { class: 'sheet-body' },
      pic ? h('img', { class: 'adm-photo', src: pic, alt: `The reported picture of ${who(r.reported)}`, width: 240, height: 240 })
        : r.subject === 'answer' && x?.evidence ? [h('p', { class: 'small muted' }, sectionById(r.light)?.q || ''), h('blockquote', { class: 'adm-note' }, x.evidence)]
          : r.subject === 'card' && x?.evidence ? h('blockquote', { class: 'adm-note' }, cardText(x.evidence))
            : h('p', { class: 'muted' }, x?.erased_at ? `Erased ${day(x.erased_at)}.` : 'Nothing is kept.'),
      r.subject === 'photo' && h('p', { class: 'muted small' }, x?.still_theirs ? 'This picture is still on their account.' : 'They have changed or removed this picture since.'),
      r.subject === 'photo' && x?.still_theirs && acts() && h('button', { class: 'btn btn-danger', onclick: () => { close(); removePhotoSheet(r); } }, proposes() ? 'Propose removing it' : 'Remove this picture'),
      h('p', { class: 'muted small' }, 'Erased 90 days after the case is closed. Your looking is written to the log.')),
    { title: r.subject === 'photo' ? 'The reported picture' : r.subject === 'card' ? 'The reported card' : 'The reported answer' });
  }
  function removePhotoSheet(r) {
    if (proposes()) return proposeSheet('remove_photo', r.reported, { report: r.id }, reload, 'All three of their photos are deleted from their account. ');
    const note = h('textarea', { rows: 2, maxlength: 500, placeholder: 'Optional: a line they will read', 'aria-label': 'A line they will read' });
    sheet((close) => {
      const go = h('button', { class: 'btn btn-danger' }, 'Remove the picture');
      go.onclick = async () => {
        go.disabled = true;
        try { await Srv.adminRemovePhoto(r.id, note.value); haptic('success'); toast('Removed. They are told, and asked to add photos of themselves.', 4200); close(); reload(); }
        catch (e) { go.disabled = false; toast(e.message || 'That did not work.', 4500); }
      };
      return h('div', { class: 'sheet-body wali-form' },
        h('p', { class: 'muted small' }, `All three photos are deleted from ${who(r.reported)}’s account, and every agreement to show them is withdrawn. They read “Your photos were removed…”, and are asked to add three of themselves. They are not told who reported it.`),
        h('label', {}, h('span', {}, 'A line they will read (optional)'), note), go);
    }, { title: 'Remove this picture?' });
  }
  // A person's side of a warning or a suspension, with the answer buttons.
  function sideCard(a) {
    const about = a.about === 'warning'
      ? h('div', { class: 'adm-warned' }, h('small', { class: 'muted' }, `The warning of ${when(a.warning?.at)}, by ${a.warning?.by || 'a removed admin'}${a.warning?.withdrawn_at ? ' · withdrawn' : ''}`), h('p', { class: 'small' }, a.warning?.message || ''))
      : h('div', { class: 'adm-warned' }, h('small', { class: 'muted' }, `The suspension since ${when(a.suspension?.since)}${a.suspension?.lasts ? (a.suspension?.until ? `, until ${when(a.suspension.until)}` : ', until lifted') : ' · it is over now'}`),
        a.suspension?.reason ? h('p', { class: 'small' }, h('span', { class: 'muted' }, 'Reason: '), a.suspension.reason) : null);
    const n = Number(a.tagged) || 0;
    const answer = (outcome) => answerSheet(a, outcome);
    return h('article', { class: 'adm-card adm-case adm-side' + (a.answered_at ? ' done' : '') },
      h('div', { class: 'adm-head' }, h('b', {}, a.about === 'warning' ? 'Their side of a warning' : 'Their side of a suspension'), h('small', {}, when(a.created_at))),
      h('p', {}, h('b', { class: 'adm-id', title: 'Sign-in ID' }, a.person?.sign_in || '?'), ' ', a.person?.handle || ''),
      a.history && h('p', { class: 'muted small adm-hist' }, history(a.history)),
      about,
      a.body ? h('blockquote', { class: 'adm-note' }, a.body) : h('p', { class: 'muted small' }, `Erased ${day(a.erased_at)}, 90 days after it was answered.`),
      n > 0 && (role === 'viewer' ? h('p', { class: 'muted small' }, `${plural(n, 'message was', 'messages were')} tagged. A viewer cannot read them.`)
        : h('div', { class: 'adm-actions' }, h('button', { class: 'btn btn-quiet', onclick: () => readTagged(a) }, `Read the ${plural(n, 'tagged message', 'tagged messages')}`))),
      a.answered_at ? h('p', { class: 'muted small' }, `Answered ${when(a.answered_at)} by ${a.answered_by || 'a removed admin'}: ${OUTCOME[a.outcome] || a.outcome}${a.answer ? ' · ' + a.answer : ''}`)
        : acts() && h('div', { class: 'adm-actions adm-close' },
          a.about === 'warning' && !a.warning?.withdrawn_at && h('button', { class: 'btn btn-primary', onclick: () => answer('withdrawn') }, proposes() ? 'Propose withdrawing' : 'Withdraw the warning'),
          a.about === 'suspension' && a.suspension?.lasts && h('button', { class: 'btn btn-primary', onclick: () => answer('lifted') }, proposes() ? 'Propose lifting' : 'Lift the suspension'),
          h('button', { class: 'btn btn-quiet', onclick: () => answer('kept') }, proposes() ? 'Propose keeping it' : 'Keep it')));
  }
  async function readTagged(a) {
    let x;
    try { x = await Srv.adminAppealMessages(a.id); } catch (e) { return toast(e.message || 'That did not work.', 4500); }
    const list = Array.isArray(x?.messages) ? x.messages : [];
    sheet(() => h('div', { class: 'sheet-body' },
      h('p', { class: 'muted small' }, `Tagged by ${who(a.person)} from their own conversations. “Checked” means the server matched it with the fingerprint kept when it was sent.`),
      list.length ? h('div', { class: 'adm-msgs' }, list.map((m) => h('div', { class: 'adm-msg ' + (m.side === 'self' ? 'reported' : 'reporter') },
        h('small', {}, `${m.side === 'self' ? 'They wrote' : `${m.author || 'The other person'} wrote`} · with ${m.with || '?'} · ${m.at ? when(m.at) : 'time unknown'} · ${m.proven ? 'checked' : 'could not be checked'}`),
        h('span', {}, m.text))))
        : h('p', { class: 'muted' }, x?.erased_at ? `Erased ${day(x.erased_at)}.` : 'No messages.'),
      h('p', { class: 'muted small' }, 'Erased 90 days after the side is answered. Your reading is written to the log.')),
    { title: plural(list.length, 'tagged message', 'tagged messages') });
  }
  function answerSheet(a, outcome) {
    const note = h('textarea', { rows: 3, maxlength: 500, placeholder: 'A short, kind line. They will read exactly this.', 'aria-label': 'A line they will read' });
    const says = { kept: a.about === 'warning' ? 'The warning stays.' : 'The suspension stays as it was.', withdrawn: 'The warning is withdrawn, and no longer counts.', lifted: 'The suspension is lifted: Explore and conversations are open to them again.' }[outcome];
    sheet((close) => {
      const go = h('button', { class: 'btn btn-primary' }, proposes() ? 'Send the proposal' : 'Send the answer');
      go.onclick = async () => {
        go.disabled = true;
        try {
          if (proposes()) { await Srv.adminPropose('answer_appeal', a.person?.id || null, { appeal: a.id, outcome, ...(note.value.trim() ? { note: note.value.trim() } : {}) }, note.value.trim() || OUTCOME[outcome]); toast('Proposed. An owner or an independent moderator will decide.', 4200); }
          else { await Srv.adminAnswerAppeal(a.id, outcome, note.value); toast('Answered. They will read it next time they open Sukoon.', 4200); }
          haptic('success'); close(); reload();
        } catch (e) { go.disabled = false; toast(e.message || 'That did not work.', 4500); }
      };
      return h('div', { class: 'sheet-body wali-form' },
        h('p', { class: 'muted small' }, `${who(a.person)} reads: “We read your side… ${says}” followed by your line. They are not told which admin answered.`),
        h('label', {}, h('span', {}, 'A line they will read (optional)'), note), go);
    }, { title: OUTCOME[outcome] + '?' });
  }

  function resolveSheet(r) {
    if (proposes()) return proposeSheet('resolve_report', null, { report: r.id }, reload, 'The case leaves the open list. ');
    const note = h('textarea', { rows: 2, maxlength: 500, placeholder: 'Optional: what you did', 'aria-label': 'What you did' });
    sheet((close) => {
      const go = h('button', { class: 'btn btn-primary' }, 'Mark as dealt with');
      go.onclick = async () => {
        go.disabled = true;
        try { await Srv.adminResolveReport(r.id, note.value); toast('Marked as dealt with.'); close(); reload(); }
        catch (e) { go.disabled = false; toast(e.message || 'That did not work.'); }
      };
      return h('div', { class: 'sheet-body wali-form' }, h('p', { class: 'muted small' }, 'The report leaves the open list. Nobody is told.'), h('label', {}, h('span', {}, 'Note (only admins read it)'), note), go);
    }, { title: 'This report' });
  }

  // ── No wali ──
  async function noWali(into) {
    try {
      const list = await Srv.adminNoWali();
      if (!list.length) return into.replaceChildren(h('p', { class: 'muted' }, 'Nobody has chosen to go on without a wali.'));
      into.replaceChildren(h('p', { class: 'muted small' }, 'Reasons people gave for going on without a wali. The other person is only told that they have none.'),
        ...list.map((d) => h('article', { class: 'adm-card' },
          h('div', { class: 'adm-head' }, h('b', {}, NO_WALI[d.category] || d.category), h('small', {}, when(d.created_at))),
          h('p', {}, who(d.person), d.person?.banned ? h('em', { class: 'adm-tag' }, 'suspended') : null),
          h('blockquote', { class: 'adm-note' }, d.reason),
          h('p', { class: 'muted small' }, d.pledged_at ? `The three pledges were confirmed ${when(d.pledged_at)}.` : 'No time is kept for the pledges (an older app).'),
          personActions(d.person, reload))));
    } catch (e) { into.replaceChildren(h('p', { class: 'lock-msg' }, e?.message || 'That did not work.')); }
  }

  // ── Lights and testers (D-102, supabase/25_light_steps.sql) ──
  // How far a seeker is along the seven lights, and the tester switch: a tester may use "Unlock everything" in Me.
  const mayTest = () => role === 'owner' || role === 'moderator';
  function lightsBox(p) {
    const box = h('div', { class: 'adm-lights', 'aria-live': 'polite' });
    if (!p?.id || p.role === 'wali') return box;
    const paint = async () => {
      let x = null;
      try { x = await Srv.adminLights(p.id); } catch (e) { box.replaceChildren(h('p', { class: 'lock-msg small' }, e.message || 'That did not work.')); return; }
      if (!x) return box.replaceChildren();   // a server without step 27
      const line = `${x.lights} of 7 lights lit` + (x.counted !== x.lights ? ` (counted as ${x.counted}: everything unlocked)` : '') + (x.tester ? ' · tester' : '');
      const btn = mayTest() && !x.admin && h('button', { class: 'btn btn-quiet' }, x.tester ? 'Remove tester' : 'Make tester');
      if (btn) btn.onclick = async () => {
        const on = !x.tester;
        if (!(await confirmSheet({ title: on ? `Make ${who(p)} a tester?` : `Remove ${who(p)} as a tester?`,
          body: on ? 'A tester can switch on “Unlock everything” in Me: all lessons open, and Explore counts them as having all seven lights. Use it only for people who test the app.' : 'They go back to their own lights. “Unlock everything” is switched off for them.',
          yes: on ? 'Make tester' : 'Remove tester', no: 'Cancel' }))) return;
        btn.disabled = true;
        try { await Srv.adminSetTester(p.id, on); toast(on ? 'They are a tester now' : 'They are no longer a tester'); await paint(); }
        catch (e) { btn.disabled = false; toast(e.message || 'That did not work.'); }
      };
      box.replaceChildren(h('p', { class: 'small' }, line), btn ? h('div', { class: 'adm-actions' }, btn) : null);
    };
    paint();
    return box;
  }

  // ── People: look one up by sign-in ID; everyone suspended ──
  async function people() {
    busy();
    const id = h('input', { type: 'text', placeholder: 'SK-XXXX-XXXX', maxlength: 14, autocapitalize: 'characters', 'aria-label': 'Sign-in ID' });
    const found = h('div', { 'aria-live': 'polite' });
    const find = h('button', { class: 'btn btn-primary' }, 'Look up');
    const look = async () => {
      const v = id.value.trim().toUpperCase();
      if (!/^SK-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(v)) { found.replaceChildren(h('p', { class: 'lock-msg' }, 'Enter an ID as SK-XXXX-XXXX.')); return; }
      find.disabled = true;
      try {
        const p = await Srv.adminPerson(v);
        found.replaceChildren(p ? h('article', { class: 'adm-card' },
          h('div', { class: 'adm-head' }, h('b', {}, who(p)), h('small', {}, p.role === 'wali' ? 'wali' : 'seeker')),
          h('p', { class: 'small' }, [`Joined ${when(p.created_at)}`, p.visible ? 'in Explore' : 'not in Explore', p.in_conversation ? 'in a conversation' : null, p.no_wali ? 'no wali' : null].filter(Boolean).join(' · ')),
          h('p', { class: 'muted small adm-hist' }, history(p)),
          p.admin && h('p', { class: 'muted small' }, 'An admin. Admins cannot be warned or suspended here.'),
          p.banned && h('p', { class: 'adm-warn' }, `${until(p).replace(/^s/, 'S')}, since ${when(p.banned_at)}${p.ban_reason ? ': ' + p.ban_reason : ''}`),
          Array.isArray(p.warning_list) && p.warning_list.length > 0 && h('details', { class: 'adm-table' }, h('summary', {}, plural(p.warning_list.length, 'message from Sukoon', 'messages from Sukoon') + ' (warnings and notes)'),
            ...p.warning_list.map((w) => h('p', { class: 'small' }, `${w.kind === 'note' ? 'Note · ' : ''}${when(w.at)} · by ${w.by || 'a removed admin'}${w.withdrawn_at ? ' · withdrawn' : ''}${w.seen_at ? ' · read' : ' · not read yet'}: `, h('span', { class: 'muted' }, w.message)))),
          lightsBox(p),
          personActions(p, reload),
          role === 'owner' && !p.admin && !p.banned && h('div', { class: 'adm-actions' }, h('button', { class: 'btn btn-quiet', onclick: () => makeAdmin(p, reload) }, 'Make admin'))) : h('p', { class: 'muted' }, 'No account with that ID.'));
      } catch (e) { found.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'That did not work.')); }
      find.disabled = false;
    };
    find.onclick = look;
    id.addEventListener('keydown', (e) => { if (e.key === 'Enter') look(); });
    let banned = [], testers = [];
    const nowali = h('div', { class: 'adm-body' }, h('p', { class: 'muted' }, 'Loading…'));
    try { banned = await Srv.adminBanned(); } catch (e) { return failed(e); }
    try { testers = await Srv.adminTesters(); } catch { testers = []; }
    body.replaceChildren(
      h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Find a person by sign-in ID'), id), find), found,
      h('h2', { class: 'block-h adm-sub' }, 'Suspended now'),
      ...(banned.length ? banned.map((p) => h('article', { class: 'adm-card' },
        h('div', { class: 'adm-head' }, h('b', {}, who(p)), h('small', {}, when(p.banned_at))),
        h('p', { class: 'small' }, p.banned_until ? `Until ${when(p.banned_until)}; then they can sign in again by themselves.` : 'Until lifted.'),
        p.ban_reason && h('blockquote', { class: 'adm-note' }, p.ban_reason),
        p.purge_at && h('p', { class: 'adm-warn small' }, `Deleted for good on ${day(p.purge_at)} unless the suspension is lifted.`),
        personActions(p, reload))) : [h('p', { class: 'muted' }, 'Nobody is suspended.')]),
      h('h2', { class: 'block-h adm-sub' }, 'Testers'),
      h('p', { class: 'muted small' }, 'Testers may use “Unlock everything”. Look a person up above to make them a tester, or to remove them.'),
      ...(testers.length ? testers.map((t) => h('article', { class: 'adm-card' },
        h('div', { class: 'adm-head' }, h('b', {}, who(t)), h('small', {}, when(t.since))),
        lightsBox(t))) : [h('p', { class: 'muted' }, 'No testers yet.')]),
      h('h2', { class: 'block-h adm-sub' }, 'Going on without a wali'), nowali);
    noWali(nowali);
  }

  // ── Invites (0.9.4, supabase/14_pilot.sql) ──
  async function invites() {
    busy();
    let x;
    try { x = await Srv.adminInvites(); } catch (e) { return failed(e); }
    const uses = h('input', { type: 'number', min: 1, max: 500, value: 1, inputmode: 'numeric', 'aria-label': 'How many people' });
    const note = h('input', { type: 'text', maxlength: 200, placeholder: 'For example: Ayesha’s cousin', 'aria-label': 'Note' });
    const made = h('div', { 'aria-live': 'polite' });
    const make = h('button', { class: 'btn btn-primary' }, 'Make a code');
    if (proposes()) make.textContent = 'Propose a code';
    make.onclick = async () => {
      if (proposes()) return proposeSheet('invite', null, { uses: Number(uses.value) || 1, note: note.value }, invitesList);
      make.disabled = true;
      try {
        const c = await Srv.adminCreateInvite(Number(uses.value) || 1, note.value);
        made.replaceChildren(h('div', { class: 'key-id' }, h('small', {}, 'New invitation code'), h('b', { class: 'adm-code' }, c), h('span', {}, 'Send it to the person yourself. It works for ' + (Number(uses.value) || 1) + (Number(uses.value) > 1 ? ' people.' : ' person.'))));
        note.value = ''; invitesList();
      } catch (e) { toast(e.message || 'That did not work.'); }
      make.disabled = false;
    };
    const switchRow = h('label', { class: 'row' },
      h('span', { class: 'row-main' }, h('b', {}, 'Invitation needed'), h('small', {}, x.invite_only ? 'A seeker needs a code before appearing in Explore. Walis never need one.' : 'Off: anyone with the app can appear in Explore.')),
      (() => { const t = h('input', { type: 'checkbox', class: 'switch', 'aria-label': 'Invitation needed' }); t.checked = !!x.invite_only; t.disabled = !acts() || proposes();
        t.addEventListener('change', async () => { try { await Srv.adminSetInviteOnly(t.checked); toast(t.checked ? 'Only invited people can appear in Explore.' : 'Anyone can appear in Explore now.'); } catch (e) { t.checked = !t.checked; toast(e.message || 'That did not work.'); } invites(); });
        return t; })());
    const list = h('div', { class: 'adm-body' });
    async function invitesList() {
      try { x = await Srv.adminInvites(); } catch (e) { return list.replaceChildren(h('p', { class: 'lock-msg' }, e.message)); }
      list.replaceChildren(h('p', { class: 'muted small' }, `${x.members} people admitted so far.`),
        ...(x.codes.length ? x.codes.map((c) => h('article', { class: 'adm-card' + (c.revoked || c.uses_left < 1 ? ' done' : '') },
          h('div', { class: 'adm-head' }, h('b', { class: 'adm-code' }, c.code), h('small', {}, when(c.created_at))),
          c.note && h('p', {}, c.note),
          h('p', { class: 'muted small' }, c.revoked ? `Revoked. Used by ${c.used}.` : `Used by ${c.used}; ${c.uses_left} left.`),
          !c.revoked && c.uses_left > 0 && acts() && !proposes() && h('div', { class: 'adm-actions' }, h('button', { class: 'btn btn-quiet adm-danger', onclick: async () => {
            if (!(await confirmSheet({ title: `Revoke ${c.code}?`, body: 'Nobody else can use it. People already admitted stay.', yes: 'Revoke', no: 'Keep it', danger: true }))) return;
            try { await Srv.adminRevokeInvite(c.code); invitesList(); } catch (e) { toast(e.message || 'That did not work.'); }
          } }, 'Revoke'))))
          : [h('p', { class: 'muted' }, 'No codes yet.')]));
    }
    body.replaceChildren(h('div', { class: 'rows' }, switchRow),
      acts() && h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'How many people may use the code'), uses), h('label', {}, h('span', {}, 'Note (only admins read it)'), note), make), made,
      h('h2', { class: 'block-h adm-sub' }, 'Codes'), list);
    invitesList();
  }

  // ── Overview: counts, setup steps, and weekly graphs (supabase/18_admin_console.sql). Totals only. ──
  async function overview() {
    busy();
    let st = null;
    try { st = await Srv.adminStats(12); } catch (e) { if (e.kind !== 'missing') return failed(e); }
    const parts = [counts, steps];
    if (!st) parts.push(h('p', { class: 'muted small' }, 'Run step 20 (18_admin_console.sql) in Supabase to see the weekly graphs here.'));
    else {
      const weeks = Array.isArray(st.weeks) ? st.weeks : [];
      const waitDays = st.open_oldest ? Math.floor((Date.now() - Date.parse(st.open_oldest)) / 864e5) : null;
      parts.push(
        h('div', { class: 'adm-kpis' },
          kpi(st.report_days == null ? '–' : String(st.report_days), 'days, on average, until a report is dealt with'),
          kpi(waitDays == null ? 'None' : `${waitDays} ${waitDays === 1 ? 'day' : 'days'}`, waitDays == null ? 'no report is waiting' : 'the oldest open report has waited'),
          kpi(String(st.families ?? 0), 'pairs chose to take it to their families')),
        h('div', { class: 'adm-charts' },
          weekChart('New seekers', weeks, 'seekers'), weekChart('New walis', weeks, 'walis'),
          weekChart('Mutual introductions', weeks, 'mutual'), weekChart('Conversations opened', weeks, 'conversations'),
          weekChart('Reports made', weeks, 'reports'), weekChart('Reports dealt with', weeks, 'resolved')),
        endedChart(st.ended || {}));
    }
    // People who came only to learn (D-104), by gender and path (step 30, D-108). Totals only.
    let ln = null;
    try { ln = await Srv.adminLearners(); } catch { /* the rest of the overview still shows */ }
    if (ln) {
      const n = (k) => String(ln[k] ?? 0);
      parts.push(h('h3', { class: 'adm-sub' }, 'Learners'),
        h('div', { class: 'adm-kpis' },
          kpi(n('learners'), 'learners in all'), kpi(n('wives'), 'wives (married women)'), kpi(n('husbands'), 'husbands (married men)'),
          kpi(n('single_women'), 'unmarried women'), kpi(n('single_men'), 'unmarried men'), kpi(n('new_week'), 'new in the last 7 days'),
          kpi(n('joined_matching'), 'began as learners, now looking for a match'),
          Number(ln.not_given) > 0 && kpi(n('not_given'), 'have not said yet (older app)')));
    }
    // After the families met (D-111, step 33): how the rishtas went. Totals only.
    let rs = null;
    try { rs = await Srv.adminRishta(); } catch { /* the rest of the overview still shows */ }
    if (rs) {
      const n = (k) => String(rs[k] ?? 0), why = rs.reasons || {}, w = (k) => String(why[k] ?? 0);
      parts.push(h('h3', { class: 'adm-sub' }, 'After the families met'),
        h('div', { class: 'adm-kpis' },
          kpi(n('married'), 'pairs married (both confirmed)'), kpi(n('in_talks'), 'families still talking'), kpi(n('ended'), 'rishtas that did not go ahead'),
          kpi(w('families'), 'reason: families could not agree'), kpi(w('differences'), 'reason: differences'),
          kpi(w('changed_mind'), 'reason: a change of mind'), kpi(w('other'), 'reason: something else'), kpi(w('not_said'), 'no reason given')));
    }
    parts.push(h('p', { class: 'muted small' }, 'Weeks begin on Monday, Pakistan time. These are counts only: nobody is named, scored or ranked.'));
    body.replaceChildren(...parts);
  }

  // ── Admins: who they are and their roles (D-89). Only an owner adds, changes or removes; the server checks. ──
  const roleSelect = (value, label) => {
    const sel = h('select', { 'aria-label': label });
    for (const [k, v] of Object.entries(ROLES)) { const o = h('option', { value: k }, v); if (k === value) o.selected = true; sel.append(o); }
    return sel;
  };
  async function admins() {
    busy();
    let list;
    try { list = await Srv.adminList(); } catch (e) { if (e.kind !== 'missing') return failed(e); list = null; }
    const owner = role === 'owner';
    const id = h('input', { type: 'text', placeholder: 'SK-XXXX-XXXX', maxlength: 14, autocapitalize: 'characters', 'aria-label': 'Sign-in ID of the new admin' });
    const newRole = roleSelect('viewer', 'Role of the new admin');
    const add = h('button', { class: 'btn btn-primary' }, 'Make admin');
    const addIt = async () => {
      const v = id.value.trim().toUpperCase(), r = newRole.value;
      if (!/^SK-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(v)) return toast('Enter an ID as SK-XXXX-XXXX.');
      if (!(await confirmSheet({ title: `Make ${v} an admin?`, body: `Role: ${ROLES[r]}. ${ROLE_NOTE[r]} You can change it or remove them here at any time.`, yes: 'Make admin', no: 'Cancel' }))) return;
      add.disabled = true;
      try {
        await Srv.adminAddAdminAs(v, r).catch((e) => { if (e.kind === 'missing') return Srv.adminAddAdmin(v); throw e; });
        haptic('success'); toast(`${v} is an admin now.`); id.value = ''; admins();
      } catch (e) { toast(e.message || 'That did not work.', 4500); }
      add.disabled = false;
    };
    add.onclick = addIt;
    id.addEventListener('keydown', (e) => { if (e.key === 'Enter') addIt(); });
    const card = (a) => {
      const me = a.id === S.session?.uid;
      const sel = owner && a.role && roleSelect(a.role, `Role of ${a.sign_in}`);
      if (sel) sel.addEventListener('change', async () => {
        const to = sel.value;
        if (!(await confirmSheet({ title: `Make ${who(a)} ${ROLES[to].toLowerCase()}?`, body: ROLE_NOTE[to], yes: 'Change the role', no: 'Cancel' }))) { sel.value = a.role; return; }
        try { await Srv.adminSetRole(a.id, to); toast('The role is changed.'); } catch (e) { sel.value = a.role; toast(e.message || 'That did not work.', 4500); }
        admins();
      });
      return h('article', { class: 'adm-card' },
        h('div', { class: 'adm-head' }, h('b', {}, who(a)), h('small', {}, me ? 'you' : '')),
        h('p', { class: 'small' }, h('b', {}, ROLES[a.role] || 'Admin'), a.role ? ` · ${ROLE_NOTE[a.role]}` : ''),
        h('p', { class: 'muted small' }, `Admin since ${when(a.added_at)}`),
        owner && a.role && h('div', { class: 'adm-actions adm-role' }, sel,
          h('button', { class: 'btn btn-quiet adm-danger', onclick: async () => {
            if (!(await confirmSheet({ title: `Remove ${who(a)} as admin?`, body: 'They keep their account, and lose these controls at once.', yes: 'Remove', no: 'Cancel', danger: true }))) return;
            try { await Srv.adminRemove(a.id); toast('Removed as admin.'); admins(); } catch (e) { toast(e.message || 'That did not work.', 4500); }
          } }, me ? 'Step down' : 'Remove')));
    };
    body.replaceChildren(
      h('p', { class: 'muted small' }, `Your role: ${ROLES[role] || 'Admin'}. ${ROLE_NOTE[role] || ''}`),
      owner && h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Add an admin by sign-in ID'), id), h('label', {}, h('span', {}, 'Role'), newRole), add),
      h('h2', { class: 'block-h adm-sub' }, 'Admins now'),
      ...(list ? list.map(card) : [h('p', { class: 'muted small' }, 'Run step 20 (18_admin_console.sql) in Supabase to see the list of admins here.')]),
      h('details', { class: 'adm-table' }, h('summary', {}, 'What each role may do'),
        h('table', {}, h('tbody', {}, Object.entries(ROLES).map(([k, v]) => h('tr', {}, h('th', {}, v), h('td', {}, ROLE_NOTE[k])))))));
  }

  // ── Approvals: a dependent moderator's proposals, decided by an owner or an independent moderator (D-89) ──
  let showDecided = false;
  async function approvals() {
    busy();
    let list;
    try { list = await Srv.adminProposals(!showDecided); }
    catch (e) { if (e.kind === 'missing') return body.replaceChildren(h('p', { class: 'muted small' }, 'Run step 21 (19_admin_roles.sql) in Supabase to use roles and approvals.')); return failed(e); }
    const decides = role === 'owner' || role === 'moderator';
    const toggle = h('button', { class: 'btn-link', onclick: () => { showDecided = !showDecided; approvals(); } }, showDecided ? 'Show waiting proposals only' : 'Show decided proposals too');
    const decide = async (x, yes) => {
      const note = h('textarea', { rows: 2, maxlength: 500, placeholder: 'Optional note', 'aria-label': 'Note' });
      sheet((close) => {
        const go = h('button', { class: 'btn ' + (yes ? 'btn-primary' : 'btn-quiet') }, yes ? 'Approve, and do it now' : 'Decline');
        go.onclick = async () => {
          go.disabled = true;
          try { const r = await Srv.adminDecide(x.id, yes, note.value); haptic('success'); toast(yes ? `Approved: ${r?.outcome || 'done'}.` : 'Declined. Nothing changes.', 4200); close(); reload(); }
          catch (e) { go.disabled = false; toast(e.message || 'That did not work.', 4500); }
        };
        return h('div', { class: 'sheet-body wali-form' }, h('p', { class: 'muted small' }, yes ? 'It happens in your name; the log also names who proposed it.' : 'The proposal is closed and nothing changes.'), h('label', {}, h('span', {}, 'Note (only admins read it)'), note), go);
      }, { title: yes ? 'Approve this proposal?' : 'Decline this proposal?' });
    };
    const what = (x) => `${PROPOSE[x.action] || x.action}${x.target ? ' ' + who(x.target) : ''}${x.action === 'invite' ? ` (for ${Number(x.args?.uses) || 1})` : ''}${x.action === 'suspend' ? ' ' + forDays(x.args?.days ?? null) : ''}${x.action === 'answer_appeal' ? ': ' + (OUTCOME[x.args?.outcome] || x.args?.outcome || '').toLowerCase() : ''}`;
    body.replaceChildren(
      h('p', { class: 'muted small' }, decides ? 'A dependent moderator proposed these. Approving does it now, in your name.' : 'Proposals wait here for an owner or an independent moderator.'),
      ...(list.length ? list.map((x) => h('article', { class: 'adm-card' + (x.decided_at ? ' done' : '') },
        h('div', { class: 'adm-head' }, h('b', {}, what(x)), h('small', {}, when(x.created_at))),
        h('p', {}, h('span', { class: 'muted' }, 'Proposed by: '), who(x.proposer)),
        h('blockquote', { class: 'adm-note' }, x.reason),
        x.action === 'warn' && h('p', { class: 'small' }, h('span', { class: 'muted' }, 'The warning they would read: '), x.args?.message || ''),
        x.action === 'answer_appeal' && x.args?.note && h('p', { class: 'small' }, h('span', { class: 'muted' }, 'The line they would read: '), x.args.note),
        x.decided_at && h('p', { class: 'muted small' }, `${x.approved ? 'Approved' : 'Declined'} by ${who(x.decider)}, ${when(x.decided_at)}${x.outcome ? ' · ' + x.outcome : ''}${x.decision ? ' · ' + x.decision : ''}`),
        !x.decided_at && decides && x.proposer?.id !== S.session?.uid && h('div', { class: 'adm-actions' },
          h('button', { class: 'btn btn-primary', onclick: () => decide(x, true) }, 'Approve'),
          h('button', { class: 'btn btn-quiet', onclick: () => decide(x, false) }, 'Decline'))))
        : [h('p', { class: 'muted' }, showDecided ? 'No proposals yet.' : 'Nothing waits for approval.')]),
      toggle);
  }

  // ── Log ──
  async function log() {
    busy();
    try {
      const list = await Srv.adminActions();
      if (!list.length) return body.replaceChildren(h('p', { class: 'muted' }, 'No admin actions yet.'));
      body.replaceChildren(h('div', { class: 'rows' }, list.map((a) => h('div', { class: 'row' },
        h('span', { class: 'row-main' }, h('b', {}, `${ACTION[a.action] || a.action} ${a.action === 'purge_suspended' ? (a.note || '') : who(a.target)}`),
          h('small', {}, AUTOMATIC.has(a.action) ? `${when(a.at)} · automatic` : `${when(a.at)} · by ${a.admin || 'a removed admin'}${a.proposed_by && a.action !== 'propose' ? ', proposed by ' + a.proposed_by : ''}${a.note ? ' · ' + a.note : ''}`))))));
    } catch (e) { failed(e); }
  }

  const PAINT = { overview, reports, people, approvals, admins, invites, log };
  function paintTabs() {
    tabs.replaceChildren(...TABS.map(([id, label, ic]) => h('button', { class: 'adm-tab' + (id === tab ? ' on' : ''), role: 'tab', 'aria-selected': String(id === tab),
      onclick: () => { tab = id; haptic(); paintTabs(); PAINT[tab](); } },
      h('span', { class: 'adm-tab-ic', html: icon(ic, 18) }), h('span', {}, label),
      id === 'reports' && openReports + openAppeals > 0 && h('span', { class: 'adm-badge', 'aria-label': `${openReports + openAppeals} open` }, String(openReports + openAppeals)),
      id === 'approvals' && openProposals > 0 && h('span', { class: 'adm-badge', 'aria-label': `${openProposals} waiting` }, String(openProposals)))));
  }
  async function paintSteps() {
    const have = await Srv.setupSteps().catch(() => null);
    const missing = have ? Srv.SETUP_STEPS.filter((n) => !have.includes(n)) : null;
    steps.className = 'small adm-steps' + (missing?.length || !have ? ' adm-warn' : ' muted');
    steps.textContent = !have ? 'The server has not run step 15 (13_names_and_steps.sql), so it cannot say which steps have run.'
      : missing.length ? `Setup steps missing on the server: ${missing.join(', ')}. Run them in order in the SQL Editor.`
        : `The server has run every setup step this app needs (up to step ${Math.max(...have)}).`;
  }
  // Accounts whose time has come are deleted first (30 days suspended, or 14 days after asking): D-77, D-78.
  // Supabase Cron does this every night where it is on; opening this screen does it too.
  async function reload() {
    await Srv.purgeDue().catch(() => 0);
    const me = await Srv.adminMe().catch(() => null);
    if (me?.role) role = me.role;
    Srv.adminProposals(true).then((x) => { openProposals = x.length; paintTabs(); }).catch(() => {});
    paintCounts(); paintSteps(); PAINT[tab]();
  }

  paintTabs();
  const el = h('section', { class: 'screen admin console' },
    h('header', { class: 'top top-bar' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back to Sukoon', onclick: () => back('#me'), html: icon('back') }),
      h('span', { class: 'top-title' }, 'Admin controls'),
      h('button', { class: 'icon-btn', 'aria-label': 'Refresh', onclick: () => { haptic(); reload(); }, html: icon('refresh') })),
    h('div', { class: 'adm-shell' },
      h('nav', { class: 'adm-nav', 'aria-label': 'Admin sections' }, tabs),
      h('div', { class: 'scroll adm-main' }, body,
        h('p', { class: 'fineprint' }, 'Every action here is checked by the server and written to the log. You see sign-in IDs, chosen names, report notes and no-wali reasons. Never messages, answers, photos or journals.'))));
  // On a computer the console takes the whole window (the app is otherwise a phone-width column).
  el.onShown = () => { document.body.classList.add('adm-wide'); reload(); };
  el.onHide = () => document.body.classList.remove('adm-wide');
  if (!Srv.signedIn()) body.replaceChildren(h('p', { class: 'lock-msg' }, 'Sign in first.'));
  return el;
}

// ───────────── small, plain graphs (no library): one measure each, one colour, a tooltip on every bar ─────────────
const NS = 'http://www.w3.org/2000/svg';
const svg = (tag, attrs = {}, ...kids) => {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v != null) n.setAttribute(k, String(v));
  for (const k of kids.flat()) if (k != null && k !== false) n.append(k);
  return n;
};
const short = (d) => new Date(d + 'T00:00:00').toLocaleDateString([], { day: 'numeric', month: 'short' });
const kpi = (n, label) => h('div', { class: 'adm-kpi' }, h('b', {}, n), h('span', {}, label));
// A rounded-top bar from the baseline: 4px corners at the data end only.
const barPath = (x, y, w, hgt) => {
  const r = Math.min(4, w / 2, hgt);
  return `M${x} ${y + hgt}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + hgt}Z`;
};
function weekChart(title, weeks, key) {
  const vals = weeks.map((w) => Number(w?.[key]) || 0);
  const total = vals.reduce((a, b) => a + b, 0), max = Math.max(1, ...vals);
  const W = 320, H = 140, left = 8, right = 8, top = 24, base = 112, step = (W - left - right) / Math.max(1, vals.length), bw = Math.max(4, step - 6);
  const last = vals.length ? vals[vals.length - 1] : 0;
  const plot = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${title}: ${total} in ${vals.length} weeks, ${last} this week` },
    svg('line', { x1: left, x2: W - right, y1: base + 0.5, y2: base + 0.5, class: 'adm-axis' }),
    vals.map((v, i) => {
      const hgt = v ? Math.max(2, (v / max) * (base - top)) : 0, x = left + i * step + (step - bw) / 2;
      const hit = svg('g', { class: 'adm-bar' + (i === vals.length - 1 ? ' now' : ''), tabindex: 0 },
        svg('title', {}, `Week of ${short(weeks[i].week)}: ${v}`),
        svg('rect', { x: left + i * step, y: top, width: step, height: base - top, fill: 'transparent' }),
        hgt ? svg('path', { d: barPath(x, base - hgt, bw, hgt) }) : null);
      return hit;
    }),
    svg('text', { x: left, y: H - 10, class: 'adm-tick' }, weeks.length ? short(weeks[0].week) : ''),
    svg('text', { x: W - right, y: H - 10, class: 'adm-tick', 'text-anchor': 'end' }, 'this week'),
    svg('text', { x: left, y: 12, class: 'adm-tick' }, `most in one week: ${Math.max(0, ...vals)}`));
  return h('figure', { class: 'adm-chart' },
    h('figcaption', {}, h('b', {}, title), h('span', {}, `${total} in ${vals.length} weeks · ${last} this week`)),
    plot,
    h('details', { class: 'adm-table' }, h('summary', {}, 'Show as a table'),
      h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Week of'), h('th', {}, title))),
        h('tbody', {}, weeks.map((w, i) => h('tr', {}, h('td', {}, short(w.week)), h('td', {}, String(vals[i]))))))));
}
function endedChart(e) {
  const rows = [['Still open', e.open], ['Ended by one of them', e.closed], ['Ended by a block', e.blocked], ['Ended because a wali withdrew', e.wali]].map(([l, n]) => [l, Number(n) || 0]);
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return h('figure', { class: 'adm-chart adm-wide' },
    h('figcaption', {}, h('b', {}, 'How conversations stand'), h('span', {}, `${rows.reduce((a, r) => a + r[1], 0)} in all`)),
    h('div', { class: 'adm-hbars', role: 'list' }, rows.map(([l, n]) => h('div', { class: 'adm-hbar', role: 'listitem', title: `${l}: ${n}` },
      h('span', {}, l), h('i', { style: { '--w': `${(n / max) * 100}%` } }), h('b', {}, String(n))))));
}
