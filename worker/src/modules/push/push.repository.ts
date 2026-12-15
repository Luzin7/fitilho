import { id, now } from '@shared/http/request';
import type { PushSubscription } from './web-push-crypto';
import { columns } from './push.types';
import type { Preferences, EventType, Event, Details, Recipient } from './push.types';

export async function upsertSubscription({ db, userId, subscription, userAgent }: { db: D1Database; userId: string; subscription: PushSubscription; userAgent: string }) {
  const stamp = now();
  await db.batch([
    db.prepare('INSERT INTO push_subscriptions (id,user_id,endpoint,p256dh,auth,user_agent,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(endpoint) DO UPDATE SET user_id=excluded.user_id,p256dh=excluded.p256dh,auth=excluded.auth,user_agent=excluded.user_agent,updated_at=excluded.updated_at')
      .bind(id(), userId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, userAgent.slice(0, 512), stamp, stamp),
    db.prepare('INSERT OR IGNORE INTO push_preferences (user_id,updated_at) VALUES (?,?)').bind(userId, stamp),
    db.prepare('DELETE FROM push_subscriptions WHERE user_id=? AND id NOT IN (SELECT id FROM push_subscriptions WHERE user_id=? ORDER BY updated_at DESC,id DESC LIMIT 5)').bind(userId, userId),
  ]);
}

export async function deleteSubscription({ db, userId, endpoint }: { db: D1Database; userId: string; endpoint: string }) {
  await db.prepare('DELETE FROM push_subscriptions WHERE user_id=? AND endpoint=?').bind(userId, endpoint).run();
}

function preferences(row?: Record<string, unknown>): Preferences {
  return { clubNotes: row?.club_notes !== 0, noteReactions: row?.note_reactions !== 0, memberJoined: row?.member_joined !== 0, bookPromoted: row?.book_promoted !== 0 };
}

export async function getPreferences({ db, userId, enabled }: { db: D1Database; userId: string; enabled: boolean }) {
  const rows = await db.batch([
    db.prepare('SELECT club_notes,note_reactions,member_joined,book_promoted FROM push_preferences WHERE user_id=?').bind(userId),
    db.prepare('SELECT COUNT(*) AS count FROM push_subscriptions WHERE user_id=?').bind(userId),
  ]);
  return { enabled, activeDevices: Number((rows[1].results[0] as { count: number }).count), preferences: preferences(rows[0].results[0] as Record<string, unknown> | undefined) };
}

export function validPreferences(input: Record<string, unknown>): boolean {
  const entries = Object.entries(input);
  return entries.length > 0 && entries.every(([key, value]) => Object.hasOwn(columns, key) && typeof value === 'boolean');
}

export async function updatePreferences({ db, userId, input }: { db: D1Database; userId: string; input: Record<string, unknown> }) {
  const names = Object.keys(input) as EventType[];
  const updates = names.map(name => `${columns[name]}=excluded.${columns[name]}`).join(',');
  const namesSql = names.map(name => columns[name]).join(',');
  const values = names.map(name => input[name] ? 1 : 0);
  await db.prepare(`INSERT INTO push_preferences (user_id,updated_at,${namesSql}) VALUES (?,?,${names.map(() => '?').join(',')}) ON CONFLICT(user_id) DO UPDATE SET updated_at=excluded.updated_at,${updates}`).bind(userId, now(), ...values).run();
  const row = await db.prepare('SELECT club_notes,note_reactions,member_joined,book_promoted FROM push_preferences WHERE user_id=?').bind(userId).first<Record<string, unknown>>();
  return preferences(row || undefined);
}

export async function getDetails(db: D1Database, event: Event): Promise<Details | null> {
  return await db.prepare('SELECT c.name AS club_name,u.display_name AS actor_name,b.title AS book_title,n.author_id,n.page AS note_page FROM clubs c JOIN users u ON u.id=? JOIN books b ON b.id=c.active_book_id LEFT JOIN reading_notes n ON n.id=? AND n.club_id=c.id AND n.book_id=c.active_book_id AND n.deleted_at IS NULL WHERE c.id=? AND c.archived_at IS NULL')
    .bind(event.actorId, event.noteId || '', event.clubId).first<Details>();
}

export async function getRecipients(db: D1Database, event: Event, details: Details): Promise<Recipient[]> {
  const typeColumn = columns[event.type];
  const sql = `SELECT s.id,s.user_id,s.endpoint,s.p256dh,s.auth,s.updated_at FROM (SELECT m.user_id,m.joined_at FROM club_members m JOIN clubs c ON c.id=m.club_id LEFT JOIN push_preferences p ON p.user_id=m.user_id WHERE m.club_id=? AND c.archived_at IS NULL AND m.user_id<>? AND COALESCE(p.${typeColumn},1)=1 AND (? IS NULL OR m.current_page>=?) AND (? IS NULL OR m.user_id=?) ORDER BY m.joined_at,m.user_id LIMIT 50) eligible JOIN push_subscriptions s ON s.user_id=eligible.user_id ORDER BY s.updated_at DESC,s.id DESC LIMIT 37`;
  const requiredPage = event.type === 'clubNotes' ? event.page : null;
  const requiredUser = event.type === 'noteReactions' ? details.author_id : null;
  if (event.type === 'noteReactions' && !requiredUser) return [];
  const countSql = `SELECT COUNT(*) AS count FROM (SELECT m.user_id FROM club_members m JOIN clubs c ON c.id=m.club_id LEFT JOIN push_preferences p ON p.user_id=m.user_id WHERE m.club_id=? AND c.archived_at IS NULL AND m.user_id<>? AND COALESCE(p.${typeColumn},1)=1 AND (? IS NULL OR m.current_page>=?) AND (? IS NULL OR m.user_id=?) LIMIT 51)`;
  const count = await db.prepare(countSql).bind(event.clubId, event.actorId, requiredPage, requiredPage, requiredUser, requiredUser).first<{ count: number }>();
  if ((count?.count || 0) > 50) console.warn('push members truncated', { eventType: event.type, clubId: event.clubId, limit: 50 });
  const result = await db.prepare(sql).bind(event.clubId, event.actorId, requiredPage, requiredPage, requiredUser, requiredUser).all<Recipient>();
  if (result.results.length > 36) console.warn('push recipients truncated', { eventType: event.type, clubId: event.clubId, limit: 36 });
  return result.results.slice(0, 36);
}

export async function activeRecipients({ db, recipients, event }: { db: D1Database; recipients: Recipient[]; event: Event }): Promise<Recipient[]> {
  const requiredPage = event.type === 'clubNotes' ? event.page : null;
  const sql = `SELECT 1 FROM push_subscriptions s JOIN club_members m ON m.user_id=s.user_id JOIN clubs c ON c.id=m.club_id LEFT JOIN push_preferences p ON p.user_id=m.user_id WHERE s.id=? AND s.user_id=? AND s.updated_at=? AND m.club_id=? AND c.archived_at IS NULL AND COALESCE(p.${columns[event.type]},1)=1 AND (? IS NULL OR m.current_page>=?)`;
  const checks = await db.batch(recipients.map(row => db.prepare(sql).bind(row.id, row.user_id, row.updated_at, event.clubId, requiredPage, requiredPage)));
  return recipients.filter((_, index) => checks[index].results.length > 0);
}

export async function testRecipients({ db, userId, endpoint }: { db: D1Database; userId: string; endpoint?: string }): Promise<Recipient[]> {
  const query = endpoint === undefined
    ? db.prepare('SELECT id,user_id,endpoint,p256dh,auth,updated_at FROM push_subscriptions WHERE user_id=?').bind(userId)
    : db.prepare('SELECT id,user_id,endpoint,p256dh,auth,updated_at FROM push_subscriptions WHERE user_id=? AND endpoint=?').bind(userId, endpoint);
  return (await query.all<Recipient>()).results;
}

export async function removeExpired(db: D1Database, expired: Recipient[]): Promise<number> {
  if (!expired.length) return 0;
  const deleted = await db.batch(expired.map(row => db.prepare('DELETE FROM push_subscriptions WHERE id=? AND user_id=? AND updated_at=?').bind(row.id, row.user_id, row.updated_at)));
  return deleted.reduce((sum, result) => sum + Number(result.meta.changes), 0);
}
