import { now } from '@shared/http/request';
import type { Reading, CheckIn, Scope } from './activity.service';

export async function getReading({ db, userId, readingId }: Scope): Promise<Reading | null> {
  return db.prepare('SELECT s.id,s.book_id,s.current_page,b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id WHERE s.id=? AND s.user_id=?')
    .bind(readingId, userId).first<Reading>();
}
export async function getEvent({ db, eventId }: { db: D1Database; eventId: string }) {
  return db.prepare('SELECT user_id,solo_reading_id,note_id,operation_id FROM reading_checkin_events WHERE id=?')
    .bind(eventId).first<{ user_id: string; solo_reading_id: string | null; note_id: string | null; operation_id: string }>();
}
export async function responseData({ db, readingId, userId, eventId, noteId }: Scope & { eventId: string; noteId: string | null }) {
  const reading = await getReading({ db, readingId, userId });
  const log = await db.prepare('SELECT id,solo_reading_id AS soloReadingId,local_date AS localDate,from_page AS fromPage,to_page AS toPage,pages_delta AS pagesDelta,recorded_at AS recordedAt FROM reading_progress_logs WHERE id=? AND user_id=?').bind(eventId, userId).first();
  const note = noteId ? await db.prepare('SELECT id,page,body,tone,is_quote,created_at AS createdAt FROM reading_notes WHERE id=? AND author_id=? AND solo_reading_id=?').bind(noteId, userId, readingId).first<Record<string, unknown>>() : null;
  return { currentPage: reading?.current_page ?? 0, log: log ?? null, note: note ? { id: note.id, page: note.page, body: note.body, tone: note.tone, quote: note.is_quote === 1, createdAt: note.createdAt } : null };
}
export function checkInStatements({ db, userId, readingId, reading, input, operation }: Scope & { reading: Reading; input: CheckIn; operation: string }): D1PreparedStatement[] {
  const noteId = input.note?.id ?? null;
  const marker = db.prepare('INSERT OR IGNORE INTO reading_checkin_events (id,user_id,solo_reading_id,note_id,operation_id) SELECT ?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM reading_notes WHERE id=? AND (author_id<>? OR solo_reading_id IS NOT ?)) AND NOT EXISTS (SELECT 1 FROM reading_progress_logs WHERE id=?)')
    .bind(input.clientEventId, userId, readingId, noteId, operation, noteId, userId, readingId, input.clientEventId);
  const log = db.prepare('INSERT OR IGNORE INTO reading_progress_logs (id,user_id,solo_reading_id,local_date,from_page,to_page,pages_delta,recorded_at) SELECT ?,s.user_id,s.id,?,COALESCE(?,s.current_page),?,?-COALESCE(?,s.current_page),? FROM solo_readings s JOIN reading_checkin_events e ON e.id=? AND e.operation_id=? WHERE s.id=? AND s.user_id=? AND ?<>COALESCE(?,s.current_page)')
    .bind(input.clientEventId, input.localDate, input.fromPage ?? null, input.toPage, input.toPage, input.fromPage ?? null, input.recordedAt, input.clientEventId, operation, readingId, userId, input.toPage, input.fromPage ?? null);
  const statements = [marker, log];
  if (input.syncCurrentPage) statements.push(db.prepare('UPDATE solo_readings SET current_page=?,updated_at=? WHERE id=? AND user_id=? AND current_page<>? AND EXISTS (SELECT 1 FROM reading_checkin_events WHERE id=? AND operation_id=?)').bind(input.toPage, now(), readingId, userId, input.toPage, input.clientEventId, operation));
  if (input.note) statements.push(db.prepare("INSERT OR IGNORE INTO reading_notes (id,author_id,book_id,solo_reading_id,visibility,page,body,tone,is_quote,created_at) SELECT ?,?,?,?,'private',?,?,?,?,? WHERE EXISTS (SELECT 1 FROM reading_checkin_events WHERE id=? AND operation_id=?)").bind(input.note.id, userId, reading.book_id, readingId, input.toPage, input.note.body, input.note.tone, input.note.quote ? 1 : 0, input.recordedAt, input.clientEventId, operation));
  return statements;
}
export function legacyLog(db: D1Database, eventId: string) {
  return db.prepare('SELECT user_id,solo_reading_id FROM reading_progress_logs WHERE id=?').bind(eventId).first<{ user_id: string; solo_reading_id: string | null }>();
}

export async function activityRows({ db, userId, year }: { db: D1Database; userId: string; year: number }) {
  const goal = await db.prepare('SELECT year,target_books AS targetBooks,target_pages AS targetPages,updated_at AS updatedAt FROM reading_goals WHERE user_id=? AND year=?').bind(userId, year).first();
  const logs = await db.prepare('SELECT id,solo_reading_id AS soloReadingId,local_date AS localDate,from_page AS fromPage,to_page AS toPage,pages_delta AS pagesDelta,recorded_at AS recordedAt FROM reading_progress_logs WHERE user_id=? AND local_date>=? AND local_date<=? ORDER BY local_date,recorded_at,id').bind(userId, `${year - 1}-12-15`, `${year}-12-31`).all();
  return { year, goal: goal ?? null, progressLogs: logs.results };
}

export async function clearGoal({ db, userId, year }: { db: D1Database; userId: string; year: number }) {
  await db.prepare('DELETE FROM reading_goals WHERE user_id=? AND year=?').bind(userId, year).run();
}

export async function storeGoal({ db, userId, year, targetBooks, targetPages, updatedAt }: { db: D1Database; userId: string; year: number; targetBooks: unknown; targetPages: unknown; updatedAt: string }) {
  await db.prepare('INSERT INTO reading_goals (user_id,year,target_books,target_pages,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id,year) DO UPDATE SET target_books=excluded.target_books,target_pages=excluded.target_pages,updated_at=excluded.updated_at').bind(userId, year, targetBooks, targetPages, updatedAt).run();
}
