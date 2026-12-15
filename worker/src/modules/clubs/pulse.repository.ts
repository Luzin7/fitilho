import { id } from '@shared/http/request';
import type { Context, DetailContext } from './pulse.service';

const CLUB_COUNT_SQL = 'SELECT COUNT(*) AS count FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.user_id=? AND c.archived_at IS NULL';
const NOTE_BASE_SQL = ' FROM reading_notes n JOIN club_members v ON v.club_id=n.club_id JOIN clubs c ON c.id=n.club_id JOIN books b ON b.id=c.active_book_id JOIN users u ON u.id=n.author_id WHERE v.user_id=? AND c.archived_at IS NULL AND n.book_id=c.active_book_id AND n.visibility=\'club\' AND n.deleted_at IS NULL AND ';
const NOTE_FIELDS = 'n.id,n.club_id AS clubId,c.name AS clubName,b.title AS bookTitle,u.display_name AS authorName,n.page,n.created_at AS createdAt';
const OPEN_NOTES_SQL = `SELECT ${NOTE_FIELDS},n.body,n.tone${NOTE_BASE_SQL}n.page<=v.current_page ORDER BY n.created_at DESC,n.id DESC LIMIT ?`;
const LOCKED_NOTES_SQL = `SELECT ${NOTE_FIELDS}${NOTE_BASE_SQL}n.page>v.current_page ORDER BY n.created_at DESC,n.id DESC LIMIT ?`;
const PROGRESS_SQL = 'SELECT e.id,e.club_id AS clubId,c.name AS clubName,b.title AS bookTitle,u.display_name AS memberName,e.page,e.created_at AS createdAt FROM club_progress_events e JOIN club_members v ON v.club_id=e.club_id JOIN clubs c ON c.id=e.club_id JOIN books b ON b.id=c.active_book_id JOIN users u ON u.id=e.user_id WHERE v.user_id=? AND e.user_id<>? AND c.archived_at IS NULL AND e.book_id=c.active_book_id ORDER BY e.created_at DESC,e.id DESC LIMIT ?';

export function recordClubProgressStatements({ db, clubId, userId, bookId, newPage, timestamp }: Context & { clubId: string; bookId: string; newPage: number; timestamp: string }): D1PreparedStatement[] {
  const cutoff = new Date(Date.parse(timestamp) - 15 * 60000).toISOString();
  const recent = db.prepare('DELETE FROM club_progress_events WHERE club_id=? AND user_id=? AND book_id=? AND created_at>=? AND EXISTS (SELECT 1 FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.club_id=? AND m.user_id=? AND c.active_book_id=? AND m.current_page<?)')
    .bind(clubId, userId, bookId, cutoff, clubId, userId, bookId, newPage);
  const insert = db.prepare('INSERT INTO club_progress_events (id,club_id,user_id,book_id,page,created_at) SELECT ?,m.club_id,m.user_id,c.active_book_id,?,? FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.club_id=? AND m.user_id=? AND c.active_book_id=? AND m.current_page<?')
    .bind(id(), newPage, timestamp, clubId, userId, bookId, newPage);
  return [recent, insert];
}
function detailNoteSql(locked: boolean): string {
  const fields = locked ? NOTE_FIELDS : `${NOTE_FIELDS},n.body,n.tone`;
  const comparison = locked ? '>' : '<=';
  return `SELECT ${fields}${NOTE_BASE_SQL}n.page${comparison}v.current_page AND c.id=? ORDER BY n.created_at DESC,n.id DESC LIMIT ?`;
}

export function pulseRows({ db, userId, limit }: Context & { limit: number }) {
  return db.batch([
    db.prepare(CLUB_COUNT_SQL).bind(userId),
    db.prepare(OPEN_NOTES_SQL).bind(userId, limit),
    db.prepare(LOCKED_NOTES_SQL).bind(userId, limit),
    db.prepare(PROGRESS_SQL).bind(userId, userId, limit),
  ]);
}

export function detailPulseRows({ db, userId, clubId, limit, filter }: DetailContext) {
  const countsSql = `SELECT SUM(CASE WHEN n.page<=v.current_page THEN 1 ELSE 0 END) AS unlockedNotes,SUM(CASE WHEN n.page>v.current_page THEN 1 ELSE 0 END) AS lockedNotes${NOTE_BASE_SQL}c.id=?`;
  const reactionsSql = `SELECT r.note_id AS noteId,r.reaction_key AS reactionKey,r.user_id AS userId FROM note_reactions r JOIN reading_notes n ON n.id=r.note_id JOIN club_members v ON v.club_id=n.club_id JOIN clubs c ON c.id=n.club_id WHERE v.user_id=? AND c.id=? AND c.archived_at IS NULL AND n.book_id=c.active_book_id AND n.visibility='club' AND n.deleted_at IS NULL AND n.page<=v.current_page`;
  const queries = [db.prepare(countsSql).bind(userId, clubId), db.prepare(detailNoteSql(true)).bind(userId, clubId, limit)];
  if (filter !== 'locked') queries.push(db.prepare(detailNoteSql(false)).bind(userId, clubId, limit), db.prepare(reactionsSql).bind(userId, clubId));
  if (filter === 'all') queries.push(db.prepare(PROGRESS_SQL.replace('ORDER BY e.created_at', 'AND c.id=? ORDER BY e.created_at')).bind(userId, userId, clubId, limit));
  return db.batch(queries);
}
