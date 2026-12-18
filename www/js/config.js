// Where the app's server lives. Both values are public by design: the database's own rules
// (supabase/01_foundation.sql) decide what a signed-in person may read or change.
export const SERVER = {
  url: 'https://ksbsevfwrlyptysvoved.supabase.co',
  key: 'sb_publishable_8xrNOELMfY2wlx_nRXfSgA_i8YWEgoP',
  // People sign in with an ID, not an email. Supabase needs an address, so the ID is paired with this
  // domain, which can never exist or receive mail. Nobody ever sees or types it.
  idDomain: 'id.sukoon.invalid',
  // Cloudflare Turnstile, the check that a new account is made by a person (D-99). The site key is public by design;
  // its secret half is kept only by the server function supabase/functions/signup.
  turnstileSiteKey: '0x4AAAAAAG1g3f1tGHrOVk1W',
};
