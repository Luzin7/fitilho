import { now } from '@shared/http/request';

export async function recordWebhook({ db, provider, eventId }: { db: D1Database; provider: string; eventId: string }): Promise<boolean> {
  const result = await db.prepare('INSERT OR IGNORE INTO webhook_events (provider,event_id,processed_at) VALUES (?,?,?)').bind(provider, eventId, now()).run();
  return result.meta.changes === 0;
}
