// Builds the card test: ONE file that reads a CNIC in any browser with the internet off (D-125). Not part of the app.
//   cd tools/card-test && npm install && node build.mjs <where to write card-test.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const text = (p) => readFileSync(here('node_modules/' + p), 'utf8');
const b64 = (p) => readFileSync(here('node_modules/' + p)).toString('base64');
const script = (s) => s.replace(/<\/script/gi, '<\\/script').replace(/\/\/# sourceMappingURL=.*$/m, '');
const parts = {
  TESSERACT: script(text('tesseract.js/dist/tesseract.min.js')),
  ZXING: script(text('zxing-wasm/dist/iife/reader/index.js')),
  CNIC: readFileSync(here('../../www/js/cnic.js'), 'utf8').replace(/^export /gm, ''),
  WORKER: b64('tesseract.js/dist/worker.min.js'),
  CORE: b64('tesseract.js-core/tesseract-core-lstm.wasm.js'),
  ENG: b64('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz'),
  ZXWASM: b64('zxing-wasm/dist/reader/zxing_reader.wasm'),
};
let page = readFileSync(here('page.html'), 'utf8');
for (const [k, v] of Object.entries(parts)) {
  if (page.split(`/*${k}*/`).length !== 2) throw new Error(`The page needs one place for ${k}.`);
  page = page.replace(`/*${k}*/`, () => v);
}
const out = process.argv[2] || here('card-test.html');
writeFileSync(out, page);
console.log(out, (page.length / 1e6).toFixed(1) + ' MB');
