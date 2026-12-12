const MEMBER_SQL = 'SELECT m.current_page, b.total_pages, b.title AS book_title, b.author AS book_author, '
  + 'b.cover_theme AS book_cover_theme, c.active_book_id FROM club_members m JOIN clubs c ON c.id=m.club_id '
  + 'JOIN books b ON b.id=c.active_book_id WHERE m.club_id=? AND m.user_id=? AND c.archived_at IS NULL';

const WALL_NOTES_SQL = 'SELECT n.id,n.page,n.body,n.tone,n.author_id,n.created_at FROM reading_notes n '
  + 'JOIN club_members m ON m.club_id=n.club_id JOIN clubs c ON c.id=n.club_id WHERE n.club_id=? AND m.user_id=? '
  + 'AND n.book_id=c.active_book_id AND n.deleted_at IS NULL '
  + "AND ((n.visibility='club' AND n.page<=m.current_page) OR (n.visibility='private' AND n.author_id=?)) "
  + 'ORDER BY n.page,n.created_at';

const WALL_TEASERS_SQL = 'SELECT n.page,COUNT(*) AS count FROM reading_notes n '
  + 'JOIN club_members m ON m.club_id=n.club_id JOIN clubs c ON c.id=n.club_id WHERE n.club_id=? AND m.user_id=? '
  + "AND n.book_id=c.active_book_id AND n.visibility='club' AND n.deleted_at IS NULL AND n.page>m.current_page "
  + 'GROUP BY n.page ORDER BY n.page';

export function member(db: D1Database, clubId: string, userId: string) {
  return db.prepare(MEMBER_SQL).bind(clubId, userId).first<{
    current_page: number;
    total_pages: number;
    book_title: string;
    book_author: string;
    book_cover_theme: string;
    active_book_id: string;
  }>();
}

export function wallStatements(db: D1Database, { clubId, userId }: { clubId: string; userId: string }) {
  return [
    db.prepare(WALL_NOTES_SQL).bind(clubId, userId, userId),
    db.prepare(WALL_TEASERS_SQL).bind(clubId, userId),
  ];
}

export async function wall(db: D1Database, { clubId, userId }: { clubId: string; userId: string }) {
  const [unlocked, locked] = wallStatements(db, { clubId, userId });
  return { unlocked: (await unlocked.all()).results, lockedTeasers: (await locked.all()).results };
}

type ClubContext = { db: D1Database; userId: string; clubId?: string };
type SummaryRow = { clubId: string; membersCount: number; minMemberPage: number; maxMemberPage: number; lockedNotesAheadCount: number; lastActivityAt: string | null };
type ProgressRow = { clubId: string; displayName: string; currentPage: number; isMe: number };

const SUMMARY_SQL = `SELECT c.id AS clubId,COUNT(m.user_id) AS membersCount,MIN(m.current_page) AS minMemberPage,MAX(m.current_page) AS maxMemberPage,
  (SELECT COUNT(*) FROM reading_notes n WHERE n.club_id=c.id AND n.book_id=c.active_book_id AND n.visibility='club' AND n.deleted_at IS NULL AND n.page>v.current_page) AS lockedNotesAheadCount,
  (SELECT MAX(stamp) FROM (SELECT MAX(e.created_at) AS stamp FROM club_progress_events e WHERE e.club_id=c.id AND e.book_id=c.active_book_id UNION ALL SELECT MAX(n.created_at) FROM reading_notes n WHERE n.club_id=c.id AND n.book_id=c.active_book_id AND n.visibility='club' AND n.deleted_at IS NULL)) AS lastActivityAt
  FROM clubs c JOIN club_members v ON v.club_id=c.id JOIN club_members m ON m.club_id=c.id
  WHERE v.user_id=? AND c.archived_at IS NULL GROUP BY c.id`;
const MEMBERS_SQL = `SELECT clubId,displayName,currentPage,isMe FROM (SELECT c.id AS clubId,u.display_name AS displayName,m.current_page AS currentPage,
  CASE WHEN m.user_id=v.user_id THEN 1 ELSE 0 END AS isMe,ROW_NUMBER() OVER (PARTITION BY c.id ORDER BY m.current_page DESC,(m.user_id=v.user_id) DESC,u.display_name ASC,m.user_id ASC) AS position
  FROM clubs c JOIN club_members v ON v.club_id=c.id JOIN club_members m ON m.club_id=c.id JOIN users u ON u.id=m.user_id
  WHERE v.user_id=? AND c.archived_at IS NULL) WHERE position<=50 ORDER BY clubId,position`;

export function clubSummaryStatements({ db, userId }: ClubContext): D1PreparedStatement[] {
  return [db.prepare(SUMMARY_SQL).bind(userId), db.prepare(MEMBERS_SQL).bind(userId)];
}

export function clubSummaries(results: D1Result[]): Map<string, Record<string, unknown>> {
  const members = results[1].results as ProgressRow[];
  return new Map((results[0].results as SummaryRow[]).map(({ clubId, ...summary }) => [clubId, {
    ...summary,
    membersProgress: members.filter(row => row.clubId === clubId).map(({ displayName, currentPage, isMe }) => ({ displayName, currentPage, isMe: Boolean(isMe) })),
  }]));
}

export async function leaveClub({ db, clubId, userId }: ClubContext & { clubId: string }): Promise<boolean> {
  const active = await db.prepare('SELECT 1 FROM club_members m JOIN clubs c ON c.id=m.club_id WHERE m.club_id=? AND m.user_id=? AND c.archived_at IS NULL').bind(clubId, userId).first();
  if (!active) return false;
  const results = await db.batch([
    db.prepare('DELETE FROM candidate_votes WHERE user_id=? AND candidate_id IN (SELECT id FROM book_candidates WHERE club_id=?) AND EXISTS (SELECT 1 FROM club_members WHERE club_id=? AND user_id=?)').bind(userId, clubId, clubId, userId),
    db.prepare('DELETE FROM club_members WHERE club_id=? AND user_id=? AND EXISTS (SELECT 1 FROM clubs WHERE id=? AND archived_at IS NULL)').bind(clubId, userId, clubId),
    db.prepare('UPDATE clubs SET owner_id=CASE WHEN owner_id=? THEN COALESCE((SELECT user_id FROM club_members WHERE club_id=? ORDER BY joined_at,user_id LIMIT 1),owner_id) ELSE owner_id END, archived_at=CASE WHEN EXISTS (SELECT 1 FROM club_members WHERE club_id=?) THEN archived_at ELSE ? END WHERE id=? AND archived_at IS NULL AND changes()>0').bind(userId, clubId, clubId, new Date().toISOString(), clubId),
    db.prepare("UPDATE club_members SET role='owner' WHERE club_id=? AND user_id=(SELECT owner_id FROM clubs WHERE id=?) AND role<>'owner'").bind(clubId, clubId),
  ]);
  return results[1].meta.changes === 1;
}
