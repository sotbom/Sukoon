// What the workflow "Publish an app update" should do for this commit (D-109). Run by .github/workflows/publish-update.yml.
//
// A release is published when release-notes/<version>.md exists for the version in package.json, and that version is
// not yet on the server. The notes file is plain text, shown in the app as written (a line starting "- " is a point).
// If its first line is "required: yes", the update cannot be put aside in the app.
// An APK is built when package.json "nativeVersion" is higher than the newest published release's (the Android parts
// changed), when nothing is published yet, or when the person running the workflow asks for one.
import { readFile, appendFile } from 'node:fs/promises';

export function readNotes(text) {
  if (typeof text !== 'string') return null;
  let lines = text.replace(/\r\n?/g, '\n').split('\n');
  let required = false;
  if (/^\s*required\s*:\s*(yes|true)\s*$/i.test(lines[0] || '')) { required = true; lines = lines.slice(1); }
  const notes = lines.join('\n').trim();
  if (!notes || notes.length > 4000) return null;
  return { notes, required };
}

// pkg: package.json; brandVersion: www/js/content/brand.js; notesText: the notes file or null; published: true when the
// server already has this version; latestNative: the newest release's nativeVersion, or null when none; forceApk: asked.
export function plan({ pkg, brandVersion, notesText, published, latestNative, forceApk = false }) {
  const version = String(pkg?.version || '');
  if (!/^\d+\.\d+\.\d+$/.test(version)) return { publish: false, reason: `package.json version "${version}" is not three numbers` };
  if (brandVersion !== version) return { publish: false, error: true, reason: `www/js/content/brand.js says ${brandVersion}, package.json says ${version}: make them the same` };
  const native = Number(pkg.nativeVersion ?? 0);
  if (!Number.isInteger(native) || native < 0) return { publish: false, error: true, reason: 'package.json nativeVersion is not a whole number' };
  if (notesText == null) return { publish: false, reason: `no release-notes/${version}.md: nothing to publish` };
  const n = readNotes(notesText);
  if (!n) return { publish: false, error: true, reason: `release-notes/${version}.md is empty or longer than 4000 characters` };
  if (published) return { publish: false, reason: `${version} is already published` };
  if (latestNative != null && native < latestNative) return { publish: false, error: true, reason: `nativeVersion ${native} is lower than the published ${latestNative}` };
  const apk = !!forceApk || latestNative == null || native > latestNative;
  return { publish: true, version, native, apk, required: n.required, notes: n.notes };
}

async function main() {
  const root = new URL('..', import.meta.url);
  const pkg = JSON.parse(await readFile(new URL('package.json', root), 'utf8'));
  const brand = await readFile(new URL('www/js/content/brand.js', root), 'utf8');
  const brandVersion = (brand.match(/version:\s*'([^']+)'/) || [])[1] || '';
  const cfg = await readFile(new URL('www/js/config.js', root), 'utf8');
  const url = (cfg.match(/url:\s*'([^']+)'/) || [])[1], key = (cfg.match(/key:\s*'([^']+)'/) || [])[1];
  const notesText = await readFile(new URL(`release-notes/${pkg.version}.md`, root), 'utf8').catch(() => null);
  // What the server has (the table exists from step 31; before that, nothing is published)
  const get = async (q) => {
    const r = await fetch(`${url}/rest/v1/app_releases?${q}`, { headers: { apikey: key } });
    if (r.status === 404) return [];
    if (!r.ok) throw Error(`The server answered ${r.status} for app_releases`);
    return r.json();
  };
  const mine = await get(`select=version&version=eq.${encodeURIComponent(pkg.version)}`);
  const rows = await get('select=version,native&order=published_at.desc&limit=50');
  const latestNative = rows.length ? Math.max(...rows.map((r) => Number(r.native) || 0)) : null;
  const p = plan({ pkg, brandVersion, notesText, published: mine.length > 0, latestNative, forceApk: process.env.FORCE_APK === 'true' });
  console.log(JSON.stringify({ ...p, notes: p.notes ? `${p.notes.length} characters` : undefined }, null, 2));
  if (process.env.GITHUB_OUTPUT) {
    await appendFile(process.env.GITHUB_OUTPUT, `publish=${p.publish}\nversion=${p.version || ''}\nnative=${p.native ?? 0}\napk=${!!p.apk}\nrequired=${!!p.required}\n`);
  }
  if (p.error) { console.error(`::error::${p.reason}`); process.exit(1); }
  if (!p.publish) console.log(`::notice::${p.reason}`);
}
if (import.meta.url === `file://${process.argv[1]}`) await main();
