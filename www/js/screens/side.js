// Your side (0.11.0, D-96): a warned or suspended person replies once to each warning, and once to a suspension
// while it lasts, and may tag messages from any of their own conversations kept on this phone. The person is never
// told who reported them, so every conversation is offered, not only one. The server proves each tagged message it
// still has against the fingerprint kept when it was sent (supabase/23_smart_reports.sql); a message it no longer
// has goes as "could not be checked". The rules are the database's: the app only asks and shows.
// Everything here is shown as text only.
import { h, toast, sheet, haptic } from '../dom.js';
import { S } from '../store.js';
import * as Srv from '../server.js';
import { personById } from '../content/people.js';
import { SIDE_MAX, TAG_MAX, taggable, tagOf, warningFrom } from '../standing-words.js';

const fmt = (at) => new Date(at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });

// about: { warning: { id, message, at } } or { suspension: true }. Resolves true once it was sent.
export function sideSheet(about) {
  return new Promise((resolve) => {
    let sent = false;
    const text = h('textarea', { rows: 6, maxlength: SIDE_MAX, placeholder: 'What happened, in your own words. Calmly and honestly.', 'aria-label': 'Your side' });
    const left = h('small', { class: 'muted' });
    const paintLeft = () => { left.textContent = `${SIDE_MAX - text.value.length} characters left`; send.disabled = text.value.trim().length < 3; };
    const convs = taggable(S.shared, (id) => personById(id)?.handle);
    const chosen = new Map();                          // "pathId:id" -> the message to send
    const count = h('p', { class: 'small rp-count', 'aria-live': 'polite' });
    const list = h('div', { class: 'rp-list' });
    let at = convs.length ? convs[convs.length - 1].id : null;
    const chips = h('div', { class: 'rp-chips', role: 'radiogroup', 'aria-label': 'Conversation' });
    function paintTags() {
      chips.replaceChildren(...convs.map((c) => h('button', { type: 'button', class: 'rp-chip' + (c.id === at ? ' on' : ''), role: 'radio', 'aria-checked': String(c.id === at),
        onclick: () => { at = c.id; paintTags(); } }, c.name)));
      const c = convs.find((x) => x.id === at);
      list.replaceChildren(...(c ? c.msgs.map((m) => {
        const key = c.pathId + ':' + m.id;
        return h('button', { type: 'button', class: 'rp-msg ' + (m.mine ? 'me' : 'them') + (chosen.has(key) ? ' on' : ''), 'aria-pressed': String(chosen.has(key)),
          'aria-label': `${m.mine ? 'You' : c.name}: ${m.text}`,
          onclick: () => {
            if (chosen.has(key)) chosen.delete(key);
            else if (chosen.size >= TAG_MAX) return toast(`Tag at most ${TAG_MAX} messages.`);
            else chosen.set(key, tagOf(c.pathId, m));
            paintTags();
          } },
          h('small', {}, `${m.mine ? 'You' : c.name} · ${fmt(m.at)}`), h('span', {}, m.text));
      }) : []));
      count.textContent = !convs.length ? 'There are no conversations on this phone to tag messages from.'
        : chosen.size ? `${chosen.size} ${chosen.size === 1 ? 'message' : 'messages'} tagged. Tap a message again to untag it.`
          : 'Optional: tap the messages that show what happened. They go with your side.';
    }
    const send = h('button', { class: 'btn btn-primary', disabled: true }, 'Send my side');
    text.addEventListener('input', paintLeft);
    sheet((close) => {
      send.onclick = async () => {
        send.disabled = true;
        try { await Srv.sendAppeal(about.warning?.id || null, text.value.trim(), [...chosen.values()]); }
        catch (e) { send.disabled = false; return toast(e.message || 'That did not work. Try again.', 4500); }
        sent = true; haptic('success'); close();
        toast('Your side was sent. The Sukoon team will read it and answer you here.', 5000);
      };
      paintLeft(); paintTags();
      return h('div', { class: 'sheet-body wali-form side-sheet' },
        about.warning
          ? h('blockquote', { class: 'parting-words' }, about.warning.message)
          : h('p', { class: 'muted small' }, 'About your suspension. It keeps running while the team reads your side.'),
        h('p', { class: 'muted small' }, 'Only the people who look after Sukoon read this. You can send your side once, so take your time.'),
        h('label', { class: 'field' }, h('span', {}, 'Your side'), text), left,
        h('section', { class: 'rp-share' },
          h('b', {}, 'Tag the messages that matter'),
          h('p', { class: 'muted small' }, 'Each one is checked against what was really sent. Messages older than 30 days, which the server no longer keeps, are marked “could not be checked”.'),
          convs.length > 1 && chips, count, convs.length > 0 && list),
        send);
    }, { title: 'Your side', onDismiss: () => resolve(sent) });
  });
}

// Me › Messages from Sukoon: every warning and note, newest first, with "Give my side" where it is still possible.
export async function messagesSheet() {
  let list = [], standing = null;
  try { [list, standing] = await Promise.all([Srv.myWarnings(), Srv.myStanding().catch(() => null)]); }
  catch (e) { return toast(e.message || 'Could not reach the server.', 4500); }
  const items = list.map(warningFrom).filter(Boolean);
  sheet((close) => h('div', { class: 'sheet-body side-list' },
    standing?.suspended === true && h('article', { class: 'tk-msg side-item ban' },
      h('small', {}, 'Your suspension'),
      h('p', {}, 'Explore and conversations are closed for now.'),
      standing.appeal ? h('p', { class: 'muted small' }, standing.appeal === 'answered' ? 'Your side was answered.' : 'Your side was sent. The team will answer you here.')
        : h('button', { class: 'btn btn-quiet', onclick: async () => { close(); await sideSheet({ suspension: true }); } }, 'Give my side')),
    items.length ? items.map((w) => h('article', { class: 'tk-msg side-item' + (w.kind === 'note' ? ' note' : '') },
      h('small', {}, `${w.kind === 'note' ? 'Message' : w.withdrawn ? 'Warning, withdrawn' : 'Warning'} · ${new Date(w.at).toLocaleDateString([], { dateStyle: 'medium' })}`),
      h('p', {}, w.message),
      w.kind === 'warning' && (w.canReply
        ? h('button', { class: 'btn btn-quiet', onclick: async () => { close(); await sideSheet({ warning: w }); } }, 'Give my side')
        : h('p', { class: 'muted small' }, w.withdrawn ? 'This warning no longer counts.' : w.appeal === 'answered' ? 'Your side was answered.' : 'Your side was sent. The team will answer you here.'))))
      : !standing?.suspended && h('p', { class: 'muted' }, 'Nothing here. Messages from the Sukoon team would appear here.')),
  { title: 'Messages from Sukoon' });
}
