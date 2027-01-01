// Puts the card reader's files (D-126) in a folder: PaddleOCR's models, ONNX Runtime and the code reader. They go inside the
// APK (configure-android.mjs) and never into www/, so that a live update stays small.
//   node tools/card-files.mjs <folder>        needs: npm ci --prefix tools/card-test
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { FILES } from '../www/js/card.js';
const FROM = {
  ort: 'onnxruntime-web/dist/ort.wasm.bundle.min.mjs', wasm: 'onnxruntime-web/dist/ort-wasm-simd-threaded.wasm',
  find: 'paddle-ocr-onnx-models/models/ch_PP-OCRv4_det_infer.onnx', read: 'paddle-ocr-onnx-models/models/en_PP-OCRv4_rec.onnx',
  zx: 'zxing-wasm/dist/iife/reader/index.js', zxWasm: 'zxing-wasm/dist/reader/zxing_reader.wasm',
};
export function copyCardFiles(folder) {
  mkdirSync(folder, { recursive: true });
  for (const [k, name] of Object.entries(FILES)) copyFileSync(fileURLToPath(new URL('./card-test/node_modules/' + FROM[k], import.meta.url)), resolve(folder, name));
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) { copyCardFiles(resolve(process.argv[2] || 'card-reader')); console.log('Card reader files copied.'); }
