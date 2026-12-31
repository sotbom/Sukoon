// My photo, and the shared photo on a real introduction (0.8.2, D-61; like a profile photo from 0.13.1, D-103).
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
      live ? [box, file] : h('p', { class: 'note-card' }, 'Photos are for real introductions. Create your ID and password first (Settings › Account and lock), then add your photo.'),
      h('p', { class: 'fineprint' }, 'Kept as a small picture on the server, and shown to nobody until you both agree. Remember: a person who has seen your photo may remember it, or may have kept a copy.')));
  el.onShown = async () => {
    if (!live) return;
    try { show(await Photo.mine()); } catch (e) { box.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'Could not reach the server.')); }
  };
  return el;
}

// The shared photo (0.13.1, D-103), like a profile photo: asked once at the end of the seven lights, then a switch
// at the top of the conversation. A face shows only when both said yes (the database decides, migrations/…_step_28_photo_profile.sql);
// whether the other said yes is never shown on its own.
const yesNote = (p) => ({ title: `Show your photo to ${p.handle}?`,
  body: `Only ${p.handle} will see it, and only if they say yes too. Then each of you sees the other’s photo at the top of your conversation. You can turn it off at any time, and both photos are hidden at once, but what they have already seen cannot be unseen.`,
  yes: 'Yes, show my photo' });
const offNote = (p) => ({ title: 'Hide the photos?',
  body: `Both photos are hidden at once, yours and ${p.handle}’s. They see that the photos are hidden, not who turned them off. You can turn them on again later.`,
  yes: 'Hide the photos' });

// Tap a face: see it large, with a way to report it.
export function photoViewer(p, data, after) {
  sheet((close) => h('div', { class: 'sheet-body pv' },
    h('img', { class: 'pv-img', src: data, alt: `Photo of ${p.handle}` }),
    h('p', { class: 'small muted' }, 'Either of you can hide both photos at any time, from the top of your conversation.'),
    h('button', { class: 'btn-link rp-link', onclick: () => { close(); reportPhotoSheet(p, after); } }, 'Report this picture')), { title: p.handle });
}

// On the shared path, once the seven lights are lit: the one question, then where it stands.
export function photoAskCard(p, { chatOpen = false, asked = false, onAsked = () => {} } = {}) {
  const block = h('div', { class: 'mu-card photo-reveal' }, h('h2', {}, 'Your photo'));
  const body = h('div', { 'aria-live': 'polite' }, h('p', { class: 'muted small' }, 'Loading…'));
  block.append(body);
  const load = () => Photo.current(p.pathId).then(paint).catch((e) => body.replaceChildren(h('p', { class: 'muted small' }, e.message || 'Could not reach the server.')));
  const set = async (yes) => {
    try { paint(await Photo.reveal(p.pathId, yes)); } catch (e) { toast(e.message || 'That did not work. Try again.', 4500); }
  };
  const later = chatOpen ? 'You can turn it on whenever you like, at the top of your conversation.'
    : 'Once your conversation opens, you can turn it on there whenever you like.';
  const paint = (st) => {
    if (!st) return body.replaceChildren(h('p', { class: 'muted small' }, 'Photos are not available yet.'));
    if (!asked && !st.mineAgreed) {
      return body.replaceChildren(
        h('p', { class: 'stage-q' }, `Would you like to show your photo to ${p.handle}?`),
        h('p', { class: 'muted small' }, 'If you both say yes, each of you sees the other’s photo, here and at the top of your conversation, like a profile photo.'),
        guide(GUIDE.photos),
        st.hasMine
          ? h('button', { class: 'btn btn-primary', onclick: async () => {
            if (!(await confirmSheet(yesNote(p)))) return;
            asked = true; onAsked(); await set(true);
          } }, 'Yes, if they agree too')
          : h('button', { class: 'btn btn-primary', onclick: () => go('#photos') }, 'Add my photo first'),
        h('p', { class: 'stage-private', html: icon('lock', 14) + '<span>Your answer is private. They learn it only if theirs is also yes.</span>' }),
        h('button', { class: 'btn btn-quiet', onclick: () => { asked = true; onAsked(); toast(later, 4500); load(); } }, 'Not now'));
    }
    if (st.revealed) {
      const face = h('button', { class: 'pv-face', 'aria-label': `See ${p.handle}’s photo`, onclick: () => photoViewer(p, st.theirPhoto, load) },
        h('img', { src: st.theirPhoto, alt: '', width: 96, height: 96 }));
      return body.replaceChildren(h('div', { class: 'pv-row' }, face,
        h('p', { class: 'small' }, h('b', {}, 'You can see each other’s photos.'), h('br'), h('span', { class: 'muted' }, 'Tap to see it large.'))),
        h('button', { class: 'btn-link', onclick: async () => { if (await confirmSheet(offNote(p))) set(false); } }, 'Hide the photos'));
    }
    if (st.mineAgreed) {
      return body.replaceChildren(h('div', { class: 'photo-locked' }, h('span', { html: icon('lock', 26) }), h('b', {}, 'You said yes'),
        h('p', { class: 'small muted' }, `${p.handle}’s photo appears here if they say yes too.`)),
        h('button', { class: 'btn-link', onclick: () => set(false) }, 'Take back my yes'));
    }
    body.replaceChildren(h('p', { class: 'muted small' }, 'You chose not to share photos for now. ' + later),
      !st.hasMine && h('button', { class: 'btn-link', onclick: () => go('#photos') }, 'Add my photo'));
  };
  load();
  return block;
}

// In the conversation: their face as the profile photo, and a switch to share mine. `onNews(text)` puts a quiet line
// in the conversation when the photos appear or are hidden again.
export function chatPhoto(p, av, { onNews = () => {}, isOpen = () => true } = {}) {
  const sw = h('input', { type: 'checkbox', class: 'switch', 'aria-label': `Show my photo to ${p.handle}` });
  const label = h('small', {});
  const row = h('label', { class: 'ch-photo', hidden: true }, h('span', { class: 'ch-photo-t' }, h('b', {}, 'Share photos'), label), sw);
  const plain = av.innerHTML;
  let st = null, timer = null, dead = false, busy = false;
  const paint = (next) => {
    const was = st?.revealed;
    st = next;
    if (!st) { row.hidden = true; return; }
    if (was !== undefined && was !== st.revealed) onNews(st.revealed ? `You can now see each other’s photos. Tap ${p.handle}’s picture at the top.` : 'The photos are hidden again.');
    av.classList.toggle('has-face', st.revealed);
    if (st.revealed) av.replaceChildren(h('img', { src: st.theirPhoto, alt: '' }));
    else av.innerHTML = plain;
    av.setAttribute('aria-label', st.revealed ? `See ${p.handle}’s photo` : `${p.handle} has not shared a photo with you`);
    row.hidden = !isOpen() && !st.mineAgreed;
    sw.checked = st.mineAgreed;
    label.textContent = st.revealed ? 'On. You see each other’s photos.' : st.mineAgreed ? `On. ${p.handle}’s photo shows if they turn it on too.` : 'Off';
  };
  const load = async () => { try { paint(await Photo.current(p.pathId)); } catch { /* offline: try again next time */ } };
  av.addEventListener('click', () => { if (st?.revealed) photoViewer(p, st.theirPhoto, load); });
  sw.addEventListener('change', async () => {
    const want = sw.checked;
    sw.checked = !want;   // until confirmed
    if (busy || !st) return;
    if (want && !st.hasMine) {
      if (await confirmSheet({ title: 'Add your photo first', body: 'Add a clear, recent photo of yourself in Me › My photo, then come back and turn this on.', yes: 'Add my photo' })) go('#photos');
      return;
    }
    if (!(await confirmSheet(want ? yesNote(p) : offNote(p)))) return;
    busy = true;
    try { paint(await Photo.reveal(p.pathId, want)); haptic(); } catch (e) { toast(e.message || 'That did not work. Try again.', 4500); }
    busy = false;
  });
  const tick = async () => { if (dead) return; await load(); if (!dead) timer = setTimeout(tick, 30000); };
  return { row, start: () => { timer = setTimeout(tick, 200); }, stop: () => { dead = true; clearTimeout(timer); }, refresh: load };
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
