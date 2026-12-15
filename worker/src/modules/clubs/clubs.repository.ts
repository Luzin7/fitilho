import { clubSummaryStatements, wallStatements } from './club-data.repository';
import { recordClubProgressStatements } from './pulse.service';
export const CLUBS_SQL = 'SELECT c.id,c.name,c.tagline,c.invite_code,m.current_page,b.total_pages,b.title AS book_title,'
  + 'b.author AS book_author,b.cover_theme AS book_cover_theme,cm.target_page AS milestone_page,'
  + 'cm.target_date AS milestone_date FROM clubs c JOIN club_members m ON m.club_id=c.id '
  + 'JOIN books b ON b.id=c.active_book_id LEFT JOIN club_milestones cm ON cm.club_id=c.id '
  + 'WHERE m.user_id=? AND c.archived_at IS NULL';

export const CLUB_DETAIL_SQL = 'SELECT c.id,c.name,c.tagline,cm.target_page AS milestone_page,cm.target_date AS milestone_date,'
  + 'c.invite_code,m.role AS my_role,m.current_page,b.title AS book_title,b.author AS book_author,'
  + 'b.total_pages,b.cover_theme AS book_cover_theme FROM clubs c JOIN club_members m ON m.club_id=c.id AND m.user_id=? '
  + 'JOIN books b ON b.id=c.active_book_id LEFT JOIN club_milestones cm ON cm.club_id=c.id '
  + 'WHERE c.id=? AND c.archived_at IS NULL';

export const CLUB_CANDIDATES_SQL = 'SELECT c.id,c.title,c.author,c.total_pages,c.pitch,c.cover_theme,u.display_name AS suggested_by,'
  + 'c.created_at,COUNT(v.user_id) AS votes_count,MAX(CASE WHEN v.user_id=? THEN 1 ELSE 0 END) AS voted_by_me '
  + 'FROM book_candidates c JOIN users u ON u.id=c.suggested_by_user_id LEFT JOIN candidate_votes v ON v.candidate_id=c.id '
  + "WHERE c.club_id=? AND c.status='open' GROUP BY c.id ORDER BY votes_count DESC,c.created_at ASC,c.id ASC";

export const MILESTONE_UPSERT_SQL = 'INSERT INTO club_milestones (club_id,target_page,target_date,updated_at) VALUES (?,?,?,?) '
  + 'ON CONFLICT(club_id) DO UPDATE SET target_page=excluded.target_page,target_date=excluded.target_date,'
  + 'updated_at=excluded.updated_at';

export const OWNER_CHECK_SQL = "EXISTS (SELECT 1 FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.club_id=? AND m.user_id=? AND m.role='owner' AND c.archived_at IS NULL)";

export const MILESTONE_OUTGROWN_SQL = 'DELETE FROM club_milestones WHERE club_id=? AND target_page>'
  + '(SELECT total_pages FROM books WHERE id=(SELECT active_book_id FROM clubs WHERE id=?))';

export const CLUB_BOOK_INSERT_SQL = 'INSERT INTO books (id,title,author,total_pages,cover_theme,created_at) VALUES (?,?,?,?,?,?)';

export const CLUB_INSERT_SQL = 'INSERT INTO clubs (id,owner_id,name,active_book_id,invite_code,created_at) VALUES (?,?,?,?,?,?)';

export const CLUB_MEMBER_INSERT_SQL = 'INSERT INTO club_members (club_id,user_id,role,joined_at,updated_at) VALUES (?,?,?,?,?)';

export const INVITE_LOOKUP_SQL = 'SELECT id FROM clubs WHERE invite_code=? AND invite_enabled=1 AND archived_at IS NULL';

export const CLUB_MEMBER_JOIN_SQL = "INSERT OR IGNORE INTO club_members (club_id,user_id,role,joined_at,updated_at) VALUES (?,?,'member',?,?)";

export const CLUB_PROGRESS_UPDATE_SQL = 'UPDATE club_members SET current_page=?,updated_at=? WHERE club_id=? AND user_id=?';

export const CLUB_NOTE_INSERT_SQL = 'INSERT INTO reading_notes (id,author_id,book_id,club_id,visibility,page,body,tone,created_at) '
  + "VALUES (?,?,?,?,'club',?,?,?,?)";

export const NOTE_REACTION_INSERT_SQL = 'INSERT INTO note_reactions (note_id,user_id,reaction_key,created_at) '
  + 'SELECT n.id,m.user_id,?,? FROM reading_notes n JOIN club_members m ON m.club_id=n.club_id '
  + 'JOIN clubs c ON c.id=n.club_id AND n.book_id=c.active_book_id WHERE n.id=? AND n.club_id=? AND m.user_id=? '
  + "AND c.archived_at IS NULL AND n.visibility='club' AND n.deleted_at IS NULL AND n.page<=m.current_page "
  + 'ON CONFLICT(note_id,user_id,reaction_key) DO NOTHING';

export const CANDIDATE_INSERT_SQL = 'INSERT INTO book_candidates (id,club_id,title,author,total_pages,pitch,cover_theme,'
  + "suggested_by_user_id,status,created_at) VALUES (?,?,?,?,?,?,?,?,'open',?)";

export const OPEN_CANDIDATE_SQL = "SELECT id FROM book_candidates WHERE id=? AND club_id=? AND status='open'";

export const CANDIDATE_BOOK_SQL = "SELECT title,author,total_pages,cover_theme FROM book_candidates WHERE id=? AND club_id=? AND status='open'";

export const CLEAR_OTHER_VOTES_SQL = 'DELETE FROM candidate_votes WHERE user_id=? AND candidate_id IN '
  + '(SELECT id FROM book_candidates WHERE club_id=? AND id<>?)';

export const PROMOTED_BOOK_INSERT_SQL = "INSERT INTO books (id,title,author,total_pages,cover_theme,edition_label,created_at) "
  + "VALUES (?,?,?,?,?,'',?)";


export async function insertReaction({ db, kind, timestamp, noteId, clubId, userId }: { db: D1Database; kind: unknown; timestamp: string; noteId: string; clubId: string; userId: string }) {
  return db.prepare(NOTE_REACTION_INSERT_SQL).bind(kind, timestamp, noteId, clubId, userId).run();
}

export function visibleReaction({ db, kind, noteId, clubId, userId }: { db: D1Database; kind: unknown; noteId: string; clubId: string; userId: string }) {
  return db.prepare("SELECT 1 FROM note_reactions r JOIN reading_notes n ON n.id=r.note_id JOIN club_members m ON m.club_id=n.club_id AND m.user_id=r.user_id JOIN clubs c ON c.id=n.club_id AND c.active_book_id=n.book_id WHERE r.note_id=? AND r.user_id=? AND r.reaction_key=? AND n.club_id=? AND n.deleted_at IS NULL AND n.visibility='club' AND n.page<=m.current_page AND c.archived_at IS NULL")
    .bind(noteId, userId, kind, clubId).first();
}

type CandidateBook = { title: string; author: string; total_pages: number; cover_theme: string };
export function candidateBook({ db, clubId, candidateId }: { db: D1Database; clubId: string; candidateId: string }) {
  return db.prepare(CANDIDATE_BOOK_SQL).bind(candidateId, clubId).first<CandidateBook>();
}

export async function promoteBook({ db, bookId, clubId, userId, timestamp, candidate }: { db: D1Database; bookId: string; clubId: string; userId: string; timestamp: string; candidate: CandidateBook }) {
  return db.batch([
    db.prepare(PROMOTED_BOOK_INSERT_SQL.replace("VALUES (?,?,?,?,?,'',?)", `SELECT ?,?,?,?,?,'',? WHERE ${OWNER_CHECK_SQL}`)).bind(bookId, candidate.title, candidate.author, candidate.total_pages, candidate.cover_theme, timestamp, clubId, userId),
    db.prepare(`UPDATE clubs SET active_book_id=? WHERE id=? AND ${OWNER_CHECK_SQL}`).bind(bookId, clubId, clubId, userId),
    db.prepare(`UPDATE club_members SET current_page=0,updated_at=? WHERE club_id=? AND ${OWNER_CHECK_SQL}`).bind(timestamp, clubId, clubId, userId),
    db.prepare(`DELETE FROM candidate_votes WHERE candidate_id IN (SELECT id FROM book_candidates WHERE club_id=?) AND ${OWNER_CHECK_SQL}`).bind(clubId, clubId, userId),
    db.prepare(`DELETE FROM book_candidates WHERE club_id=? AND ${OWNER_CHECK_SQL}`).bind(clubId, clubId, userId),
    db.prepare(`DELETE FROM club_milestones WHERE club_id=? AND ${OWNER_CHECK_SQL}`).bind(clubId, clubId, userId),
  ]);
}

export async function listClubRows(db: D1Database, userId: string) {
  return db.batch([db.prepare(CLUBS_SQL).bind(userId), ...clubSummaryStatements({ db, userId })]);
}

export async function clubDetailRows({ db, userId, clubId }: { db: D1Database; userId: string; clubId: string }) {
  return db.batch([db.prepare(CLUB_DETAIL_SQL).bind(userId, clubId), db.prepare(CLUB_CANDIDATES_SQL).bind(userId, clubId), ...clubSummaryStatements({ db, userId })]);
}

export async function deleteMilestone({ db, clubId, userId }: { db: D1Database; clubId: string; userId: string }) {
  await db.prepare(`DELETE FROM club_milestones WHERE club_id=? AND ${OWNER_CHECK_SQL}`).bind(clubId, clubId, userId).run();
}

export function saveMilestone({ db, clubId, userId, targetPage, targetDate, timestamp }: { db: D1Database; clubId: string; userId: string; targetPage: number; targetDate: string; timestamp: string }) {
  return db.batch([
    db.prepare(MILESTONE_UPSERT_SQL.replace('VALUES (?,?,?,?)', `SELECT ?,?,?,? WHERE ${OWNER_CHECK_SQL}`)).bind(clubId, targetPage, targetDate, timestamp, clubId, userId),
    db.prepare(`${MILESTONE_OUTGROWN_SQL} AND ${OWNER_CHECK_SQL}`).bind(clubId, clubId, clubId, userId),
  ]);
}

export async function insertClub({ db, book, club, membership }: { db: D1Database; book: unknown[]; club: unknown[]; membership: unknown[] }) {
  await db.batch([db.prepare(CLUB_BOOK_INSERT_SQL).bind(...book), db.prepare(CLUB_INSERT_SQL).bind(...club), db.prepare(CLUB_MEMBER_INSERT_SQL).bind(...membership)]);
}

export function lookupInvite(db: D1Database, code: string) {
  return db.prepare(INVITE_LOOKUP_SQL).bind(code).first<{ id: string }>();
}

export function joinClub({ db, clubId, userId, timestamp }: { db: D1Database; clubId: string; userId: string; timestamp: string }) {
  return db.prepare(CLUB_MEMBER_JOIN_SQL).bind(clubId, userId, timestamp, timestamp).run();
}

export async function updateClubProgress({ db, clubId, userId, bookId, newPage, timestamp }: { db: D1Database; clubId: string; userId: string; bookId: string; newPage: number; timestamp: string }) {
  return db.batch([
    ...recordClubProgressStatements({ db, clubId, userId, bookId, newPage, timestamp }),
    db.prepare(CLUB_PROGRESS_UPDATE_SQL).bind(newPage, timestamp, clubId, userId),
    ...wallStatements(db, { clubId, userId }),
  ]);
}

export async function insertClubNote(db: D1Database, values: unknown[]) {
  await db.prepare(CLUB_NOTE_INSERT_SQL).bind(...values).run();
}

export async function insertCandidate(db: D1Database, values: unknown[]) {
  await db.prepare(CANDIDATE_INSERT_SQL).bind(...values).run();
}

export function openCandidate({ db, candidateId, clubId }: { db: D1Database; candidateId: string; clubId: string }) {
  return db.prepare(OPEN_CANDIDATE_SQL).bind(candidateId, clubId).first<{ id: string }>();
}

export function candidateVote({ db, candidateId, userId }: { db: D1Database; candidateId: string; userId: string }) {
  return db.prepare('SELECT 1 AS voted FROM candidate_votes WHERE candidate_id=? AND user_id=?').bind(candidateId, userId).first<{ voted: number }>();
}

export async function setCandidateVote({ db, candidateId, userId, clubId, voted, timestamp }: { db: D1Database; candidateId: string; userId: string; clubId: string; voted: boolean; timestamp: string }) {
  await db.batch([
    db.prepare(CLEAR_OTHER_VOTES_SQL).bind(userId, clubId, candidateId),
    voted ? db.prepare('INSERT OR IGNORE INTO candidate_votes (candidate_id,user_id,created_at) VALUES (?,?,?)').bind(candidateId, userId, timestamp)
      : db.prepare('DELETE FROM candidate_votes WHERE candidate_id=? AND user_id=?').bind(candidateId, userId),
  ]);
}

export async function removeClubMember({ db, clubId, userId, memberId }: { db: D1Database; clubId: string; userId: string; memberId: string }) {
  const owner = "EXISTS (SELECT 1 FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.club_id=? AND m.user_id=? AND m.role='owner' AND c.archived_at IS NULL)";
  const results = await db.batch([
    db.prepare(`DELETE FROM candidate_votes WHERE user_id=? AND candidate_id IN (SELECT id FROM book_candidates WHERE club_id=?) AND ${owner} AND EXISTS (SELECT 1 FROM club_members WHERE club_id=? AND user_id=?)`).bind(memberId, clubId, clubId, userId, clubId, memberId),
    db.prepare(`DELETE FROM club_members WHERE club_id=? AND user_id=? AND ${owner}`).bind(clubId, memberId, clubId, userId),
  ]);
  return results[1].meta.changes === 1;
}
