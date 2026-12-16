// My photo, and "reveal faces, together" on a real introduction (0.8.2, D-61). No demo photos.
import { h, icon, back, go, refresh, confirmSheet, toast, sheet, haptic } from '../dom.js';
import * as Srv from '../server.js';
import { active } from '../live.js';
import * as Photo from '../photo.js';
import { guide } from '../guide.js';
import { GUIDE } from '../content/together.js';

// Me › My photo
export function Photos() {
  const live = active();
  const box = h('div', { class: 'my-photo', 'aria-live': 'polite' }, h('p', { class: 'muted' }, live ? 'Loading…' : ''));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Choose a photo' });
  const show = (data) => {
    box.replaceChildren(...(data
      ? [h('img', { src: data, alt: 'Your photo', width: 200, height: 200 }),
         h('button', { class: 'btn btn-quiet', onclick: () => file.click() }, 'Change my photo'),
         h('button', { class: 'btn-link', onclick: async () => {
           if (!(await confirmSheet({ title: 'Remove your photo?', body: 'It is deleted from the server, and every agreement to show it is withdrawn.', yes: 'Remove my photo' }))) return;
           try { await Photo.clearMine(); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
           toast('Your photo has been removed'); show(null);
         } }, 'Remove my photo')]
      : [h('div', { class: 'photo-locked' }, h('span', { html: icon('photo', 26) }), h('b', {}, 'No photo yet')),
         h('button', { class: 'btn btn-primary', onclick: () => file.click() }, 'Add my photo')]));
  };
  file.onchange = async () => {
    const f = file.files?.[0]; file.value = '';
    if (!f) return;
    let data;
    try { data = await Photo.shrink(f); } catch (e) { return toast(e.message, 4500); }
    if (!(await confirmSheet({ title: 'Use this photo?', body: 'It is stored on the server and shown to nobody until you and one person both agree. Changing it withdraws every agreement you gave.', yes: 'Use this photo' }))) return;
    try { await Photo.setMine(data); } catch (e) { return toast(e.message || 'That did not work. Try again.', 4500); }
    toast('Your photo is saved. Nobody sees it yet.'); show(data);
  };
  const el = h('section', { class: 'screen card-screen' },
    h('header', { class: 'top top-bar' }, h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#me'), html: icon('back') }), h('span', { class: 'top-title' }, 'My photo')),
    h('div', { class: 'scroll' },
      h('h1', { class: 'profile-title' }, 'A face, when you both choose.'),
      h('p', { class: 'lead' }, 'Add a clear, recent photo of yourself. It never appears in Explore. It is shown to one person only when you have both agreed, inside your shared path.'),
      live ? [box, file] : h('p', { class: 'note-card' }, 'Photos are for real introductions. Create your ID and password first (Me › Your ID), then add your photo.'),
      h('p', { class: 'fineprint' }, 'Stored as a small picture on the server, readable only through the rules in the database. Someone who has seen it may still remember it or have taken a screenshot.')));
  el.onShown = async () => {
    if (!live) return;
    try { show(await Photo.mine()); } catch (e) { box.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'Could not reach the server.')); }
  };
  return el;
}

// On a real shared path: reveal faces together. Whether they agreed is shown only when both faces appear.
export function livePhotoCard(p) {
  const block = h('div', { class: 'mu-card photo-reveal' },
    h('h2', {}, 'Reveal faces, together'),
    h('p', { class: 'muted' }, 'A separate choice for this introduction. Neither face is shown until you both agree.'),
    guide(GUIDE.photos));
  const body = h('div', { 'aria-live': 'polite' }, h('p', { class: 'muted small' }, 'Loading…'));
  block.append(body);
  const paint = (st) => {
    if (!st) return body.replaceChildren(h('p', { class: 'muted small' }, 'Photos are not available yet.'));
    const parts = [];
    if (st.revealed) {
      parts.push(h('div', { class: 'reveal-pair' },
        h('figure', {}, h('img', { src: st.theirPhoto, alt: `Photo of ${p.handle}`, width: 160, height: 160 }), h('figcaption', {}, p.handle))),
        h('p', { class: 'small muted' }, 'You both agreed. Either of you can withdraw, and both faces are hidden again.'),
        h('button', { class: 'btn-link rp-link', onclick: () => reportPhotoSheet(p, async () => paint(await Photo.state(p.pathId).catch(() => null))) }, 'Report this picture'));
    } else {
      parts.push(h('div', { class: 'photo-locked' }, h('span', { html: icon('lock', 26) }), h('b', {}, 'Both faces stay private'),
        h('p', { class: 'small muted' }, !st.hasMine ? 'Add your photo first.' : st.mineAgreed ? `You agreed. ${p.handle}’s face appears here if they agree too.` : 'Neither face is shown until you both agree.')));
    }
    if (!st.hasMine) parts.push(h('button', { class: 'btn btn-primary', onclick: () => go('#photos') }, 'Add my photo'));
    else if (!st.mineAgreed) parts.push(h('button', { class: 'btn btn-primary', onclick: async () => {
      if (!(await confirmSheet({ title: `Show your face to ${p.handle}?`, body: 'Only to this person, and only once they agree too. You may withdraw later, but what they have already seen cannot be unseen.', yes: 'Agree to reveal' }))) return;
      try { paint(await Photo.reveal(p.pathId, true)); } catch (e) { toast(e.message || 'That did not work. Try again.', 4500); }
    } }, 'Agree to reveal'));
    else parts.push(h('button', { class: 'btn btn-quiet', onclick: async () => {
      if (!(await confirmSheet({ title: 'Withdraw?', body: 'Both faces are hidden here at once.', yes: 'Withdraw' }))) return;
      try { paint(await Photo.reveal(p.pathId, false)); } catch (e) { toast(e.message || 'That did not work. Try again.', 4500); }
    } }, 'Withdraw my agreement'));
    body.replaceChildren(...parts);
  };
  Photo.state(p.pathId).then(paint).catch((e) => body.replaceChildren(h('p', { class: 'muted small' }, e.message || 'Could not reach the server.')));
  return block;
}

// Reporting a picture (0.11.0, D-96): only a face shown to me. The server keeps a copy with the report, and both faces
// are hidden here at once. Admins may remove it; its owner is never told who reported it.
const PHOTO_REASONS = [['not_them', 'It is not this person', 'Someone else’s face, a famous person, a drawing or a picture from the internet'],
  ['indecent', 'Indecent or sensitive', 'Immodest, offensive or not suitable here'],
  ['other', 'Something else', '']];
function reportPhotoSheet(p, after) {
  let choice = null;
  const note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Anything the team should know? (optional)', 'aria-label': 'Note' });
  sheet((close) => {
    const send = h('button', { class: 'btn btn-primary', disabled: true, onclick: async () => {
      send.disabled = true;
      try { await Srv.reportPhoto(p.pathId, choice, note.value.trim()); }
      catch (e) { send.disabled = false; return toast(e.message || 'That did not work. Try again.', 4500); }
      close(); haptic('success'); toast('Reported. Both faces are hidden here now. Thank you for telling us.', 4500); after();
    } }, 'Report the picture');
    return h('div', { class: 'sheet-body' },
      h('p', { class: 'muted small' }, `Only the people who run Sukoon see this. ${p.handle} is not told who reported it. A copy of the picture goes with your report, and both faces are hidden here at once.`),
      h('div', { class: 'stack', role: 'radiogroup', 'aria-label': 'Reason' }, PHOTO_REASONS.map(([k, label, hint]) => h('label', { class: 'row' },
        h('input', { type: 'radio', name: 'photo-why', value: k, onchange: () => { choice = k; send.disabled = false; } }),
        h('span', { class: 'row-main' }, h('b', {}, label), hint && h('small', {}, hint))))),
      note, send);
  }, { title: `Report ${p.handle}’s picture` });
}
