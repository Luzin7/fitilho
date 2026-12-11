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
