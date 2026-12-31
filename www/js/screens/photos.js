// My photos, and the shared photos on a real introduction (0.8.2, D-61; like a profile photo from 0.13.1, D-103).
import { h, icon, back, go, refresh, confirmSheet, toast, sheet, haptic } from '../dom.js';
import * as Srv from '../server.js';
import { active } from '../live.js';
import * as Photo from '../photo.js';
import { guide } from '../guide.js';
import { GUIDE } from '../content/together.js';

// Me › the camera on my picture: three photos of the same person (0.22.0, D-120). One picture is easy to flatter;
// three from different angles are not. The main one comes first; all three are needed before any is shown.
const PLACES = [
  { name: 'Main photo', hint: 'Your face, clearly, looking at the camera.' },
  { name: 'From the side', hint: 'Turn your head a little, in daylight.' },
  { name: 'Another day', hint: 'Another place, from a little further back.' },
];
const DELETED = 'All of them are deleted from the server, and every agreement to show them is withdrawn.';
export function Photos() {
  const live = active();
  const box = h('div', { class: 'my-photos', 'aria-live': 'polite' }, live && h('p', { class: 'muted' }, 'Loading…'));
  const file = h('input', { type: 'file', accept: 'image/*', hidden: true, 'aria-label': 'Choose a photo' });
  let slot = 1;
  const choose = (n) => { slot = n; file.click(); };
  const failed = (e) => toast(e.message || 'That did not work. Try again.', 4500);

  function open(n, data) {
    sheet((close) => h('div', { class: 'sheet-body' },
      h('img', { class: 'pv-img', src: data, alt: PLACES[n - 1].name }),
      h('button', { class: 'btn btn-primary', onclick: () => { close(); choose(n); } }, 'Choose another picture'),
      n > 1 && h('button', { class: 'btn btn-quiet', onclick: async () => {
        close();
        try { show(await Photo.makeMain(n)); toast('This is your main photo now'); } catch (e) { failed(e); }
      } }, 'Make this my main photo')), { title: PLACES[n - 1].name });
  }
  function show(three) {
    const n = three.filter(Boolean).length;
    const place = (p, i) => {
      const data = three[i], wait = !data && i > 0 && !three[0];
      return h('button', { class: `mp mp-${i + 1}` + (data ? ' has' : ''), disabled: wait, 'aria-label': data ? `${p.name}: see or change it` : `Add: ${p.name}`, onclick: () => (data ? open(i + 1, data) : choose(i + 1)) },
        data ? h('img', { src: data, alt: '' }) : h('span', { class: 'mp-add', html: icon(wait ? 'lock' : 'plus', i ? 20 : 26) }),
        h('span', { class: 'mp-name' }, h('b', {}, p.name), !data && h('small', {}, p.hint)));
    };
    box.replaceChildren(...[
      h('div', { class: 'mp-grid' }, PLACES.map(place)),
      h('div', { class: 'mp-count', role: 'status' },
        h('span', { class: 'mp-dots', 'aria-hidden': 'true' }, three.map((d) => h('i', { class: d ? 'on' : '' }))),
        h('p', {}, h('b', {}, n === 3 ? 'All three are here.' : `${n} of 3 added.`), ' ',
          n === 3 ? 'Nobody sees them until you and one person both agree.' : `${n ? '' : 'Start with your main photo. '}You need all three before you send interest in Explore.`)),
      n > 0 && h('button', { class: 'btn-link mp-remove', onclick: async () => {
        if (!(await confirmSheet({ title: n > 1 ? 'Remove your photos?' : 'Remove your photo?', body: DELETED, yes: n > 1 ? 'Remove my photos' : 'Remove my photo', danger: true }))) return;
        try { show(await Photo.clearMine()); toast('Your photos have been removed'); } catch (e) { failed(e); }
      } }, n > 1 ? 'Remove my photos' : 'Remove my photo')].filter(Boolean));
  }
  // Look at it once before it leaves the phone.
  const useThis = (n, data) => new Promise((resolve) => {
    let yes = false;
    sheet((close) => h('div', { class: 'sheet-body' },
      h('img', { class: 'pv-img', src: data, alt: 'The picture you chose' }),
      h('p', { class: 'muted small' }, 'Is it you, recent, and without a filter? It is stored on the server and shown to nobody until you and one person both agree. A new picture withdraws every agreement you gave.'),
      h('button', { class: 'btn btn-primary', onclick: () => { yes = true; close(); } }, 'Use this photo'),
      h('button', { class: 'btn btn-quiet', onclick: () => close() }, 'Cancel')), { title: PLACES[n - 1].name, onDismiss: () => resolve(yes) });
  });
  file.onchange = async () => {
    const f = file.files?.[0], n = slot; file.value = '';
    if (!f) return;
    let data;
    try { data = await Photo.shrink(f); } catch (e) { return toast(e.message, 4500); }
    if (!(await useThis(n, data))) return;
    try { show(await Photo.setMine(n, data)); } catch (e) { return failed(e); }
    haptic('success');
    toast(Photo.myCount() === 3 ? 'All three are saved. Nobody sees them yet.' : 'Saved. Nobody sees it yet.');
  };
  const el = h('section', { class: 'screen card-screen' },
    h('header', { class: 'top top-bar' }, h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#me'), html: icon('back') }), h('span', { class: 'top-title' }, 'My photos')),
    h('div', { class: 'scroll' },
      h('h1', { class: 'profile-title' }, 'The real you, three times.'),
      h('p', { class: 'lead' }, 'Three recent photos of you, from different angles, so that nobody is surprised when your families meet. No filters, no editing, and only you in the picture.'),
      live ? [box, file] : h('p', { class: 'note-card' }, 'Photos are for real introductions. Create your ID and password first (Settings › Account and lock), then add your photos.'),
      h('p', { class: 'fineprint' }, 'Your photos never appear in Explore. They are kept small on the server, and shown to one person only when you have both agreed. Remember: a person who has seen your photos may remember them, or may have kept a copy.')));
  el.onShown = async () => {
    if (!live) return;
    try { show(await Photo.mine()); } catch (e) { box.replaceChildren(h('p', { class: 'lock-msg' }, e.message || 'Could not reach the server.')); }
  };
  return el;
}

// The shared photo (0.13.1, D-103), like a profile photo: asked once at the end of the seven lights, then a switch
// at the top of the conversation. A face shows only when both said yes (the database decides, migrations/…_step_28_photo_profile.sql);
// whether the other said yes is never shown on its own.
const yesNote = (p) => ({ title: `Show your photos to ${p.handle}?`,
  body: `Only ${p.handle} will see them, and only if they say yes too. Then each of you sees the other’s three photos, with the main one at the top of your conversation. You can turn it off at any time, and both photos are hidden at once, but what they have already seen cannot be unseen.`,
  yes: 'Yes, show my photos' });
const offNote = (p) => ({ title: 'Hide the photos?',
  body: `Both photos are hidden at once, yours and ${p.handle}’s. They see that the photos are hidden, not who turned them off. You can turn them on again later.`,
  yes: 'Hide the photos' });

// Tap a face: see it large, swipe through all three, with a way to report the one on screen.
// photos: [{ slot, data }], as photo.js gives them.
export function photoViewer(p, photos, after) {
  let at = 0;
  const dots = h('div', { class: 'pv-dots', 'aria-hidden': 'true' }, photos.map((_, i) => h('i', { class: i ? '' : 'on' })));
  const strip = h('div', { class: 'pv-strip', role: 'group', 'aria-label': `Photos of ${p.handle}`, tabindex: '0', onscroll: () => {
    at = Math.min(photos.length - 1, Math.max(0, Math.round(strip.scrollLeft / strip.clientWidth)));
    [...dots.children].forEach((d, i) => d.classList.toggle('on', i === at));
  } }, photos.map((x, i) => h('img', { class: 'pv-img', src: x.data, alt: `Photo ${i + 1} of ${photos.length} of ${p.handle}` })));
  sheet((close) => h('div', { class: 'sheet-body pv' },
    strip, photos.length > 1 && dots,
    h('p', { class: 'small muted' }, 'Either of you can hide the photos at any time, from the top of your conversation.'),
    h('button', { class: 'btn-link rp-link', onclick: () => { const slot = photos[at].slot; close(); reportPhotoSheet(p, slot, after); } }, 'Report this picture')), { title: p.handle });
}

// On the shared path, once the seven lights are lit: the one question, then where it stands.
export function photoAskCard(p, { chatOpen = false, asked = false, onAsked = () => {} } = {}) {
  const block = h('div', { class: 'mu-card photo-reveal' }, h('h2', {}, 'Your photos'));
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
        h('p', { class: 'stage-q' }, `Would you like to show your photos to ${p.handle}?`),
        h('p', { class: 'muted small' }, 'If you both say yes, each of you sees the other’s photos, here and at the top of your conversation, like a profile photo.'),
        guide(GUIDE.photos),
        st.hasMine
          ? h('button', { class: 'btn btn-primary', onclick: async () => {
            if (!(await confirmSheet(yesNote(p)))) return;
            asked = true; onAsked(); await set(true);
          } }, 'Yes, if they agree too')
          : h('button', { class: 'btn btn-primary', onclick: () => go('#photos') }, st.myCount ? `Add ${3 - st.myCount === 1 ? 'one more photo' : 'two more photos'} first` : 'Add my three photos first'),
        h('p', { class: 'stage-private', html: icon('lock', 14) + '<span>Your answer is private. They learn it only if theirs is also yes.</span>' }),
        h('button', { class: 'btn btn-quiet', onclick: () => { asked = true; onAsked(); toast(later, 4500); load(); } }, 'Not now'));
    }
    if (st.revealed) {
      const face = h('button', { class: 'pv-face', 'aria-label': `See ${p.handle}’s photo`, onclick: () => photoViewer(p, st.theirPhotos, load) },
        h('img', { src: st.theirPhoto, alt: '', width: 96, height: 96 }));
      return body.replaceChildren(h('div', { class: 'pv-row' }, face,
        h('p', { class: 'small' }, h('b', {}, 'You can see each other’s photos.'), h('br'), h('span', { class: 'muted' }, 'Tap to see them large.'))),
        h('button', { class: 'btn-link', onclick: async () => { if (await confirmSheet(offNote(p))) set(false); } }, 'Hide the photos'));
    }
    if (st.mineAgreed) {
      return body.replaceChildren(h('div', { class: 'photo-locked' }, h('span', { html: icon('lock', 26) }), h('b', {}, 'You said yes'),
        h('p', { class: 'small muted' }, `${p.handle}’s photos appear here if they say yes too.`)),
        h('button', { class: 'btn-link', onclick: () => set(false) }, 'Take back my yes'));
    }
    body.replaceChildren(h('p', { class: 'muted small' }, 'You chose not to share photos for now. ' + later),
      !st.hasMine && h('button', { class: 'btn-link', onclick: () => go('#photos') }, st.myCount ? 'Finish adding my photos' : 'Add my photos'));
  };
  load();
  return block;
}

// In the conversation: their face as the profile photo, and a switch to share mine. `onNews(text)` puts a quiet line
// in the conversation when the photos appear or are hidden again.
export function chatPhoto(p, av, { onNews = () => {}, isOpen = () => true } = {}) {
  const sw = h('input', { type: 'checkbox', class: 'switch', 'aria-label': `Show my photos to ${p.handle}` });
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
    label.textContent = st.revealed ? 'On. You see each other’s photos.' : st.mineAgreed ? `On. ${p.handle}’s photos show if they turn it on too.` : 'Off';
  };
  const load = async () => { try { paint(await Photo.current(p.pathId)); } catch { /* offline: try again next time */ } };
  av.addEventListener('click', () => { if (st?.revealed) photoViewer(p, st.theirPhotos, load); });
  sw.addEventListener('change', async () => {
    const want = sw.checked;
    sw.checked = !want;   // until confirmed
    if (busy || !st) return;
    if (want && !st.hasMine) {
      if (await confirmSheet({ title: st.myCount ? 'Finish your photos first' : 'Add your photos first', body: 'It takes three recent photos of yourself, from different angles. Add them, then come back and turn this on.', yes: st.myCount ? 'Finish my photos' : 'Add my photos' })) go('#photos');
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
function reportPhotoSheet(p, slot, after) {
  let choice = null;
  const note = h('textarea', { rows: 3, maxlength: 1000, placeholder: 'Anything the team should know? (optional)', 'aria-label': 'Note' });
  sheet((close) => {
    const send = h('button', { class: 'btn btn-primary', disabled: true, onclick: async () => {
      send.disabled = true;
      try { await Srv.reportPhoto(p.pathId, choice, note.value.trim(), slot); }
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
