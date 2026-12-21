// Sends an update to Supabase and publishes it (D-109). Run by .github/workflows/publish-update.yml after
// tools/release-plan.mjs, with sukoon-web.zip (and sukoon-demo-latest.apk when an APK was built) in the current folder.
// Talks only to the Edge Function "release", with the token SUKOON_RELEASE_TOKEN. The Supabase secret key is never
// needed here (CLAUDE.md rule 3).
import { readFile } from 'node:fs/promises';
import { readNotes } from './release-plan.mjs';

const env = process.env;
const root = new URL('..', import.meta.url);
const cfg = await readFile(new URL('www/js/config.js', root), 'utf8');
const url = (cfg.match(/url:\s*'([^']+)'/) || [])[1], key = (cfg.match(/key:\s*'([^']+)'/) || [])[1];
const version = env.VERSION, token = env.RELEASE_TOKEN, withApk = env.WITH_APK === 'true';
if (!url || !key || !version || !token) { console.error('::error::Missing server address, version or SUKOON_RELEASE_TOKEN'); process.exit(1); }
const n = readNotes(await readFile(new URL(`release-notes/${version}.md`, root), 'utf8'));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// 1. Wait for step 31 (the merge that adds it runs the migration at about the same time as this workflow).
for (let i = 0; ; i++) {
  const r = await fetch(`${url}/rest/v1/app_releases?select=version&limit=1`, { headers: { apikey: key } }).catch(() => null);
  if (r?.ok) break;
  if (i >= 30) { console.error('::error::The table app_releases is not on the server (step 31). Check that the migration ran, then run this workflow again.'); process.exit(1); }
  console.log(`Waiting for step 31 on the server (${r ? r.status : 'no answer'})…`);
  await sleep(20000);
}

async function release(body) {
  const r = await fetch(`${url}/functions/v1/release`, {
    method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json', 'x-release-token': token }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (r.status === 401) { console.error('::error::The release token was refused: SUKOON_RELEASE_TOKEN (GitHub) and RELEASE_TOKEN (Supabase) must be the same text.'); process.exit(1); }
  if (r.status === 404 && !j.error) { console.error('::error::The Edge Function "release" is not deployed. See docs/APP_UPDATES.md, step 2.'); process.exit(1); }
  if (!r.ok) { console.error(`::error::The Edge Function "release" answered ${r.status}: ${JSON.stringify(j)}`); process.exit(1); }
  return j;
}

// 2. Upload addresses, 3. the files
const slots = await release({ action: 'prepare', version, web: true, apk: withApk });
const files = [['web', 'sukoon-web.zip', 'application/zip']];
if (withApk) files.push(['apk', 'sukoon-demo-latest.apk', 'application/vnd.android.package-archive']);
for (const [kind, file, type] of files) {
  const body = await readFile(file);
  const r = await fetch(slots[kind].url, { method: 'PUT', headers: { 'Content-Type': type, 'x-upsert': 'true' }, body });
  if (!r.ok) { console.error(`::error::Uploading ${file} failed: ${r.status} ${await r.text().catch(() => '')}`); process.exit(1); }
  console.log(`Uploaded ${file} (${body.length} bytes) to ${slots[kind].path}`);
}

// 4. Publish
const done = await release({ action: 'publish', version, notes: n.notes, native: Number(env.NATIVE) || 0, required: env.REQUIRED === 'true' });
console.log('Published:', JSON.stringify(done));

// 5. Check what a phone a step behind would now be offered
const r = await fetch(`${url}/rest/v1/rpc/app_update`, { method: 'POST', headers: { apikey: key, 'Content-Type': 'application/json' },
  body: JSON.stringify({ p_version: '0.0.0', p_native: 999 }) });
const offer = await r.json().catch(() => null);
if (offer?.version !== version) { console.error(`::error::The server offers ${offer?.version} instead of ${version}.`); process.exit(1); }
console.log(`Phones are now offered ${version}.`);
