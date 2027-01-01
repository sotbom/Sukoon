// Builds the card test: ONE file that reads a CNIC in any browser with the internet off (D-125). Not part of the app.
//   cd tools/card-test && npm install && node build.mjs <where to write card-test.html>
import { readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const pack = (p) => gzipSync(readFileSync(here('node_modules/' + p)), { level: 9 }).toString('base64');
const module = (p) => readFileSync(here(p), 'utf8').replace(/^export /gm, '');
const parts = {
  ZXING: readFileSync(here('node_modules/zxing-wasm/dist/iife/reader/index.js'), 'utf8').replace(/<\/script/gi, '<\\/script').replace(/\/\/# sourceMappingURL=.*$/m, ''),
  CNIC: module('../../www/js/cnic.js'),
  READER: module('../../www/js/card-reader.js'),
  ORT: pack('onnxruntime-web/dist/ort.wasm.bundle.min.mjs'),
  ORTWASM: pack('onnxruntime-web/dist/ort-wasm-simd-threaded.wasm'),
  FIND: pack('paddle-ocr-onnx-models/models/ch_PP-OCRv4_det_infer.onnx'),
  READ: pack('paddle-ocr-onnx-models/models/en_PP-OCRv4_rec.onnx'),
  ZXWASM: pack('zxing-wasm/dist/reader/zxing_reader.wasm'),
};
let page = readFileSync(here('page.html'), 'utf8');
for (const [k, v] of Object.entries(parts)) {
  if (page.split(`/*${k}*/`).length !== 2) throw new Error(`The page needs one place for ${k}.`);
  page = page.replace(`/*${k}*/`, () => v);
}
const out = process.argv[2] || here('card-test.html');
writeFileSync(out, page);
console.log(out, (page.length / 1e6).toFixed(1) + ' MB');
