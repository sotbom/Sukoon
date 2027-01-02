// Watches the flag while the card is leaned to each side (D-128), away from the screen and next to the reader, which is
// busy with the front at that moment. Nothing that is written on the card is read here.
import { watcher } from './card-original.js';
import { flatten } from './card-reader.js';

let watch = null;
const WORK = {
  first: ({ pic, corners }) => { watch = watcher(pic, flatten(corners)); return true; },
  next: ({ pic }) => watch.next(pic),
  result: () => watch.result(),
};
self.onmessage = ({ data }) => {
  try { self.postMessage({ id: data.id, answer: WORK[data.what](data) }); }
  catch (e) { self.postMessage({ id: data.id, error: String(e?.message || e) }); }
};
