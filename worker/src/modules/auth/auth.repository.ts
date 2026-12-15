import { digest, id, now } from '@shared/http/request';
import { SESSION_INSERT_SQL } from './auth.constants';

type Session = { token: string; timestamp: string; expiresAt: string; userId: string };

export async function createGuest({ db, session, displayName }: { db: D1Database; session: Session; displayName: string }) {
  const handle = `@${session.userId.slice(0, 8)}`;
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(session.timestamp),
    db.prepare('INSERT INTO users (id,auth_provider,display_name,handle,created_at,updated_at) VALUES (?,?,?,?,?,?)')
      .bind(session.userId, 'guest', displayName, handle, session.timestamp, session.timestamp),
    db.prepare(SESSION_INSERT_SQL).bind(await digest(session.token), session.userId, session.expiresAt, session.timestamp, session.timestamp),
  ]);
}

export async function createSession(db: D1Database, session: Session) {
  await db.batch([
    db.prepare('DELETE FROM sessions WHERE expires_at<=?').bind(session.timestamp),
    db.prepare(SESSION_INSERT_SQL).bind(await digest(session.token), session.userId, session.expiresAt, session.timestamp, session.timestamp),
  ]);
}

export function currentUser(db: D1Database, userId: string) {
  return db.prepare('SELECT id,display_name,handle,auth_provider FROM users WHERE id=?').bind(userId).first();
}

export async function renameUser({ db, userId, displayName }: { db: D1Database; userId: string; displayName: string }) {
  await db.prepare('UPDATE users SET display_name=?,updated_at=? WHERE id=?').bind(displayName, now(), userId).run();
  return currentUser(db, userId);
}

export async function revokeSession(db: D1Database, token: string) {
  await db.prepare('DELETE FROM sessions WHERE id_hash=? OR expires_at<=?').bind(await digest(token), now()).run();
}

export async function googleUser(
  db: D1Database,
  { subject, displayName }: { subject: string; displayName: string },
): Promise<string> {
  const existing = await db.prepare("SELECT id FROM users WHERE auth_provider='google' AND auth_subject=?")
    .bind(subject)
    .first<{ id: string }>();
  if (existing) return existing.id;
  const userId = id();
  const timestamp = now();
  const handle = `@${userId.slice(0, 8)}`;
  await db.prepare(
    'INSERT INTO users (id,auth_provider,auth_subject,display_name,handle,created_at,updated_at) '
      + "VALUES (?,'google',?,?,?,?,?)",
  ).bind(userId, subject, displayName, handle, timestamp, timestamp).run();
  return userId;
}
