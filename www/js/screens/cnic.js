// The card check (D-125, D-126): both sides of the CNIC, with the live camera only, read on this phone. For now a trial
// for admins and testers, in Settings › Prototype controls. Nothing is saved or sent: see card.js.
import { h, icon, back, haptic } from '../dom.js';
import { S, mayUnlock } from '../store.js';
import { openReader, inPicture } from '../card.js';

const SIDES = {
  front: ['Front of the card', 'Your original card, not a copy. Fit it inside the frame.'],
  tilt: ['Now tilt it slowly', 'Left and right, then up and down. Keep the whole card in view.'],
  back: ['Now the back', 'Turn the card over. The square code must be sharp.'],
};
const WORDS = { number: 'CNIC number', gender: 'Gender and number agree', person: 'Same as in your profile', adult: '18 or older', dates: 'Dates make sense',
  current: 'Not expired', code: 'The code on the back matches the front', second: 'The number under the code matches',
  place: 'Everything is in its place', colour: 'In colour', shine: 'The flag and map change colour' };
const TELL = { ok: 'Yes', no: 'No', unread: 'Not read', unknown: 'New to us' };

// What to say, and which side to take again (null: none).
export function verdict({ steps: s, result, codeFound }) {
  if (result === 'ok') return ['Your card was read', 'Both sides agree, and the card has not expired.', null];
  if (s.current === 'no') return ['This card has expired', 'Please renew it with NADRA, then check the new one here.', null];
  if (s.adult === 'no') return ['Sukoon is for adults', 'The date of birth on this card is less than 18 years ago.', null];
  if (s.person === 'no') return ['This card does not fit your profile', 'The card and your profile say different things about being a woman or a man. Use your own card.', 'front'];
  if (result === 'no') return ['The two sides do not match', 'Take both sides of the same card. If they are, the picture may have been misread: try again in better light.', 'front'];
  // The limits are still guesses, and refused a genuine card (V-16): until they are set from real cards, nobody is refused.
  if (result === 'original') return ['Read, but not sure it is the original', 'The details agree. Sukoon is still learning to tell an original from a copy, so this is not held against your card. Please copy the test numbers below and send them to the team.', 'front'];
  if (s.number === 'unread' || s.dates === 'unread' || s.adult === 'unread' || s.current === 'unread') return ['The front was not clear', 'Hold the phone still, closer, and without glare.', 'front'];
  if (s.shine === 'unread' && s.code !== 'unread' && s.second !== 'unread') return ['Tilt the card a little more', 'Take the front again. Then tilt it slowly to each side, in good light, so that the flag and the map change colour.', 'front'];
  if (result === 'partly') return ['Your card was read', 'Something on it is new to Sukoon, such as another kind of code. That is not a problem with your card.', null];
  return ['The back was not clear', codeFound ? 'The number under the square code could not be read. Hold the phone still, and a little closer.' : 'The square code could not be read. Hold the phone still, and a little closer.', 'back'];
}

// One order to the torch at a time, in the order they were given: an order still on its way could turn it on again.
const orders = new WeakMap();
function torch(track, on) {
  const next = (orders.get(track) || Promise.resolve()).then(() => track.applyConstraints({ advanced: [{ torch: on }] })).catch(() => {});
  orders.set(track, next); return next;
}
let leaving = Promise.resolve();   // the last camera, still being let go: the next one waits for it
// Turn the torch off, wait for the phone to do it (not for ever), then let go of the camera.
async function letGo(stream) {
  for (const t of stream.getTracks()) {
    if (t.getCapabilities?.().torch) await Promise.race([torch(t, false), new Promise((ok) => setTimeout(ok, 1500))]);
    t.stop();
  }
}

export function Cnic() {
  const body = h('div', { class: 'scroll cn' });
  const el = h('section', { class: 'screen' },
    h('header', { class: 'top set-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#settings-testing'), html: icon('back') }), h('h1', { tabindex: '-1' }, 'Check my card')),
    body);
  let light = null;   // the phone's torch: null where there is none
  let opening = false;
  let reader = null, stream = null, shade = null, frontRead = null, tilted = null, gone = false;
  const said = { woman: 'F', man: 'M' }[S.profile.gender] || null;

  // The torch goes off first, and the camera only after that: on a real phone the light stayed on when the camera was
  // simply stopped, and the phone's own switch could not turn it off (V-16). Used for every way out.
  const stopCamera = () => { const was = stream; stream = null; shade?.remove(); shade = null; light = null; if (was) leaving = letGo(was); };
  const closeReader = () => { reader?.close(); reader = null; frontRead = tilted = null; };
  el.onHide = () => { gone = true; stopCamera(); closeReader(); document.removeEventListener('visibilitychange', away); };
  // The camera does not stay open behind another app.
  const away = () => { if (document.hidden && stream) { stopCamera(); intro(); } };
  document.addEventListener('visibilitychange', away);

  const say = (title, text, ...more) => { body.scrollTop = 0; body.replaceChildren(h('div', { class: 'cn-say', role: 'status' }, h('h2', {}, title), h('p', { class: 'lead' }, text)), ...more.filter(Boolean)); };
  const problem = (e) => {
    stopCamera(); closeReader(); if (gone) return;
    const no = e?.name === 'NotAllowedError', none = e?.name === 'NotFoundError';
    say(no ? 'Sukoon may not use the camera' : none ? 'No camera was found' : 'That did not work',
      no ? 'Allow the camera for Sukoon in Android’s settings, then come back.' : none ? 'The card can only be taken with a live camera.' : e?.message || 'Try again.',
      h('button', { class: 'btn btn-primary', onclick: intro }, 'Try again'));
  };

  function warm() {
    if (reader) return;
    const mine = reader = openReader();
    mine.ready.catch((e) => { if (mine === reader) problem(e.missing ? new Error('The card reader comes with the newest Android app. Update Sukoon, then try again.') : e); });
  }
  function intro() {
    if (!mayUnlock()) return say('Not open yet', 'The card check is being tried by admins and testers first.');
    warm();   // the reader starts while the person reads this
    say('Your card, read on your phone', 'Have your original CNIC ready, in good light. You take the front, tilt it for a few seconds, then take the back.',
      h('ul', { class: 'plain cn-plain' },
        h('li', {}, 'Your phone reads the card by itself, even without internet.'),
        h('li', {}, 'This is a trial: nothing is saved, and nothing is sent to anyone.'),
        h('li', {}, 'It checks that the two sides agree, that the card has not expired, and that it does not look like a copy. It cannot show that NADRA made the card.')),
      h('button', { class: 'btn btn-primary', onclick: () => take('front') }, 'Start'));
  }

  // What is in the frame now, with a little room around it, no wider than `most`.
  function grab(video, frame, room = 0.1, most = 4000) {
    const f = frame.getBoundingClientRect(), v = video.getBoundingClientRect();
    const { cut, corners } = inPicture({ x: f.x - v.x, y: f.y - v.y, width: f.width, height: f.height }, v, { width: video.videoWidth, height: video.videoHeight }, room);
    const k = Math.min(1, most / cut.width), c = document.createElement('canvas'); c.width = Math.round(cut.width * k); c.height = Math.round(cut.height * k);
    const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, cut.x, cut.y, cut.width, cut.height, 0, 0, c.width, c.height);
    const d = x.getImageData(0, 0, c.width, c.height); c.width = c.height = 0;
    return { pic: { data: d.data, width: d.width, height: d.height }, corners: corners.map((p) => p.map((q) => q * k)) };
  }
  // The card is tilted for some seconds while small pictures are taken: with the torch first, then without.
  const PICTURES = 28, EVERY = 210;
  async function film(video, frame) {
    const mine = shade, [title, hint] = SIDES.tilt, bar = h('i');
    mine.setAttribute('aria-label', title);
    mine.querySelector('.cn-top b').textContent = title; mine.querySelector('.cn-top p').textContent = hint;
    mine.querySelector('.cn-low').replaceChildren(h('div', { class: 'cn-film', role: 'status', 'aria-label': hint }, bar));
    frame.classList.add('tilt'); light?.(true);
    const pics = []; let corners = null;
    for (let i = 0; i < PICTURES; i++) {
      await new Promise((ok) => setTimeout(ok, i ? EVERY : 700));
      if (shade !== mine) return null;   // closed, or the front was not clear
      if (i === PICTURES / 2) light?.(false);
      const g = grab(video, frame, 0.25, 600); corners ??= g.corners; pics.push(g.pic);
      bar.style.transform = `scaleX(${(i + 1) / PICTURES})`;
    }
    return { pics, corners };
  }

  // The live camera, whole screen, with a frame the shape of a card. There is no way to choose a saved picture.
  async function take(side) {
    if (opening) return;   // a second tap must not open a second camera, which nothing would close
    opening = true;
    try {
      warm();
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      await leaving;
      stream ??= await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
      if (gone || !reader) return stopCamera();
      const [title, hint] = SIDES[side];
      const video = h('video', { autoplay: true, playsinline: true, muted: true }); video.muted = true; video.srcObject = stream;
      const frame = h('div', { class: 'cn-frame ' + side, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
      const press = h('button', { class: 'cn-press', 'aria-label': 'Take the picture', disabled: true });
      const track = stream.getVideoTracks()[0]; let lit = false;
      light = track.getCapabilities?.().torch ? (on) => torch(track, on) : null;
      const lamp = light && h('button', { class: 'cn-lamp', 'aria-pressed': 'false', onclick: () => { lit = !lit; lamp.setAttribute('aria-pressed', String(lit)); light(lit); } }, 'Light');
      shade?.remove();
      shade = h('div', { class: 'cn-cam', role: 'dialog', 'aria-label': title }, video, frame,
        h('div', { class: 'cn-top' }, h('button', { class: 'icon-btn', 'aria-label': 'Close the camera', onclick: () => { stopCamera(); closeReader(); intro(); }, html: icon('back') }), h('div', {}, h('b', {}, title), h('p', {}, hint))),
        h('div', { class: 'cn-low' }, press, lamp));
      el.append(shade);
      video.onloadeddata = () => { press.disabled = false; };
      video.play().catch(() => {});
      press.onclick = () => {
        press.disabled = true; haptic('light');
        const { pic, corners } = grab(video, frame);
        taken(side, pic, corners, video, frame);
      };
    } catch (e) { problem(e); } finally { opening = false; }
  }

  // The front is read while the person turns the card over, so there is less to wait for at the end.
  async function taken(side, pic, corners, video, frame) {
    const mine = reader;
    try {
      if (side === 'front') {
        frontRead = mine.front(pic, corners);
        // Not clear: say so at once, and not after the back has been taken too.
        frontRead.then((r) => { if (!r.read && !gone && mine === reader) { stopCamera(); closeReader(); unclear(); } }).catch(() => {});
        const f = await film(video, frame);
        if (!f || gone || mine !== reader) return;
        tilted = mine.tilt(f.pics, f.corners); tilted.catch(() => {});
        haptic('light');
        return take('back');
      }
      stopCamera();
      say('Reading your card…', 'This takes a few seconds. Nothing leaves your phone.', h('div', { class: 'cn-wait', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
      await frontRead; await tilted;
      const r = await mine.back(pic, corners, said);
      if (!gone && mine === reader) result(r);
    } catch (e) { if (!gone && mine === reader) problem(e); }
  }

  // For setting the limits during the trial: places, shares and counts. Nothing that is written on the card.
  async function copyNumbers(r, btn, which) {
    const pc = (p) => (p ? p.map((v) => Math.round(v * 100)).join(',') : '-'), n = r.numbers, t = n.tilt || {};
    const text = ['Sukoon card trial 0.25.2', 'this was ' + which, 'result ' + r.result, ...Object.entries(r.steps).map(([k, v]) => k + ' ' + v),
      `places: number ${pc(n.front.number)} born ${pc(n.front.born)} issued ${pc(n.front.issued)} expires ${pc(n.front.expires)}`, `code: ${n.code ? n.code.map(pc).join(' to ') : '-'}`,
      `colour ${Math.round(n.colour * 100)}`, `tilt: seen ${t.seen ?? '-'} leaned ${t.leaned?.toFixed(3) ?? '-'} changed ${t.changed ?? '-'} slightly ${t.slightly ?? '-'}`,
      `torch ${t.torch ?? '-'} plain ${t.plain ?? '-'} clear ${pc(t.clear == null ? null : [t.clear])} where ${t.where?.join(',') ?? '-'}`,
      `swing ${t.swing?.join(',') ?? '-'}`, ...(t.map || [])].join('\n');
    try { await navigator.clipboard.writeText(text); btn.textContent = 'Copied'; }
    catch { btn.replaceWith(h('pre', { class: 'cn-numbers' }, text)); }
  }
  const unclear = () => say('The front was not clear', 'Hold the phone still, closer, and without glare.',
    h('button', { class: 'btn btn-primary', onclick: () => take('front') }, 'Take the front again'));
  function result(r) {
    const [title, text, again] = verdict(r);
    haptic(r.result === 'ok' || r.result === 'partly' ? 'success' : 'light');
    // Only the back again: the front stays in the reader. Otherwise everything is forgotten now.
    if (again !== 'back') closeReader();
    say(title, text,
      h('ul', { class: 'cn-steps' }, Object.entries(r.steps).map(([k, v]) => h('li', { class: v }, h('span', {}, WORDS[k]), h('b', {}, TELL[v])))),
      again && h('button', { class: 'btn btn-primary', onclick: () => take(again) }, again === 'back' ? 'Take the back again' : 'Take the pictures again'),
      h('button', { class: 'btn btn-quiet', onclick: () => { closeReader(); back('#settings-testing'); } }, 'Done'),
      r.numbers && h('p', { class: 'fineprint' }, 'For the trial: which card was this? The test numbers are copied, without anything that is written on the card.'),
      r.numbers && h('button', { class: 'btn btn-quiet', onclick: (e) => copyNumbers(r, e.currentTarget, 'the original') }, 'Copy numbers: the original'),
      r.numbers && h('button', { class: 'btn btn-quiet', onclick: (e) => copyNumbers(r, e.currentTarget, 'a copy') }, 'Copy numbers: a copy'),
      h('p', { class: 'fineprint' }, 'A trial. Nothing was saved or sent. This is not a check by NADRA.'));
  }
  intro();
  return el;
}
