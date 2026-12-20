// The first questions after a password (0.10.4): the PIN, then notifications.
// One after the other, never both at once: after the account is made, after signing in on a phone, and after the
// password opens the app. The PIN is required (D-95, 0.10.5). Notifications are asked once per account; "Not now"
// is remembered, and Me keeps a row for them, so the person can change their mind. Nothing here decides who is told what: the server does (07_push.sql).
import { h, icon, toast, sheet, haptic } from '../dom.js';
import { S } from '../store.js';
import * as Push from '../push.js';
import { signedIn } from '../server.js';
import { offerAfterPassword } from './quickui.js';

// Ask Android for notifications, with a word first about what they say. Resolves true when they are on.
export function offerNotifications() {
  // a learner (D-104) has nothing to be told yet: notifications are about interest, walis and messages
  if (!Push.availableNow() || Push.isOn() || Push.asked() || !signedIn() || S.role === 'learner') return Promise.resolve(false);
  const wali = S.role === 'wali';
  return new Promise((resolve) => {
    let on = false;
    sheet((close) => {
      const yes = h('button', { class: 'btn btn-primary' }, 'Turn on notifications');
      yes.onclick = async () => {
        yes.disabled = true;
        on = await Push.turnOn().catch(() => false);
        Push.markAsked();
        if (on) haptic('success');
        toast(on ? 'Notifications are on. They never show a name or a message.' : 'Notifications were not allowed. You can turn them on later in Me, or in Android settings.', 4500);
        close();
      };
      return h('div', { class: 'sheet-body' },
        h('p', { class: 'quick-done', html: icon('star', 22) + '<span>Know when something needs you, even when Sukoon is closed.</span>' }),
        h('p', { class: 'muted' }, wali
          ? 'You are told when the person you stand beside asks for your approval, and when something changes.'
          : 'You are told when someone is interested, when your wali answers, when a message arrives, and when your daily review is ready.'),
        h('p', { class: 'muted small' }, 'A notification never shows a name or a message. Android asks you next.'),
        yes,
        h('button', { class: 'btn-link', onclick: () => { Push.markAsked(); close(); } }, 'Not now'));
    }, {
      title: 'Turn on notifications?',
      // A change of screen closed it, not the person: ask again next time.
      onDismiss: (why) => { if (why !== 'route') Push.markAsked(); resolve(on); },
    });
  });
}

// password: the one just typed (null after a PIN or fingerprint, when only notifications can be asked).
export async function firstQuestions(password) {
  if (password) await offerAfterPassword(password).catch(() => false);
  await offerNotifications().catch(() => false);
}
