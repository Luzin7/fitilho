import { sendEncryptedPush, validateVapidConfig } from './web-push-crypto';
import type { VapidBindings, VapidConfig } from './web-push-crypto';

export type { PushEvent } from './push.types';
export { upsertSubscription, deleteSubscription, getPreferences, validPreferences, updatePreferences } from './push.repository';
import { getDetails, getRecipients, activeRecipients, testRecipients, removeExpired } from './push.repository';
import type { Event, EventType, Recipient, Details } from './push.types';
function payload(event: Event, details: Details) {
  const page = event.page ?? details.note_page;
  const reactionLabels: Record<string, string> = { senti_igual: 'senti igual', boa_leitura: 'boa leitura', marquei: 'marquei' };
  const lines: Record<EventType, string> = {
    clubNotes: `${details.actor_name} deixou uma nota na pág. ${page} de ${details.book_title}.`,
    noteReactions: `${details.actor_name} reagiu ("${reactionLabels[event.reaction || ''] || ''}") à sua nota na pág. ${page}.`,
    memberJoined: `${details.actor_name} entrou no clube.`,
    bookPromoted: `Nova leitura do clube: ${event.bookTitle}, de ${event.bookAuthor}.`,
  };
  const tags: Record<EventType, string> = { clubNotes: 'note', noteReactions: 'react', memberJoined: 'join', bookPromoted: 'book' };
  return JSON.stringify({ title: details.club_name, body: lines[event.type], url: `/?tab=clubes&club=${encodeURIComponent(event.clubId)}`, clubId: event.clubId, tag: `fitilho-club-${tags[event.type]}-${event.type === 'noteReactions' ? event.noteId : event.clubId}` });
}

async function deliver({ config, recipient, message, deadline }: { config: VapidConfig; recipient: Recipient; message: string; deadline?: AbortSignal }) {
  const response = await sendEncryptedPush({ config, subscription: { endpoint: recipient.endpoint, keys: { p256dh: recipient.p256dh, auth: recipient.auth } }, payload: message, deadline });
  if (response.status === 404 || response.status === 410) return recipient;
  if (!response.ok) throw new PushDeliveryError(response.status);
}

class PushDeliveryError extends Error {
  constructor(readonly status: number) { super('Push delivery failed'); }
}

export async function sendTestPush({ db, userId, config, endpoint }: { db: D1Database; userId: string; config: VapidConfig; endpoint?: string }) {
  const recipients = await testRecipients({ db, userId, endpoint });
  const message = JSON.stringify({ title: 'Fitilho', body: 'Avisos de clube ativos neste aparelho.', url: '/?tab=perfil#avisos-clubes', tag: 'fitilho-push-test' });
  const results = await Promise.allSettled(recipients.map(recipient => deliver({ config, recipient, message })));
  const expired = results.flatMap(result => result.status === 'fulfilled' && result.value ? [result.value] : []);
  const removed = await removeExpired(db, expired);
  return { found: recipients.length, sent: results.filter(result => result.status === 'fulfilled' && !result.value).length, removed };
}

async function deliverBatches({ db, event, deadline, recipients, message, config }: { db: D1Database; event: Event; deadline?: AbortSignal; recipients: Recipient[]; message: string; config: VapidConfig }) {
  const expired: Recipient[] = [];
  let sent = 0;
  let skipped = 0;
  const reportDeadline = () => console.warn('push deadline reached', { eventType: event.type, clubId: event.clubId, unsentDevices: recipients.length - sent - skipped });
  if (deadline?.aborted) reportDeadline();
  else deadline?.addEventListener('abort', reportDeadline, { once: true });
  try {
  for (let start = 0; start < recipients.length; start += 6) {
    if (deadline?.aborted) break;
    const current = await activeRecipients({ db, recipients: recipients.slice(start, start + 6), event });
    skipped += Math.min(6, recipients.length - start) - current.length;
    if (deadline?.aborted) break;
    const results = await Promise.allSettled(current.map(recipient => deliver({ config, recipient, message, deadline }).then(result => { if (!result) sent += 1; return result; })));
    for (const result of results) {
      if (result.status === 'rejected') console.error('push delivery failed', { eventType: event.type, clubId: event.clubId, status: result.reason instanceof PushDeliveryError ? result.reason.status : 'error' });
      if (result.status === 'fulfilled' && result.value) expired.push(result.value);
    }
  }
  await removeExpired(db, expired);
  } finally {
    deadline?.removeEventListener('abort', reportDeadline);
  }
}

export async function dispatchPush({ db, env, event, deadline }: { db: D1Database; env: VapidBindings; event: Event; deadline?: AbortSignal }) {
  const config = await validateVapidConfig(env);
  if (!config) { console.warn('push configuration unavailable', { eventType: event.type, clubId: event.clubId }); return; }
  const details = await getDetails(db, event);
  if (!details) return;
  if ((event.type === 'clubNotes' || event.type === 'noteReactions') && !details.author_id) return;
  const recipients = await getRecipients(db, event, details);
  await deliverBatches({ db, event, deadline, recipients, message: payload(event, details), config });
}

export function runInBackground(context: { waitUntil(promise: Promise<unknown>): void } | undefined, task: (deadline: AbortSignal) => Promise<void>, event: Event) {
  if (!context) return;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  const timeout = new Promise<void>(resolve => controller.signal.addEventListener('abort', () => resolve(), { once: true }));
  context.waitUntil(Promise.race([task(controller.signal), timeout]).catch(() => console.error('push dispatch failed', { eventType: event.type, clubId: event.clubId, status: 'error' })).finally(() => clearTimeout(timer)));
}
