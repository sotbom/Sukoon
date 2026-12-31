// The privacy statement in plain words (0.9.4, B-06). Shown before Explore and in About.
// Keep it true: when what the server keeps changes, change this text and raise TERMS_VERSION, so that
// everyone reads the new promises before appearing in Explore again (supabase/14_pilot.sql, _terms_version()).
export const TERMS_VERSION = 1;

export const PROMISES = [
  'I am 18 or older, and free and able to marry.',
  'I understand that the people here are real, and I will be honest and kind with them.',
  'I have read how my data is used (above), and I know I can step out of Explore, or delete my account, at any time.',
];

export const PRIVACY = [
  ['No email, no phone number.', 'You sign in with an ID that says nothing about you, and a password only you know.'],
  ['Kept only on your phone.', 'Your lessons, journal and private answers stay on this phone, locked with your password.'],
  ['A locked copy on the server.', 'So that nothing is lost when you change phones, a copy of your progress is kept on the server. It is locked with your password on the phone first, so nobody else can read it, us included.'],
  ['What the server can read.', 'Your sign-in ID, chosen name and gender; your card while you are in Explore; your interest; the answers you seal on a shared path; your three photos if you add them; and, if you are here only to learn, which path you follow. It also keeps who wrote a message and when.'],
  ['What nobody else can read.', 'The messages of your conversation. They are locked on your two phones, and the Sukoon team cannot open them. The same is true of a family number, if you each choose to share one; it is deleted when the conversation ends. The team sees a message only if one of you adds it to a report. Messages are deleted 30 days after a conversation ends.'],
  ['Who sees what.', 'Another person sees only what you choose to share with them. Your wali sees requests and your relation, never names, and a conversation only if you share a copy. The pilot’s organisers read reports and the reasons given for going on without a wali, by sign-in ID and chosen name.'],
  ['Leaving.', 'Me › Settings › Account and lock › Delete my account takes you out of Explore at once, and removes your account and everything of yours from the server after 14 days. Until then, signing in again lets you keep it. Stepping out of Explore hides your card at once. Stars you give are seen by nobody but you.'],
  ['A pilot.', 'This is a closed test with invited people. Nobody’s identity has been checked yet.'],
];
