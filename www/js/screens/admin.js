// The admin console (0.9.8, D-88; first built as the Admin screen in 0.9.1, D-63, D-76). Opened from Me › Admin
// controls; a full screen with its own tabs: Overview (counts and weekly graphs), Cases (reports), People, Admins,
// Log and Pilot (invitations). On a wide screen the tabs move to a side bar. Shown only to accounts the server
// calls admins. The screen only asks and shows: every function in
// supabase/11_admin.sql checks on the server that the caller is an admin, and refuses everyone else.
// Everything people wrote (names, notes, reasons) is shown as text only.
import { h, icon, back, toast, sheet, confirmSheet, haptic } from '../dom.js';
import { S } from '../store.js';
import * as Srv from '../server.js';

const CATEGORY = { disrespect: 'Disrespect', pressure: 'Pressure', inappropriate: 'Inappropriate', not_genuine: 'Not genuine', safety: 'Safety', other: 'Other' };
const NO_WALI = { none: 'Has no wali', unsafe: 'Not safe to involve family', blocking: 'Family is blocking', other: 'Other' };
const ACTION = { ban: 'Suspended', unban: 'Lifted the suspension of', resolve_report: 'Dealt with a report about', add_admin: 'Made an admin:', purge_suspended: 'Deleted after 30 days suspended:' };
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
  const TABS = [['overview', 'Overview', 'compass'], ['reports', 'Cases', 'shield'], ['people', 'People', 'me'], ['admins', 'Admins', 'lock'], ['log', 'Log', 'journal'], ['invites', 'Pilot', 'seal']];
  let openReports = 0;

  const busy = (text = 'Loading…') => body.replaceChildren(h('p', { class: 'muted' }, text));
  const failed = (e) => body.replaceChildren(h('p', { class: 'lock-msg' }, e?.message || 'That did not work. Check the connection and try again.'));

  async function paintCounts() {
    try {
      const o = await Srv.adminOverview();
      openReports = Number(o.open_reports) || 0; paintTabs();
      counts.replaceChildren(...[[o.open_reports, 'open reports'], [o.no_wali, 'without a wali'], [o.banned, 'suspended'], [o.seekers, 'seekers'], [o.walis, 'walis'], [o.visible, 'in Explore'], [o.conversations, 'conversations open']]
        .map(([n, l]) => h('div', {}, h('b', {}, String(n ?? 0)), h('span', {}, l))));
    } catch (e) {
      if (/Only an admin/.test(e.message || '')) { S.admin = false; }
      counts.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'The overview could not be read.'));
    }
  }

  function banSheet(person, after) {
    const why = h('textarea', { rows: 3, maxlength: 500, placeholder: 'For example: insulting messages, reported twice', 'aria-label': 'Reason' });
    sheet((close) => {
      const go = h('button', { class: 'btn btn-danger' }, `Suspend ${person.handle || person.sign_in}`);
      go.onclick = async () => {
        go.disabled = true;
        try { await Srv.adminBan(person.id, why.value); haptic('success'); toast('Suspended. They cannot sign in, and are out of Explore.', 4200); close(); after(); }
        catch (e) { go.disabled = false; toast(e.message || 'That did not work.'); }
      };
      return h('div', { class: 'sheet-body wali-form' },
        h('p', { class: 'muted small' }, `${who(person)} will not be able to sign in. They leave Explore at once, their interest is withdrawn, and their open introductions and conversation come to rest. Nobody is told why. You can lift it later. If it is not lifted within 30 days, the account and its data are deleted for good.`),
        h('label', {}, h('span', {}, 'Reason (only admins read it)'), why), go);
    }, { title: 'Suspend this person?' });
  }
  async function unban(person, after) {
    if (!(await confirmSheet({ title: 'Lift the suspension?', body: `${who(person)} can sign in again. They stay out of Explore until they switch it on themselves. Introductions that came to rest do not come back.`, yes: 'Lift it', no: 'Cancel' }))) return;
    try { await Srv.adminUnban(person.id); toast('The suspension is lifted.'); after(); } catch (e) { toast(e.message || 'That did not work.'); }
  }
  const personActions = (p, after) => p && !p.admin && h('div', { class: 'adm-actions' },
    p.banned ? h('button', { class: 'btn btn-quiet', onclick: () => unban(p, after) }, 'Lift the suspension')
      : h('button', { class: 'btn btn-quiet adm-danger', onclick: () => banSheet(p, after) }, 'Suspend'));
  // Another admin, by sign-in ID (D-77, 0.9.6). Only the SQL Editor can remove an admin (remove_admin).
  async function makeAdmin(p, after) {
    if (!(await confirmSheet({ title: `Make ${who(p)} an admin?`, body: 'They will see the Admin screen: reports, no-wali reasons, suspend and lift, invitation codes, and can add admins too. Removing an admin is done only in the Supabase SQL Editor (remove_admin).', yes: 'Make admin', no: 'Cancel' }))) return;
    try { await Srv.adminAddAdmin(p.sign_in); haptic('success'); toast(`${p.handle || p.sign_in} is an admin now.`); after(); } catch (e) { toast(e.message || 'That did not work.', 4500); }
  }

  // ── Reports ──
  async function reports() {
    busy();
    try {
      const list = await Srv.adminReports(!showAll);
      const toggle = h('button', { class: 'btn-link', onclick: () => { showAll = !showAll; reports(); } }, showAll ? 'Show open reports only' : 'Show all reports, also those dealt with');
      if (!list.length) return body.replaceChildren(h('p', { class: 'muted' }, showAll ? 'No reports yet.' : 'No open reports. Nothing waits for you.'), toggle);
      body.replaceChildren(...list.map((r) => {
        const resolve = !r.resolved_at && h('button', { class: 'btn btn-quiet', onclick: () => resolveSheet(r) }, 'Mark as dealt with');
        return h('article', { class: 'adm-card' + (r.resolved_at ? ' done' : '') },
          h('div', { class: 'adm-head' }, h('b', {}, CATEGORY[r.category] || r.category), h('small', {}, when(r.created_at))),
          h('p', {}, h('span', { class: 'muted' }, 'About: '), who(r.reported), r.reported?.banned ? h('em', { class: 'adm-tag' }, 'suspended') : null),
          h('p', {}, h('span', { class: 'muted' }, 'From: '), who(r.reporter)),
          r.against > 1 && h('p', { class: 'adm-warn' }, `${r.against} reports about this person in all`),
          r.note ? h('blockquote', { class: 'adm-note' }, r.note) : h('p', { class: 'muted small' }, 'No note.'),
          r.resolved_at && h('p', { class: 'muted small' }, `Dealt with ${when(r.resolved_at)}${r.resolution ? ': ' + r.resolution : ''}`),
          h('div', { class: 'adm-actions' }, resolve, r.reported && !r.reported.banned && !r.reported.admin && h('button', { class: 'btn btn-quiet adm-danger', onclick: () => banSheet(r.reported, reload) }, 'Suspend')));
      }), toggle);
    } catch (e) { failed(e); }
  }
  function resolveSheet(r) {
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
          h('p', { class: 'small' }, [`Joined ${when(p.created_at)}`, p.visible ? 'in Explore' : 'not in Explore', p.in_conversation ? 'in a conversation' : null, p.no_wali ? 'no wali' : null, `${p.reports_against} reports about them`, `${p.reports_made} made`].filter(Boolean).join(' · ')),
          p.admin && h('p', { class: 'muted small' }, 'An admin. Admins cannot be suspended here.'),
          p.banned && h('p', { class: 'adm-warn' }, `Suspended ${when(p.banned_at)}${p.ban_reason ? ': ' + p.ban_reason : ''}`),
          personActions(p, reload),
          !p.admin && !p.banned && h('div', { class: 'adm-actions' }, h('button', { class: 'btn btn-quiet', onclick: () => makeAdmin(p, reload) }, 'Make admin'))) : h('p', { class: 'muted' }, 'No account with that ID.'));
      } catch (e) { found.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'That did not work.')); }
      find.disabled = false;
    };
    find.onclick = look;
    id.addEventListener('keydown', (e) => { if (e.key === 'Enter') look(); });
    let banned = [];
    const nowali = h('div', { class: 'adm-body' }, h('p', { class: 'muted' }, 'Loading…'));
    try { banned = await Srv.adminBanned(); } catch (e) { return failed(e); }
    body.replaceChildren(
      h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Find a person by sign-in ID'), id), find), found,
      h('h2', { class: 'block-h adm-sub' }, 'Suspended now'),
      ...(banned.length ? banned.map((p) => h('article', { class: 'adm-card' },
        h('div', { class: 'adm-head' }, h('b', {}, who(p)), h('small', {}, when(p.banned_at))),
        p.ban_reason && h('blockquote', { class: 'adm-note' }, p.ban_reason),
        p.purge_at && h('p', { class: 'adm-warn small' }, `Deleted for good on ${day(p.purge_at)} unless the suspension is lifted.`),
        personActions(p, reload))) : [h('p', { class: 'muted' }, 'Nobody is suspended.')]),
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
    make.onclick = async () => {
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
      (() => { const t = h('input', { type: 'checkbox', class: 'switch', 'aria-label': 'Invitation needed' }); t.checked = !!x.invite_only;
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
          !c.revoked && c.uses_left > 0 && h('div', { class: 'adm-actions' }, h('button', { class: 'btn btn-quiet adm-danger', onclick: async () => {
            if (!(await confirmSheet({ title: `Revoke ${c.code}?`, body: 'Nobody else can use it. People already admitted stay.', yes: 'Revoke', no: 'Keep it', danger: true }))) return;
            try { await Srv.adminRevokeInvite(c.code); invitesList(); } catch (e) { toast(e.message || 'That did not work.'); }
          } }, 'Revoke'))))
          : [h('p', { class: 'muted' }, 'No codes yet.')]));
    }
    body.replaceChildren(h('div', { class: 'rows' }, switchRow),
      h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'How many people may use the code'), uses), h('label', {}, h('span', {}, 'Note (only admins read it)'), note), make), made,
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
    parts.push(h('p', { class: 'muted small' }, 'Weeks begin on Monday, Pakistan time. These are counts only: nobody is named, scored or ranked.'));
    body.replaceChildren(...parts);
  }

  // ── Admins: who they are; add one by sign-in ID (D-82). Removing one is still done in the SQL Editor. ──
  async function admins() {
    busy();
    let list;
    try { list = await Srv.adminList(); } catch (e) { if (e.kind !== 'missing') return failed(e); list = null; }
    const id = h('input', { type: 'text', placeholder: 'SK-XXXX-XXXX', maxlength: 14, autocapitalize: 'characters', 'aria-label': 'Sign-in ID of the new admin' });
    const add = h('button', { class: 'btn btn-primary' }, 'Make admin');
    const addIt = async () => {
      const v = id.value.trim().toUpperCase();
      if (!/^SK-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(v)) return toast('Enter an ID as SK-XXXX-XXXX.');
      if (!(await confirmSheet({ title: `Make ${v} an admin?`, body: 'They will see these admin controls: cases, people, suspend and lift, invitation codes, and can add admins too. Removing an admin is done only in the Supabase SQL Editor (remove_admin).', yes: 'Make admin', no: 'Cancel' }))) return;
      add.disabled = true;
      try { await Srv.adminAddAdmin(v); haptic('success'); toast(`${v} is an admin now.`); id.value = ''; admins(); }
      catch (e) { toast(e.message || 'That did not work.', 4500); }
      add.disabled = false;
    };
    add.onclick = addIt;
    id.addEventListener('keydown', (e) => { if (e.key === 'Enter') addIt(); });
    body.replaceChildren(
      h('div', { class: 'wali-form' }, h('label', {}, h('span', {}, 'Add an admin by sign-in ID'), id), add),
      h('h2', { class: 'block-h adm-sub' }, 'Admins now'),
      ...(list ? list.map((a) => h('article', { class: 'adm-card' },
        h('div', { class: 'adm-head' }, h('b', {}, who(a)), h('small', {}, a.id === S.session?.uid ? 'you' : '')),
        h('p', { class: 'muted small' }, `Admin since ${when(a.added_at)}`)))
        : [h('p', { class: 'muted small' }, 'Run step 20 (18_admin_console.sql) in Supabase to see the list of admins here.')]));
  }

  // ── Log ──
  async function log() {
    busy();
    try {
      const list = await Srv.adminActions();
      if (!list.length) return body.replaceChildren(h('p', { class: 'muted' }, 'No admin actions yet.'));
      body.replaceChildren(h('div', { class: 'rows' }, list.map((a) => h('div', { class: 'row' },
        h('span', { class: 'row-main' }, h('b', {}, `${ACTION[a.action] || a.action} ${a.action === 'purge_suspended' ? (a.note || '') : who(a.target)}`),
          h('small', {}, a.action === 'purge_suspended' ? `${when(a.at)} · automatic` : `${when(a.at)} · by ${a.admin || 'a removed admin'}${a.note ? ' · ' + a.note : ''}`))))));
    } catch (e) { failed(e); }
  }

  const PAINT = { overview, reports, people, admins, invites, log };
  function paintTabs() {
    tabs.replaceChildren(...TABS.map(([id, label, ic]) => h('button', { class: 'adm-tab' + (id === tab ? ' on' : ''), role: 'tab', 'aria-selected': String(id === tab),
      onclick: () => { tab = id; haptic(); paintTabs(); PAINT[tab](); } },
      h('span', { class: 'adm-tab-ic', html: icon(ic, 18) }), h('span', {}, label),
      id === 'reports' && openReports > 0 && h('span', { class: 'adm-badge', 'aria-label': `${openReports} open` }, String(openReports)))));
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
  async function reload() { await Srv.purgeDue().catch(() => 0); paintCounts(); paintSteps(); PAINT[tab](); }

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
