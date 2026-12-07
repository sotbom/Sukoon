// Where the app's server lives. Both values are public by design: the database's own rules
// (supabase/01_foundation.sql) decide what a signed-in person may read or change.
export const SERVER = {
  url: 'https://ksbsevfwrlyptysvoved.supabase.co',
  key: 'sb_publishable_8xrNOELMfY2wlx_nRXfSgA_i8YWEgoP',
  // People sign in with an ID, not an email. Supabase needs an address, so the ID is paired with this
  // domain, which can never exist or receive mail. Nobody ever sees or types it.
  idDomain: 'id.sukoon.invalid',
};
