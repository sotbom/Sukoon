// Supabase Edge Function "release" (v0.15.0, D-109): publishes an update of the app, with its patch notes.
// Called only by the GitHub workflow "Publish an app update" (.github/workflows/publish-update.yml), never by a phone.
//
// Two steps:
//   1. { action: 'prepare', version, web: true|false, apk: true|false }
//      -> { web: { path, url }, apk: { path, url } }: one-time upload addresses in the Storage bucket "app-updates".
//      The workflow sends the zip and the APK there (HTTP PUT).
//   2. { action: 'publish', version, notes, native, required }
//      The function downloads what was sent, works out each file's size and SHA-256 itself (it does not take them on
//      trust), and writes the row in public.app_releases. Phones see it at their next opening (public.app_update).
//      Then it removes the files of older releases: it keeps the newest 3, and the newest APK.
//
// Secrets (set by the owner in Supabase > Edge Functions > Secrets, never in this repo):
//   RELEASE_TOKEN   a long random text; the same text is the GitHub secret SUKOON_RELEASE_TOKEN.
// Provided by Supabase itself: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY.
// Deploy with "Verify JWT" OFF: the workflow has no Supabase sign-in. RELEASE_TOKEN is the gate. The Supabase secret
// key never leaves Supabase (CLAUDE.md rule 3).
//
// Replies: 200 { ok: true, ... } | 400 { error: 'bad' } | 401 { error: 'token' } | 404 { error: 'missing' } | 500 { error: 'server' }

export const BUCKET = 'app-updates';
export const KEEP = 3;
const VERSION = /^[0-9]{1,4}\.[0-9]{1,4}\.[0-9]{1,4}$/;

// Where each file of a version lives in the bucket.
export const paths = (version: string) => ({ web: `${version}/sukoon-web-${version}.zip`, apk: `${version}/sukoon-${version}.apk` });
export const versionParts = (v: string) => (VERSION.test(v) ? v.split('.').map(Number) : [0, 0, 0]);
export function newerFirst(a: string, b: string) {
  const x = versionParts(a), y = versionParts(b);
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return y[i] - x[i];
  return 0;
}

// The token, compared in constant time. An empty secret lets nothing through.
export function sameToken(given: unknown, secret: string) {
  if (typeof given !== 'string' || !secret || given.length !== secret.length) return false;
  let d = 0;
  for (let i = 0; i < secret.length; i++) d |= given.charCodeAt(i) ^ secret.charCodeAt(i);
  return d === 0;
}

// The request body -> what is needed, or null when anything is missing or odd. Kept free of imports, so Node can test it.
export function readRequest(body: any) {
  if (!body || typeof body !== 'object') return null;
  const version = String(body.version ?? '');
  if (!VERSION.test(version)) return null;
  if (body.action === 'prepare') {
    const web = body.web === true, apk = body.apk === true;
    if (!web && !apk) return null;
    return { action: 'prepare' as const, version, web, apk };
  }
  if (body.action === 'publish') {
    const notes = typeof body.notes === 'string' ? body.notes.replace(/\r\n?/g, '\n').trim() : '';
    if (!notes || notes.length > 4000) return null;
    const native = Number(body.native ?? 0);
    if (!Number.isInteger(native) || native < 0 || native > 999) return null;
    return { action: 'publish' as const, version, notes, native, required: body.required === true };
  }
  return null;
}

// Which version folders to empty: all but the newest KEEP, and never the one with the newest APK.
export function toPrune(folders: string[], newestApk: string | null) {
  const versions = folders.filter((f) => VERSION.test(f)).sort(newerFirst);
  return versions.slice(KEEP).filter((v) => v !== newestApk);
}

export async function sha256Hex(bytes: ArrayBuffer) {
  const d = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'apikey, authorization, content-type, x-client-info, x-release-token',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

async function handle(req: Request) {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return reply(405, { error: 'bad' });
  const env = (globalThis as any).Deno.env;
  if (!sameToken(req.headers.get('x-release-token'), env.get('RELEASE_TOKEN') || '')) return reply(401, { error: 'token' });
  const ask = readRequest(await req.json().catch(() => null));
  if (!ask) return reply(400, { error: 'bad' });

  const { createClient } = await import('npm:@supabase/supabase-js@2');
  const db = createClient(env.get('SUPABASE_URL'), env.get('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false } });
  const store = db.storage.from(BUCKET);
  const where = paths(ask.version);

  if (ask.action === 'prepare') {
    // step 31 makes the bucket; this is only in case the migration has not run yet
    await db.storage.createBucket(BUCKET, { public: true }).catch(() => {});
    const out: Record<string, unknown> = {};
    for (const kind of ['web', 'apk'] as const) {
      if (!ask[kind]) continue;
      const { data, error } = await store.createSignedUploadUrl(where[kind], { upsert: true });
      if (error || !data) return reply(500, { error: 'server', detail: String(error?.message || '') });
      out[kind] = { path: where[kind], url: data.signedUrl };
    }
    return reply(200, { ok: true, ...out });
  }

  // publish: look at what is really in the bucket
  const row: Record<string, unknown> = { version: ask.version, notes: ask.notes, native: ask.native, required: ask.required,
    web_url: null, web_sha256: null, web_bytes: null, apk_url: null, apk_sha256: null, apk_bytes: null, published_at: new Date().toISOString() };
  for (const kind of ['web', 'apk'] as const) {
    const { data } = await store.download(where[kind]);
    if (!data) continue;
    const bytes = await data.arrayBuffer();
    if (!bytes.byteLength) continue;
    row[`${kind}_url`] = store.getPublicUrl(where[kind]).data.publicUrl;
    row[`${kind}_sha256`] = await sha256Hex(bytes);
    row[`${kind}_bytes`] = bytes.byteLength;
  }
  if (!row.web_url && !row.apk_url) return reply(404, { error: 'missing' });
  const { error } = await db.from('app_releases').upsert(row, { onConflict: 'version' });
  if (error) return reply(500, { error: 'server', detail: String(error.message || '') });

  // tidy the bucket (a failure here does not undo the release)
  let pruned: string[] = [];
  try {
    const { data: apkRows } = await db.from('app_releases').select('version').not('apk_url', 'is', null);
    const newestApk = (apkRows || []).map((r: any) => r.version).sort(newerFirst)[0] || null;
    const { data: folders } = await store.list('', { limit: 1000 });
    pruned = toPrune((folders || []).map((f: any) => f.name), newestApk);
    for (const v of pruned) {
      const { data: files } = await store.list(v, { limit: 100 });
      const names = (files || []).map((f: any) => `${v}/${f.name}`);
      if (names.length) await store.remove(names);
    }
  } catch { /* next time */ }
  return reply(200, { ok: true, version: ask.version, web: !!row.web_url, apk: !!row.apk_url, web_sha256: row.web_sha256, apk_sha256: row.apk_sha256, pruned });
}

if ((globalThis as any).Deno?.serve) (globalThis as any).Deno.serve(handle);
