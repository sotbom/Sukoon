// Makes the folder a person copies to their own computer: the tool, the app's reader code and the reader's files.
//   npm ci --prefix tools/card-test && node tools/card-train/pack.mjs <folder>
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { copyCardFiles } from '../card-files.mjs';
const here = (p) => fileURLToPath(new URL(p, import.meta.url)), out = resolve(process.argv[2] || 'sukoon-card-training');
mkdirSync(resolve(out, 'app'), { recursive: true });
for (const f of ['0-try-made-up-cards.bat', '1-install.bat', '2-open.bat', 'READ-ME-FIRST.txt', 'requirements.txt', 'NOTICES.txt', 'card_train.py', 'page.py', 'page.html', 'page.js', 'pretend.py', 'backbone.onnx', 'face.onnx']) copyFileSync(here(f), resolve(out, f));
for (const f of ['card-reader.js', 'cnic.js', 'card.js']) copyFileSync(here('../../www/js/' + f), resolve(out, 'app', f));
copyCardFiles(resolve(out, 'reader'));
console.log('Packed in', out);
