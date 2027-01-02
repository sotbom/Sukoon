// The card check, from the screen's side (D-125, D-126): starts the reader, hands it pictures, and gets back only the
// steps ('ok', 'no', 'unread', 'unknown'). The number, the dates and the words stay inside the reader (card-worker.js)
// and go when it is closed. Nothing is saved and nothing is sent.
//
// The reader's files (about 29 MB, 16 MB packed) are NOT part of www/, or every update would carry them. They are inside
// the APK (tools/card-files.mjs puts them there), and MainActivity hands them over at ./card-reader/ whichever update runs.
export const FILES = {
  ort: 'ort.wasm.bundle.min.mjs', wasm: 'ort-wasm-simd-threaded.wasm', find: 'find.onnx', read: 'read.onnx',
  zx: 'zxing-reader.js', zxWasm: 'zxing_reader.wasm',
};

async function fetchFiles() {
  const out = {};
  await Promise.all(Object.entries(FILES).map(async ([k, name]) => {
    const r = await fetch('./card-reader/' + name);
    if (!r.ok) throw Object.assign(new Error('The card reader is not in this version of Sukoon.'), { missing: true });
    out[k] = await r.arrayBuffer();
  }));
  return out;
}

// A worker that answers questions one at a time, in order.
function helper(url) {
  const worker = new Worker(url, { type: 'module' }), waiting = new Map(); let n = 0, closed = false;
  const fail = (m) => { for (const w of waiting.values()) w.no(new Error(m)); waiting.clear(); };
  worker.onmessage = ({ data }) => { const w = waiting.get(data.id); waiting.delete(data.id); if (w) data.error ? w.no(new Error(data.error)) : w.ok(data.answer); };
  worker.onerror = (e) => { e.preventDefault?.(); fail('The card reader stopped.'); };
  return {
    ask: (what, body = {}, move = []) => new Promise((ok, no) => {
      if (closed) return no(new Error('closed'));
      waiting.set(++n, { ok, no }); worker.postMessage({ id: n, what, ...body }, move);
    }),
    close: () => { closed = true; worker.terminate(); fail('closed'); },
  };
}

// -> { ready, front(pic, corners), tilt(what the watcher saw), back(pic, corners, said), close() }
export function openReader() {
  const { ask, close } = helper(new URL('./card-worker.js', import.meta.url));
  const ready = fetchFiles().then((files) => ask('start', { files }, Object.values(files)));
  ready.catch(() => {});   // told to whoever asks for a picture to be read
  const send = async (what, pic, corners, said) => { await ready; return ask(what, { pic, corners, said }, [pic.data.buffer]); };
  return {
    ready, close,
    front: (pic, corners) => send('front', pic, corners),
    tilt: async (seen) => { await ready; return ask('tilt', { seen }); },
    back: (pic, corners, said) => send('back', pic, corners, said),
  };
}

// Watches the card while the phone moves around it: first(pic, corners), then next(pic, corners of the frame) -> { seen, done, lean }, and result().
export function openWatcher() {
  const { ask, close } = helper(new URL('./card-tilt-worker.js', import.meta.url));
  return {
    first: (pic, corners) => ask('first', { pic, corners }, [pic.data.buffer]),
    next: (pic, frame) => ask('next', { pic, frame }, [pic.data.buffer]),
    result: () => ask('result'), close,
  };
}

// The frame on the screen -> the same place in the camera's picture. The picture fills the screen and is cut at the sides
// or at the top (object-fit: cover). `room` keeps a little more around the card.
export function inPicture(frame, screen, video, room = 0.1) {
  const k = Math.max(screen.width / video.width, screen.height / video.height);
  const dx = (screen.width - video.width * k) / 2, dy = (screen.height - video.height * k) / 2;
  const x = (frame.x - dx) / k, y = (frame.y - dy) / k, w = frame.width / k, h = frame.height / k;
  const l = Math.max(0, Math.floor(x - w * room)), t = Math.max(0, Math.floor(y - h * room));
  const r = Math.min(video.width, Math.ceil(x + w * (1 + room))), b = Math.min(video.height, Math.ceil(y + h * (1 + room)));
  const c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([p, q]) => [p - l, q - t]);
  return { cut: { x: l, y: t, width: r - l, height: b - t }, corners: c };
}
