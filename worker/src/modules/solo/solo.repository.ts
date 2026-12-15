import type { SoloReadingRow, SoloBookPatch, SoloPatchRow, UpdateFields } from './solo.service';

const SOLO_PATCH_ROW_SQL = 'SELECT s.id,s.status,s.current_page,s.rating,s.started_at,s.finished_at,s.updated_at,'
  + 'b.title,b.author,b.total_pages,b.cover_theme,b.edition_label FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

const HIGHEST_PRIVATE_NOTE_PAGE_SQL = "SELECT max(page) AS page FROM reading_notes WHERE solo_reading_id=? "
  + "AND author_id=? AND visibility='private' AND deleted_at IS NULL";

export const SOLO_RECORDS_SQL = 'SELECT s.*,b.title,b.author,b.total_pages,b.cover_theme,b.edition_label FROM solo_readings s '
  + 'JOIN books b ON b.id=s.book_id WHERE s.user_id=?';

export const SOLO_NOTES_SQL = 'SELECT id,page,body,tone,is_quote,created_at AS createdAt FROM reading_notes '
  + "WHERE solo_reading_id=? AND author_id=? AND visibility='private' AND deleted_at IS NULL ORDER BY page,created_at";

export async function listReadings(db: D1Database, userId: string) {
  const notesSql = 'SELECT n.solo_reading_id,n.id,n.page,n.body,n.tone,n.is_quote,n.created_at AS createdAt FROM reading_notes n '
    + "JOIN solo_readings s ON s.id=n.solo_reading_id WHERE s.user_id=? AND n.author_id=? AND n.visibility='private' AND n.deleted_at IS NULL ORDER BY n.page,n.created_at";
  const [records, notes] = await db.batch([
    db.prepare(SOLO_RECORDS_SQL).bind(userId),
    db.prepare(notesSql).bind(userId, userId),
  ]);
  return { records: records.results as Record<string, unknown>[], notes: notes.results as Record<string, unknown>[] };
}

export const SOLO_BOOK_INSERT_SQL = 'INSERT INTO books (id,title,author,total_pages,edition_label,cover_theme,created_at) '
  + 'VALUES (?,?,?,?,?,?,?)';

export const SOLO_READING_INSERT_SQL = 'INSERT INTO solo_readings (id,user_id,book_id,status,current_page,rating,started_at,'
  + 'finished_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)';

export const SOLO_READING_ROW_SQL = 'SELECT s.id,s.book_id,b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

export const SOLO_PROGRESS_READING_SQL = 'SELECT b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

export const SOLO_NOTE_READING_SQL = 'SELECT s.book_id,b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

export const SOLO_NOTE_INSERT_SQL = 'INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,visibility,page,body,'
  + "tone,is_quote,created_at) VALUES (?,?,?,?,'private',?,?,?,?,?)";

export const NOTE_SOFT_DELETE_SQL = "UPDATE reading_notes SET deleted_at=? WHERE id=? AND solo_reading_id=? AND author_id=? "
  + "AND visibility='private' AND deleted_at IS NULL";

export const DELETE_PRIVATE_NOTE_REACTIONS_SQL = 'DELETE FROM note_reactions WHERE note_id IN (SELECT id FROM reading_notes '
  + "WHERE solo_reading_id=? AND visibility='private' AND author_id=?)";

export const DETACH_CLUB_NOTES_SQL = "UPDATE reading_notes SET solo_reading_id=NULL WHERE solo_reading_id=? AND author_id=? AND visibility='club'";

export const DELETE_PRIVATE_NOTES_SQL = "DELETE FROM reading_notes WHERE solo_reading_id=? AND visibility='private' AND author_id=?";


export async function createReading({ db, book, reading }: { db: D1Database; book: unknown[]; reading: unknown[] }) {
  await db.batch([db.prepare(SOLO_BOOK_INSERT_SQL).bind(...book), db.prepare(SOLO_READING_INSERT_SQL).bind(...reading)]);
}

export function readingForProgress({ db, readingId, userId }: { db: D1Database; readingId: string; userId: string }) {
  return db.prepare(SOLO_PROGRESS_READING_SQL).bind(readingId, userId).first<{ total_pages: number }>();
}

export function readingForPatch({ db, readingId, userId }: { db: D1Database; readingId: string; userId: string }) {
  return db.prepare(SOLO_READING_ROW_SQL).bind(readingId, userId).first<import('./solo.service').SoloReadingRow>();
}

export function readingForNote({ db, readingId, userId }: { db: D1Database; readingId: string; userId: string }) {
  return db.prepare(SOLO_NOTE_READING_SQL).bind(readingId, userId).first<{ book_id: string; total_pages: number }>();
}

export async function updateProgress({ db, page, timestamp, readingId, userId }: { db: D1Database; page: number; timestamp: string; readingId: string; userId: string }) {
  await db.prepare('UPDATE solo_readings SET current_page=?,updated_at=? WHERE id=? AND user_id=?').bind(page, timestamp, readingId, userId).run();
}

export async function insertNote(db: D1Database, values: unknown[]) {
  await db.prepare(SOLO_NOTE_INSERT_SQL).bind(...values).run();
}

export function softDeleteNote(db: D1Database, values: unknown[]) {
  return db.prepare(NOTE_SOFT_DELETE_SQL).bind(...values).run();
}

export function findReading({ db, readingId, userId }: { db: D1Database; readingId: string; userId: string }) {
  return db.prepare('SELECT id FROM solo_readings WHERE id=? AND user_id=?').bind(readingId, userId).first<{ id: string }>();
}

export function foreignClubNote({ db, readingId, userId }: { db: D1Database; readingId: string; userId: string }) {
  return db.prepare("SELECT 1 FROM reading_notes WHERE solo_reading_id=? AND visibility='club' AND author_id<>? LIMIT 1").bind(readingId, userId).first();
}

export async function deleteReading({ db, readingId, userId }: { db: D1Database; readingId: string; userId: string }) {
  await db.batch([
    db.prepare(DELETE_PRIVATE_NOTE_REACTIONS_SQL).bind(readingId, userId),
    db.prepare(DETACH_CLUB_NOTES_SQL).bind(readingId, userId),
    db.prepare(DELETE_PRIVATE_NOTES_SQL).bind(readingId, userId),
    db.prepare('DELETE FROM solo_readings WHERE id=? AND user_id=?').bind(readingId, userId),
  ]);
}

export async function totalFitsNotes(
  { db, readingId, userId, total }: { db: D1Database; readingId: string; userId: string; total: number },
): Promise<boolean> {
  const highest = await db.prepare(HIGHEST_PRIVATE_NOTE_PAGE_SQL)
    .bind(readingId, userId)
    .first<{ page: number | null }>();
  return !highest?.page || highest.page <= total;
}


export async function bookLinked(db: D1Database, bookId: string): Promise<boolean> {
  return Boolean(await db.prepare('SELECT 1 AS linked FROM clubs WHERE active_book_id=?').bind(bookId).first());
}

function applyPageClamp(fields: UpdateFields, totalPagesSent: number | null): number | null {
  return totalPagesSent !== null && !fields.columns.includes('current_page') ? totalPagesSent : null;
}

export function soloWriteStatements(
  { db, reading, userId, patch, timestamp }: {
    db: D1Database;
    reading: SoloReadingRow;
    userId: string;
    patch: SoloBookPatch;
    timestamp: string;
  },
): D1PreparedStatement[] {
  const clamp = applyPageClamp(patch.fields, patch.totalPagesSent);
  const columns = patch.fields.columns.map(column => `${column}=?`);
  const values = [...patch.fields.values];
  const statements: D1PreparedStatement[] = [];
  if (clamp !== null) {
    columns.push('current_page=MIN(current_page, ?)');
    values.push(clamp);
  }
  if (patch.bookFields.columns.length) {
    const sets = patch.bookFields.columns.map(column => `${column}=?`).join(',');
    statements.push(db.prepare(`UPDATE books SET ${sets} WHERE id=?`).bind(...patch.bookFields.values, reading.book_id));
  }
  const sets = [...columns, 'updated_at=?'].join(',');
  statements.push(db.prepare(`UPDATE solo_readings SET ${sets} WHERE id=? AND user_id=?`).bind(...values, timestamp, reading.id, userId));
  return statements;
}

export function soloPatchRow(db: D1Database, readingId: string, userId: string) {
  return db.prepare(SOLO_PATCH_ROW_SQL).bind(readingId, userId).first<SoloPatchRow>();
}
