import { id } from '../../lib/http';

type Context = { db: D1Database; userId: string };
type PulseRow = { id: string; clubId: string; clubName: string; bookTitle: string; page: number; createdAt: string; authorName?: string; memberName?: string; body?: string; tone?: string | null };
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
export function pulseLimit(value: string | undefined): number {
  if (value === undefined || !/^-?\d+$/.test(value)) return 10;
  return Math.max(1, Math.min(20, Number(value)));
}
export async function getClubPulse({ db, userId, limit }: Context & { limit: number }) {
  const results = await db.batch([
    db.prepare(CLUB_COUNT_SQL).bind(userId),
    db.prepare(OPEN_NOTES_SQL).bind(userId, limit),
    db.prepare(LOCKED_NOTES_SQL).bind(userId, limit),
    db.prepare(PROGRESS_SQL).bind(userId, userId, limit),
  ]);
  const count = results[0].results[0] as { count: number } | undefined;
  const open = (results[1].results as PulseRow[]).map(row => ({ ...row, type: 'club_note' as const, locked: false as const }));
  const locked = (results[2].results as PulseRow[]).map(row => ({ ...row, type: 'club_note' as const, locked: true as const }));
  const progress = (results[3].results as PulseRow[]).map(row => ({ ...row, type: 'club_progress' as const }));
  const items = [...open, ...locked, ...progress].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, limit);
  return { hasClubs: Boolean(count?.count), items };
}
