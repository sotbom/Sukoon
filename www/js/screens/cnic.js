// The card check (D-125, D-126): both sides of the CNIC, with the live camera only, read on this phone. For now a trial
// for admins and testers, in Settings › Prototype controls. Nothing is saved or sent: see card.js.
import { h, icon, back, haptic } from '../dom.js';
import { S, mayUnlock } from '../store.js';
import { openReader, inPicture } from '../card.js';

const SIDES = {
  front: ['Front of the card', 'Fit the card inside the frame. Keep it flat, and away from bright light.'],
  back: ['Now the back', 'Turn the card over. The square code must be sharp.'],
};
const WORDS = { number: 'CNIC number', gender: 'Gender and number agree', person: 'Same as in your profile', adult: '18 or older', dates: 'Dates make sense',
  current: 'Not expired', code: 'The code on the back matches the front', second: 'The number under the code matches' };
const TELL = { ok: 'Yes', no: 'No', unread: 'Not read', unknown: 'New to us' };

// What to say, and which side to take again (null: none).
export function verdict({ steps: s, result, codeFound }) {
  if (result === 'ok') return ['Your card was read', 'Both sides agree, and the card has not expired.', null];
  if (s.current === 'no') return ['This card has expired', 'Please renew it with NADRA, then check the new one here.', null];
  if (s.adult === 'no') return ['Sukoon is for adults', 'The date of birth on this card is less than 18 years ago.', null];
  if (s.person === 'no') return ['This card does not fit your profile', 'The card and your profile say different things about being a woman or a man. Use your own card.', 'front'];
  if (result === 'no') return ['The two sides do not match', 'Take both sides of the same card. If they are, the picture may have been misread: try again in better light.', 'front'];
  if (s.number === 'unread' || s.dates === 'unread' || s.adult === 'unread' || s.current === 'unread') return ['The front was not clear', 'Hold the phone still, closer, and without glare.', 'front'];
  if (result === 'partly') return ['Your card was read', 'The code on the back is of a kind Sukoon does not know yet. That is not a problem with your card.', null];
  return ['The back was not clear', codeFound ? 'The number under the square code could not be read. Hold the phone still, and a little closer.' : 'The square code could not be read. Hold the phone still, and a little closer.', 'back'];
}

export function Cnic() {
  const body = h('div', { class: 'scroll cn' });
  const el = h('section', { class: 'screen' },
    h('header', { class: 'top set-top' },
      h('button', { class: 'icon-btn', 'aria-label': 'Back', onclick: () => back('#settings-testing'), html: icon('back') }), h('h1', { tabindex: '-1' }, 'Check my card')),
    body);
  let reader = null, stream = null, shade = null, frontRead = null, gone = false;
  const said = { woman: 'F', man: 'M' }[S.profile.gender] || null;

  const stopCamera = () => { stream?.getTracks().forEach((t) => t.stop()); stream = null; shade?.remove(); shade = null; };
  const closeReader = () => { reader?.close(); reader = null; frontRead = null; };
  el.onHide = () => { gone = true; stopCamera(); closeReader(); document.removeEventListener('visibilitychange', away); };
  // The camera does not stay open behind another app.
  const away = () => { if (document.hidden && stream) { stopCamera(); intro(); } };
  document.addEventListener('visibilitychange', away);

  const say = (title, text, ...more) => body.replaceChildren(h('div', { class: 'cn-say', role: 'status' }, h('h2', {}, title), h('p', { class: 'lead' }, text)), ...more.filter(Boolean));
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
    say('Two pictures, read on your phone', 'Have your CNIC ready, in good light. You take the front, then the back.',
      h('ul', { class: 'plain cn-plain' },
        h('li', {}, 'Your phone reads the card by itself, even without internet.'),
        h('li', {}, 'This is a trial: nothing is saved, and nothing is sent to anyone.'),
        h('li', {}, 'It checks that the two sides agree and that the card has not expired. It cannot show that NADRA made the card.')),
      h('button', { class: 'btn btn-primary', onclick: () => take('front') }, 'Start'));
  }

  // The live camera, whole screen, with a frame the shape of a card. There is no way to choose a saved picture.
  async function take(side) {
    try {
      warm();
      if (!navigator.mediaDevices?.getUserMedia) throw Object.assign(new Error(), { name: 'NotFoundError' });
      stream ??= await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 2560 }, height: { ideal: 1440 } } });
      if (gone || !reader) return stopCamera();
      const [title, hint] = SIDES[side];
      const video = h('video', { autoplay: true, playsinline: true, muted: true }); video.muted = true; video.srcObject = stream;
      const frame = h('div', { class: 'cn-frame ' + side, 'aria-hidden': 'true' }, h('i'), h('i'), h('i'), h('i'));
      const press = h('button', { class: 'cn-press', 'aria-label': 'Take the picture', disabled: true });
      const track = stream.getVideoTracks()[0]; let lit = false;
      const lamp = track.getCapabilities?.().torch && h('button', { class: 'cn-lamp', 'aria-pressed': 'false', onclick: () => { lit = !lit; lamp.setAttribute('aria-pressed', String(lit)); track.applyConstraints({ advanced: [{ torch: lit }] }).catch(() => {}); } }, 'Light');
      shade?.remove();
      shade = h('div', { class: 'cn-cam', role: 'dialog', 'aria-label': title }, video, frame,
        h('div', { class: 'cn-top' }, h('button', { class: 'icon-btn', 'aria-label': 'Close the camera', onclick: () => { stopCamera(); closeReader(); intro(); }, html: icon('back') }), h('div', {}, h('b', {}, title), h('p', {}, hint))),
        h('div', { class: 'cn-low' }, press, lamp));
      el.append(shade);
      video.onloadeddata = () => { press.disabled = false; };
      video.play().catch(() => {});
      press.onclick = () => {
        press.disabled = true; haptic('light');
        const f = frame.getBoundingClientRect(), v = video.getBoundingClientRect();
        const { cut, corners } = inPicture({ x: f.x - v.x, y: f.y - v.y, width: f.width, height: f.height }, v, { width: video.videoWidth, height: video.videoHeight });
        const c = document.createElement('canvas'); c.width = cut.width; c.height = cut.height;
        const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(video, cut.x, cut.y, cut.width, cut.height, 0, 0, cut.width, cut.height);
        const d = x.getImageData(0, 0, cut.width, cut.height); c.width = c.height = 0;
        taken(side, { data: d.data, width: d.width, height: d.height }, corners);
      };
    } catch (e) { problem(e); }
  }

  // The front is read while the person turns the card over, so there is less to wait for at the end.
  async function taken(side, pic, corners) {
    const mine = reader;
    try {
      if (side === 'front') {
        frontRead = mine.front(pic, corners);
        // Not clear: say so at once, and not after the back has been taken too.
        frontRead.then((r) => { if (!r.read && !gone && mine === reader) { stopCamera(); closeReader(); unclear(); } }).catch(() => {});
        return take('back');
      }
      stopCamera();
      say('Reading your card…', 'This takes a few seconds. Nothing leaves your phone.', h('div', { class: 'cn-wait', 'aria-hidden': 'true' }, h('i'), h('i'), h('i')));
      await frontRead;
      const r = await mine.back(pic, corners, said);
      if (!gone && mine === reader) result(r);
    } catch (e) { if (!gone && mine === reader) problem(e); }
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
      h('p', { class: 'fineprint' }, 'A trial. Nothing was saved or sent. This is not a check by NADRA.'));
  }
  intro();
  return el;
}
