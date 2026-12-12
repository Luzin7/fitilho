import { Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { body, digest, id, label, localHost, now, secureCookie } from './lib/http';
import { coverTheme, editionLabel, isCalendarDate, page, tone } from './lib/validation';
import { rateLimited } from './lib/rate-limit';
import { googleProfile, googleUser } from './modules/auth/google';
import { isbnBook } from './modules/books/book.service';
import { member, wall, wallStatements, clubSummaryStatements, clubSummaries, leaveClub } from './modules/clubs/club.service';
import { fieldValue, soloBookPatch, soloFields, soloPatchRow, soloWriteStatements } from './modules/solo/solo.service';
import type { SoloReadingRow } from './modules/solo/solo.service';
import { calendarYear, checkInSolo, getSoloActivity, upsertReadingGoal } from './modules/activity/activity.service';
import { getClubPulse, pulseLimit, recordClubProgressStatements, getSingleClubPulse, pulseFilter, clubPulseLimit } from './modules/clubs/pulse.service';

type Env = {
  Bindings: {
    DB: D1Database;
    APP_BASE_URL: string;
    FEATURE_BILLING_ENABLED: string;
    BILLING_WEBHOOK_SECRET?: string;
    GOOGLE_CLIENT_ID?: string;
    GOOGLE_CLIENT_SECRET?: string;
  };
  Variables: { userId: string };
};

const app = new Hono<Env>();

const SESSION_COOKIE = 'fitilho_session';

const OAUTH_STATE_COOKIE = 'fitilho_oauth_state';

const LOCAL_ORIGINS = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173'];

const SESSION_INSERT_SQL = 'INSERT INTO sessions (id_hash,user_id,expires_at,last_seen_at,created_at) VALUES (?,?,?,?,?)';

const SOLO_RECORDS_SQL = 'SELECT s.*,b.title,b.author,b.total_pages,b.cover_theme,b.edition_label FROM solo_readings s '
  + 'JOIN books b ON b.id=s.book_id WHERE s.user_id=?';

const SOLO_NOTES_SQL = 'SELECT id,page,body,tone,is_quote,created_at AS createdAt FROM reading_notes '
  + "WHERE solo_reading_id=? AND author_id=? AND visibility='private' AND deleted_at IS NULL ORDER BY page,created_at";

const SOLO_BOOK_INSERT_SQL = 'INSERT INTO books (id,title,author,total_pages,edition_label,cover_theme,created_at) '
  + 'VALUES (?,?,?,?,?,?,?)';

const SOLO_READING_INSERT_SQL = 'INSERT INTO solo_readings (id,user_id,book_id,status,current_page,rating,started_at,'
  + 'finished_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?)';

const SOLO_READING_ROW_SQL = 'SELECT s.id,s.book_id,b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

const SOLO_PROGRESS_READING_SQL = 'SELECT b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

const SOLO_NOTE_READING_SQL = 'SELECT s.book_id,b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

const SOLO_NOTE_INSERT_SQL = 'INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,visibility,page,body,'
  + "tone,is_quote,created_at) VALUES (?,?,?,?,'private',?,?,?,?,?)";

const NOTE_SOFT_DELETE_SQL = "UPDATE reading_notes SET deleted_at=? WHERE id=? AND solo_reading_id=? AND author_id=? "
  + "AND visibility='private' AND deleted_at IS NULL";

const DELETE_PRIVATE_NOTE_REACTIONS_SQL = 'DELETE FROM note_reactions WHERE note_id IN (SELECT id FROM reading_notes '
  + "WHERE solo_reading_id=? AND visibility='private' AND author_id=?)";

const DETACH_CLUB_NOTES_SQL = "UPDATE reading_notes SET solo_reading_id=NULL WHERE solo_reading_id=? AND visibility='club'";

const DELETE_PRIVATE_NOTES_SQL = "DELETE FROM reading_notes WHERE solo_reading_id=? AND visibility='private' AND author_id=?";

const CLUBS_SQL = 'SELECT c.id,c.name,c.tagline,c.invite_code,m.current_page,b.total_pages,b.title AS book_title,'
  + 'b.author AS book_author,b.cover_theme AS book_cover_theme,cm.target_page AS milestone_page,'
  + 'cm.target_date AS milestone_date FROM clubs c JOIN club_members m ON m.club_id=c.id '
  + 'JOIN books b ON b.id=c.active_book_id LEFT JOIN club_milestones cm ON cm.club_id=c.id '
  + 'WHERE m.user_id=? AND c.archived_at IS NULL';

const CLUB_DETAIL_SQL = 'SELECT c.id,c.name,c.tagline,cm.target_page AS milestone_page,cm.target_date AS milestone_date,'
  + 'c.invite_code,m.role AS my_role,m.current_page,b.title AS book_title,b.author AS book_author,'
  + 'b.total_pages,b.cover_theme AS book_cover_theme FROM clubs c JOIN club_members m ON m.club_id=c.id AND m.user_id=? '
  + 'JOIN books b ON b.id=c.active_book_id LEFT JOIN club_milestones cm ON cm.club_id=c.id '
  + 'WHERE c.id=? AND c.archived_at IS NULL';

const CLUB_CANDIDATES_SQL = 'SELECT c.id,c.title,c.author,c.total_pages,c.pitch,c.cover_theme,u.display_name AS suggested_by,'
  + 'c.created_at,COUNT(v.user_id) AS votes_count,MAX(CASE WHEN v.user_id=? THEN 1 ELSE 0 END) AS voted_by_me '
  + 'FROM book_candidates c JOIN users u ON u.id=c.suggested_by_user_id LEFT JOIN candidate_votes v ON v.candidate_id=c.id '
  + "WHERE c.club_id=? AND c.status='open' GROUP BY c.id ORDER BY votes_count DESC,c.created_at ASC,c.id ASC";

const MILESTONE_UPSERT_SQL = 'INSERT INTO club_milestones (club_id,target_page,target_date,updated_at) VALUES (?,?,?,?) '
  + 'ON CONFLICT(club_id) DO UPDATE SET target_page=excluded.target_page,target_date=excluded.target_date,'
  + 'updated_at=excluded.updated_at';

const MILESTONE_OUTGROWN_SQL = 'DELETE FROM club_milestones WHERE club_id=? AND target_page>'
  + '(SELECT total_pages FROM books WHERE id=(SELECT active_book_id FROM clubs WHERE id=?))';

const CLUB_BOOK_INSERT_SQL = 'INSERT INTO books (id,title,author,total_pages,cover_theme,created_at) VALUES (?,?,?,?,?,?)';

const CLUB_INSERT_SQL = 'INSERT INTO clubs (id,owner_id,name,active_book_id,invite_code,created_at) VALUES (?,?,?,?,?,?)';

const CLUB_MEMBER_INSERT_SQL = 'INSERT INTO club_members (club_id,user_id,role,joined_at,updated_at) VALUES (?,?,?,?,?)';

const INVITE_LOOKUP_SQL = 'SELECT id FROM clubs WHERE invite_code=? AND invite_enabled=1 AND archived_at IS NULL';

const CLUB_MEMBER_JOIN_SQL = "INSERT OR IGNORE INTO club_members (club_id,user_id,role,joined_at,updated_at) VALUES (?,?,'member',?,?)";

const CLUB_PROGRESS_UPDATE_SQL = 'UPDATE club_members SET current_page=?,updated_at=? WHERE club_id=? AND user_id=?';

const CLUB_NOTE_INSERT_SQL = 'INSERT INTO reading_notes (id,author_id,book_id,club_id,visibility,page,body,tone,created_at) '
  + "VALUES (?,?,?,?,'club',?,?,?,?)";

const NOTE_REACTION_INSERT_SQL = 'INSERT INTO note_reactions (note_id,user_id,reaction_key,created_at) '
  + 'SELECT n.id,m.user_id,?,? FROM reading_notes n JOIN club_members m ON m.club_id=n.club_id '
  + 'JOIN clubs c ON c.id=n.club_id AND n.book_id=c.active_book_id WHERE n.id=? AND n.club_id=? AND m.user_id=? '
  + "AND n.visibility='club' AND n.deleted_at IS NULL AND n.page<=m.current_page "
  + 'ON CONFLICT(note_id,user_id,reaction_key) DO UPDATE SET reaction_key=excluded.reaction_key';

const CANDIDATE_INSERT_SQL = 'INSERT INTO book_candidates (id,club_id,title,author,total_pages,pitch,cover_theme,'
  + "suggested_by_user_id,status,created_at) VALUES (?,?,?,?,?,?,?,?,'open',?)";

const OPEN_CANDIDATE_SQL = "SELECT id FROM book_candidates WHERE id=? AND club_id=? AND status='open'";

const CANDIDATE_BOOK_SQL = "SELECT title,author,total_pages,cover_theme FROM book_candidates WHERE id=? AND club_id=? AND status='open'";

const CLEAR_OTHER_VOTES_SQL = 'DELETE FROM candidate_votes WHERE user_id=? AND candidate_id IN '
  + '(SELECT id FROM book_candidates WHERE club_id=? AND id<>?)';

const PROMOTED_BOOK_INSERT_SQL = "INSERT INTO books (id,title,author,total_pages,cover_theme,edition_label,created_at) "
  + "VALUES (?,?,?,?,?,'',?)";

const OPEN_LIBRARY_SEARCH_URL = 'https://openlibrary.org/search.json?q=';
const OPEN_LIBRARY_SEARCH_FIELDS = '&limit=10&fields=key,title,author_name,first_publish_year,number_of_pages_median,isbn,publisher';

const WEBHOOK_EVENT_INSERT_SQL = 'INSERT OR IGNORE INTO webhook_events (provider,event_id,processed_at) VALUES (?,?,?)';

app.use('/api/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Origin, Cookie');
});

app.use('/api/*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== c.env.APP_BASE_URL.replace(/\/$/, '') && !(localHost(c.req.url) && LOCAL_ORIGINS.includes(origin))) {
    return c.json({ error: 'Origem não autorizada.' }, 403);
  }
  if (origin) {
    c.header('Access-Control-Allow-Origin', origin);
    c.header('Access-Control-Allow-Credentials', 'true');
    c.header('Vary', 'Origin, Cookie');
  }
  if (c.req.method === 'OPTIONS') {
    c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    c.header('Access-Control-Allow-Headers', 'Content-Type');
    return c.body(null, 204);
  }
  return next();
});

app.get('/api/health', async c => {
  try {
    await c.env.DB.prepare('SELECT 1').first();
    return c.json({ status: 'ok', db: 'ok' });
  } catch {
    return c.json({ status: 'error', db: 'error' }, 503);
  }
});

app.post('/api/auth/guest', async c => {
  const input = await body(c.req.raw);
  const displayName = label(input.displayName);
  if (!displayName) return c.json({ error: 'Nome inválido.' }, 400);
  const userId = id();
  const token = crypto.randomUUID() + crypto.randomUUID();
  const timestamp = now();
  const handle = `@${userId.slice(0, 8)}`;
  const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO users (id,auth_provider,display_name,handle,created_at,updated_at) VALUES (?,?,?,?,?,?)')
      .bind(userId, 'guest', displayName, handle, timestamp, timestamp),
    c.env.DB.prepare(SESSION_INSERT_SQL).bind(await digest(token), userId, expiresAt, timestamp, timestamp),
  ]);
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    secure: secureCookie(c.req.url),
    sameSite: 'Lax',
    path: '/',
    maxAge: 30 * 86400,
  });
  return c.json({ id: userId, displayName }, 201);
});

app.get('/api/auth/google', c => {
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) {
    return c.json({ error: 'Google OAuth ainda não configurado.' }, 501);
  }
  const state = crypto.randomUUID() + crypto.randomUUID();
  const redirect = new URL('/api/auth/google/callback', c.req.url).toString();
  setCookie(c, OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    secure: secureCookie(c.req.url),
    sameSite: 'Lax',
    path: '/api/auth/google',
    maxAge: 600,
  });
  const params = new URLSearchParams({
    client_id: c.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirect,
    response_type: 'code',
    scope: 'openid profile email',
    state,
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
});

app.get('/api/auth/google/callback', async c => {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const expected = getCookie(c, OAUTH_STATE_COOKIE);
  deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/api/auth/google', secure: secureCookie(c.req.url) });
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) {
    return c.json({ error: 'Google OAuth ainda não configurado.' }, 501);
  }
  if (!code || !state || !expected || state !== expected) {
    return c.json({ error: 'Sessão de autenticação inválida.' }, 400);
  }
  const redirect = new URL('/api/auth/google/callback', c.req.url).toString();
  try {
    const profile = await googleProfile({
      code,
      clientId: c.env.GOOGLE_CLIENT_ID,
      secret: c.env.GOOGLE_CLIENT_SECRET,
      redirect,
    });
    const userId = await googleUser(c.env.DB, profile);
    const timestamp = now();
    const token = crypto.randomUUID() + crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 30 * 86400000).toISOString();
    await c.env.DB.prepare(SESSION_INSERT_SQL).bind(await digest(token), userId, expiresAt, timestamp, timestamp).run();
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      secure: secureCookie(c.req.url),
      sameSite: 'Lax',
      path: '/',
      maxAge: 30 * 86400,
    });
    return c.redirect(c.env.APP_BASE_URL);
  } catch {
    return c.json({ error: 'Autenticação indisponível.' }, 503);
  }
});

app.use('/api/*', async (c, next) => {
  if (
    c.req.path === '/api/books/search'
    || c.req.path === '/api/billing/webhook'
    || c.req.path === '/api/billing/checkout'
  ) return next();
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return c.json({ error: 'Não autenticado.' }, 401);
  const session = await c.env.DB.prepare('SELECT user_id FROM sessions WHERE id_hash=? AND expires_at>?')
    .bind(await digest(token), now())
    .first<{ user_id: string }>();
  if (!session) return c.json({ error: 'Sessão expirada.' }, 401);
  c.set('userId', session.user_id);
  return next();
});

app.get('/api/auth/me', async c => c.json(
  await c.env.DB.prepare('SELECT id,display_name,handle,auth_provider FROM users WHERE id=?')
    .bind(c.get('userId'))
    .first(),
));

app.get('/api/me', async c => c.json(
  await c.env.DB.prepare('SELECT id,display_name,handle,auth_provider FROM users WHERE id=?')
    .bind(c.get('userId'))
    .first(),
));

app.patch('/api/me', async c => {
  const displayName = label((await body(c.req.raw)).displayName);
  if (!displayName) return c.json({ error: 'Nome inválido.' }, 400);
  const userId = c.get('userId');
  await c.env.DB.prepare('UPDATE users SET display_name=?,updated_at=? WHERE id=?').bind(displayName, now(), userId).run();
  return c.json(await c.env.DB.prepare('SELECT id,display_name,handle,auth_provider FROM users WHERE id=?').bind(userId).first());
});

app.post('/api/auth/logout', async c => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await c.env.DB.prepare('DELETE FROM sessions WHERE id_hash=?').bind(await digest(token)).run();
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: secureCookie(c.req.url) });
  return c.json({ ok: true });
});

app.get('/api/solo/activity', async c => {
  const year = calendarYear(c.req.query('year') ?? String(new Date().getUTCFullYear()));
  if (year === null) return c.json({ error: 'Ano inválido.' }, 400);
  return c.json(await getSoloActivity({ db: c.env.DB, userId: c.get('userId'), year }));
});

app.put('/api/goals/:year', async c => {
  const year = calendarYear(c.req.param('year'));
  if (year === null) return c.json({ error: 'Ano inválido.' }, 400);
  const result = await upsertReadingGoal({ db: c.env.DB, userId: c.get('userId'), year, input: await body(c.req.raw) });
  if ('error' in result) return c.json({ error: result.error }, result.status);
  return c.json(result);
});

app.post('/api/solo/:id/check-in', async c => {
  const result = await checkInSolo({ db: c.env.DB, userId: c.get('userId'), readingId: c.req.param('id'), input: await body(c.req.raw) });
  if ('error' in result) return c.json({ error: result.error }, result.status);
  return c.json(result.data, result.status);
});

app.get('/api/solo', async c => {
  const userId = c.get('userId');
  const records = await c.env.DB.prepare(SOLO_RECORDS_SQL).bind(userId).all<Record<string, unknown>>();
  const readings = await Promise.all(records.results.map(async row => {
    const notes = await c.env.DB.prepare(SOLO_NOTES_SQL).bind(row.id, userId).all<Record<string, unknown>>();
    const normalizedNotes = notes.results.map(note => ({
      id: note.id,
      page: note.page,
      body: note.body,
      quote: note.is_quote === 1,
      tone: note.tone ?? null,
      createdAt: note.createdAt,
    }));
    return {
      id: row.id,
      book: {
        title: row.title,
        author: row.author,
        totalPages: row.total_pages,
        editionLabel: row.edition_label,
        coverTheme: row.cover_theme,
      },
      currentPage: row.current_page,
      status: row.status,
      rating: row.rating ?? null,
      startedAt: row.started_at,
      updatedAt: row.updated_at,
      ...(row.finished_at ? { finishedAt: row.finished_at } : {}),
      notes: normalizedNotes,
    };
  }));
  return c.json(readings);
});

app.post('/api/solo', async c => {
  const input = await body(c.req.raw);
  const book = typeof input.book === 'object' && input.book && !Array.isArray(input.book)
    ? input.book as Record<string, unknown>
    : {};
  const title = label(book.title);
  const author = label(book.author);
  const total = book.totalPages;
  const edition = editionLabel(book.editionLabel);
  if (!title || !author || !page(total, 100000) || total === 0) return c.json({ error: 'Livro inválido.' }, 400);
  if (edition === null) return c.json({ error: 'Edição inválida.' }, 400);
  const fields = soloFields(input, total);
  if ('error' in fields) return c.json({ error: fields.error }, 400);
  const bookId = id();
  const readingId = id();
  const timestamp = now();
  const currentPage = fieldValue(fields, 'current_page') ?? 0;
  const status = fieldValue(fields, 'status') ?? 'reading';
  const rating = fieldValue(fields, 'rating') ?? null;
  const startedAt = fieldValue(fields, 'started_at') ?? timestamp;
  const finishedAt = fieldValue(fields, 'finished_at') ?? null;
  await c.env.DB.batch([
    c.env.DB.prepare(SOLO_BOOK_INSERT_SQL).bind(bookId, title, author, total, edition, coverTheme(book.coverTheme), timestamp),
    c.env.DB.prepare(SOLO_READING_INSERT_SQL).bind(
      readingId,
      c.get('userId'),
      bookId,
      status,
      currentPage,
      rating,
      startedAt,
      finishedAt,
      timestamp,
    ),
  ]);
  return c.json({ id: readingId, bookId, currentPage, status, rating, startedAt, finishedAt, updatedAt: timestamp }, 201);
});

app.patch('/api/solo/:id/progress', async c => {
  const reading = await c.env.DB.prepare(SOLO_PROGRESS_READING_SQL)
    .bind(c.req.param('id'), c.get('userId'))
    .first<{ total_pages: number }>();
  if (!reading) return c.json({ error: 'Leitura não encontrada.' }, 404);
  const input = await body(c.req.raw);
  if (!page(input.currentPage, reading.total_pages)) return c.json({ error: 'Página inválida.' }, 400);
  await c.env.DB.prepare('UPDATE solo_readings SET current_page=?,updated_at=? WHERE id=? AND user_id=?')
    .bind(input.currentPage, now(), c.req.param('id'), c.get('userId'))
    .run();
  return c.json({ currentPage: input.currentPage });
});

app.patch('/api/solo/:id', async c => {
  const reading = await c.env.DB.prepare(SOLO_READING_ROW_SQL)
    .bind(c.req.param('id'), c.get('userId'))
    .first<SoloReadingRow>();
  if (!reading) return c.json({ error: 'Leitura não encontrada.' }, 404);
  const input = await body(c.req.raw);
  const patch = await soloBookPatch({ db: c.env.DB, reading, userId: c.get('userId'), input });
  if ('error' in patch) return c.json({ error: patch.error }, patch.status);
  await c.env.DB.batch(soloWriteStatements({ db: c.env.DB, reading, userId: c.get('userId'), patch, timestamp: now() }));
  const row = await soloPatchRow(c.env.DB, reading.id, c.get('userId'));
  if (!row) return c.json({ error: 'Leitura não encontrada.' }, 404);
  return c.json({
    id: row.id,
    status: row.status,
    currentPage: row.current_page,
    rating: row.rating,
    startedAt: row.started_at,
    finishedAt: row.finished_at,
    updatedAt: row.updated_at,
    book: {
      title: row.title,
      author: row.author,
      totalPages: row.total_pages,
      editionLabel: row.edition_label,
      coverTheme: row.cover_theme,
    },
  });
});

app.post('/api/solo/:id/notes', async c => {
  const reading = await c.env.DB.prepare(SOLO_NOTE_READING_SQL)
    .bind(c.req.param('id'), c.get('userId'))
    .first<{ book_id: string; total_pages: number }>();
  if (!reading) return c.json({ error: 'Leitura não encontrada.' }, 404);
  const input = await body(c.req.raw);
  const text = label(input.body, 2000);
  if (!text || !page(input.page, reading.total_pages) || input.page === 0 || !tone(input.tone)) {
    return c.json({ error: 'Nota inválida.' }, 400);
  }
  const noteId = id();
  const toneValue = input.tone ?? null;
  const isQuote = input.quote === true ? 1 : 0;
  const timestamp = now();
  await c.env.DB.prepare(SOLO_NOTE_INSERT_SQL)
    .bind(noteId, c.get('userId'), reading.book_id, c.req.param('id'), input.page, text, toneValue, isQuote, timestamp)
    .run();
  return c.json({ id: noteId, page: input.page, body: text, tone: toneValue, quote: isQuote === 1, createdAt: timestamp }, 201);
});

app.delete('/api/solo/:id/notes/:noteId', async c => {
  const result = await c.env.DB.prepare(NOTE_SOFT_DELETE_SQL)
    .bind(now(), c.req.param('noteId'), c.req.param('id'), c.get('userId'))
    .run();
  return result.meta.changes === 1 ? c.json({ ok: true }) : c.json({ error: 'Nota não encontrada.' }, 404);
});

app.delete('/api/solo/:id', async c => {
  const reading = await c.env.DB.prepare('SELECT id FROM solo_readings WHERE id=? AND user_id=?')
    .bind(c.req.param('id'), c.get('userId'))
    .first<{ id: string }>();
  if (!reading) return c.json({ error: 'Leitura não encontrada.' }, 404);
  await c.env.DB.batch([
    c.env.DB.prepare(DELETE_PRIVATE_NOTE_REACTIONS_SQL).bind(reading.id, c.get('userId')),
    c.env.DB.prepare(DETACH_CLUB_NOTES_SQL).bind(reading.id),
    c.env.DB.prepare(DELETE_PRIVATE_NOTES_SQL).bind(reading.id, c.get('userId')),
    c.env.DB.prepare('DELETE FROM solo_readings WHERE id=? AND user_id=?').bind(reading.id, c.get('userId')),
  ]);
  return c.json({ ok: true });
});

app.get('/api/clubs', async c => {
  const userId = c.get('userId');
  const results = await c.env.DB.batch([c.env.DB.prepare(CLUBS_SQL).bind(userId), ...clubSummaryStatements({ db: c.env.DB, userId })]);
  const summaries = clubSummaries(results.slice(1));
  return c.json((results[0].results as Array<Record<string, unknown>>).map(({ milestone_page, milestone_date, ...row }) => ({
    ...row,
    milestone: milestone_page ? { targetPage: milestone_page, targetDate: milestone_date } : null,
    ...summaries.get(String(row.id)),
  })));
});

app.get('/api/clubs/pulse', async c => c.json(await getClubPulse({
  db: c.env.DB,
  userId: c.get('userId'),
  limit: pulseLimit(c.req.query('limit')),
})));

app.get('/api/clubs/:id', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const results = await c.env.DB.batch([
    c.env.DB.prepare(CLUB_DETAIL_SQL).bind(userId, clubId),
    c.env.DB.prepare(CLUB_CANDIDATES_SQL).bind(userId, clubId),
    ...clubSummaryStatements({ db: c.env.DB, userId }),
  ]);
  const club = results[0].results[0] as { id: string; name: string; tagline: string; invite_code: string; my_role: string; current_page: number; book_title: string; book_author: string; total_pages: number; book_cover_theme: string; milestone_page: number | null; milestone_date: string | null } | undefined;
  if (!club) return c.json({ error: 'Acesso negado.' }, 403);
  const candidates = results[1] as D1Result<{ id: string; title: string; author: string; total_pages: number; pitch: string; cover_theme: string; suggested_by: string; created_at: string; votes_count: number; voted_by_me: number }>;
  const summary = clubSummaries(results.slice(2)).get(clubId);
  return c.json({
    id: club.id,
    name: club.name,
    tagline: club.tagline,
    inviteCode: club.invite_code,
    myRole: club.my_role,
    ...summary,
    currentPage: club.current_page,
    book: {
      title: club.book_title,
      author: club.book_author,
      totalPages: club.total_pages,
      coverTheme: club.book_cover_theme,
    },
    milestone: club.milestone_page ? { targetPage: club.milestone_page, targetDate: club.milestone_date } : null,
    candidates: candidates.results.map(row => ({
      id: row.id,
      title: row.title,
      author: row.author,
      totalPages: row.total_pages,
      pitch: row.pitch,
      coverTheme: row.cover_theme,
      suggestedBy: row.suggested_by,
      createdAt: row.created_at,
      votesCount: row.votes_count,
      votedByMe: row.voted_by_me === 1,
    })),
  });
});

app.put('/api/clubs/:id/milestone', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  const input = await body(c.req.raw);
  const targetPage = input.targetPage;
  const targetDate = input.targetDate;
  if (input.clear === true || (targetPage === null && targetDate === null)) {
    await c.env.DB.prepare('DELETE FROM club_milestones WHERE club_id=?').bind(clubId).run();
    return c.json({ milestone: null });
  }
  if (!page(targetPage, m.total_pages) || targetPage < 1 || !isCalendarDate(targetDate)) {
    return c.json({ error: 'Meta inválida.' }, 400);
  }
  const timestamp = now();
  const result = await c.env.DB.batch([
    c.env.DB.prepare(MILESTONE_UPSERT_SQL).bind(clubId, targetPage, targetDate, timestamp),
    c.env.DB.prepare(MILESTONE_OUTGROWN_SQL).bind(clubId, clubId),
  ]);
  if (result[1].meta.changes) return c.json({ error: 'Meta maior que o livro atual.' }, 409);
  return c.json({ milestone: { targetPage, targetDate } });
});

app.post('/api/clubs', async c => {
  const input = await body(c.req.raw);
  const book = typeof input.book === 'object' && input.book ? input.book as Record<string, unknown> : {};
  const name = label(input.name);
  const title = label(book.title);
  const author = label(book.author);
  const total = book.totalPages;
  if (!name || !title || !author || !page(total, 100000) || total === 0) return c.json({ error: 'Clube inválido.' }, 400);
  const clubId = id();
  const bookId = id();
  const inviteCode = crypto.randomUUID().replaceAll('-', '');
  const timestamp = now();
  const user = c.get('userId');
  await c.env.DB.batch([
    c.env.DB.prepare(CLUB_BOOK_INSERT_SQL).bind(bookId, title, author, total, coverTheme(book.coverTheme), timestamp),
    c.env.DB.prepare(CLUB_INSERT_SQL).bind(clubId, user, name, bookId, inviteCode, timestamp),
    c.env.DB.prepare(CLUB_MEMBER_INSERT_SQL).bind(clubId, user, 'owner', timestamp, timestamp),
  ]);
  return c.json({ id: clubId, inviteCode }, 201);
});

app.post('/api/clubs/join/:inviteCode', async c => {
  const club = await c.env.DB.prepare(INVITE_LOOKUP_SQL)
    .bind(c.req.param('inviteCode'))
    .first<{ id: string }>();
  if (!club) return c.json({ error: 'Convite inválido.' }, 404);
  const timestamp = now();
  await c.env.DB.prepare(CLUB_MEMBER_JOIN_SQL).bind(club.id, c.get('userId'), timestamp, timestamp).run();
  return c.json({ id: club.id });
});

app.delete('/api/clubs/:id/members/me', async c => {
  const ok = await leaveClub({ db: c.env.DB, clubId: c.req.param('id'), userId: c.get('userId') });
  if (!ok) return c.json({ error: 'Clube não encontrado.' }, 404);
  return c.json({ ok: true });
});

app.get('/api/clubs/:id/pulse', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const current = await member(c.env.DB, clubId, userId);
  if (!current) return c.json({ error: 'Acesso negado.' }, 403);
  const filter = pulseFilter(c.req.query('filter'));
  if (!filter) return c.json({ error: 'Filtro inválido.' }, 400);
  const pulse = await getSingleClubPulse({ db: c.env.DB, userId, clubId, filter, limit: clubPulseLimit(c.req.query('limit')) });
  return c.json({ clubId, currentPage: current.current_page, totalPages: current.total_pages, ...pulse });
});

app.get('/api/clubs/:id/wall', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  return c.json({
    ...await wall(c.env.DB, { clubId, userId }),
    total_pages: m.total_pages,
    book_title: m.book_title,
    book_author: m.book_author,
  });
});

app.patch('/api/clubs/:id/progress', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  const input = await body(c.req.raw);
  if (!page(input.currentPage, m.total_pages)) return c.json({ error: 'Página inválida.' }, 400);
  const timestamp = now();
  const result = await c.env.DB.batch([
    ...recordClubProgressStatements({ db: c.env.DB, clubId, userId, bookId: m.active_book_id, newPage: input.currentPage, timestamp }),
    c.env.DB.prepare(CLUB_PROGRESS_UPDATE_SQL).bind(input.currentPage, timestamp, clubId, userId),
    ...wallStatements(c.env.DB, { clubId, userId }),
  ]);
  return c.json({
    currentPage: input.currentPage,
    progressPercent: Math.floor(input.currentPage * 100 / m.total_pages),
    isNextBookVoteOpen: input.currentPage * 100 >= m.total_pages * 80,
    unlocked: result[3].results,
    lockedTeasers: result[4].results,
  });
});

app.post('/api/clubs/:id/notes', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  const input = await body(c.req.raw);
  const text = label(input.body, 2000);
  if (!text || !page(input.page, m.total_pages) || input.page === 0 || input.page > m.current_page || !tone(input.tone)) {
    return c.json({ error: 'Nota inválida.' }, 400);
  }
  const noteId = id();
  await c.env.DB.prepare(CLUB_NOTE_INSERT_SQL)
    .bind(noteId, userId, m.active_book_id, clubId, input.page, text, label(input.tone) || null, now())
    .run();
  return c.json({ id: noteId }, 201);
});

app.post('/api/clubs/:id/notes/:noteId/react', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  const input = await body(c.req.raw);
  if (!['senti_igual', 'boa_leitura', 'marquei'].includes(String(input.kind))) {
    return c.json({ error: 'Reação inválida.' }, 400);
  }
  const result = await c.env.DB.prepare(NOTE_REACTION_INSERT_SQL)
    .bind(input.kind, now(), c.req.param('noteId'), clubId, userId)
    .run();
  if (!result.meta.changes) return c.json({ error: 'Nota indisponível.' }, 403);
  return c.json({ ok: true });
});

app.post('/api/clubs/:id/candidates', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  const input = await body(c.req.raw);
  const title = label(input.title);
  const author = label(input.author);
  const pitch = label(input.pitch ?? '', 280);
  const total = input.totalPages;
  if (!title || !author || !page(total, 100000) || total === 0 || (input.pitch != null && !pitch && String(input.pitch).trim() !== '')) {
    return c.json({ error: 'Sugestão inválida.' }, 400);
  }
  const candidateId = id();
  await c.env.DB.prepare(CANDIDATE_INSERT_SQL)
    .bind(candidateId, clubId, title, author, total, pitch, coverTheme(input.coverTheme), userId, now())
    .run();
  return c.json({ id: candidateId }, 201);
});

app.post('/api/clubs/:id/candidates/:candidateId/vote', async c => {
  const clubId = c.req.param('id');
  const candidateId = c.req.param('candidateId');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  const candidate = await c.env.DB.prepare(OPEN_CANDIDATE_SQL)
    .bind(candidateId, clubId)
    .first<{ id: string }>();
  if (!candidate) return c.json({ error: 'Sugestão não encontrada.' }, 404);
  const existing = await c.env.DB.prepare('SELECT 1 AS voted FROM candidate_votes WHERE candidate_id=? AND user_id=?')
    .bind(candidateId, userId)
    .first<{ voted: number }>();
  const voted = !existing;
  await c.env.DB.batch([
    c.env.DB.prepare(CLEAR_OTHER_VOTES_SQL).bind(userId, clubId, candidateId),
    voted
      ? c.env.DB.prepare('INSERT OR IGNORE INTO candidate_votes (candidate_id,user_id,created_at) VALUES (?,?,?)')
        .bind(candidateId, userId, now())
      : c.env.DB.prepare('DELETE FROM candidate_votes WHERE candidate_id=? AND user_id=?')
        .bind(candidateId, userId),
  ]);
  return c.json({ voted });
});

app.post('/api/clubs/:id/candidates/:candidateId/promote', async c => {
  const clubId = c.req.param('id');
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return c.json({ error: 'Acesso negado.' }, 403);
  const candidate = await c.env.DB.prepare(CANDIDATE_BOOK_SQL)
    .bind(c.req.param('candidateId'), clubId)
    .first<{ title: string; author: string; total_pages: number; cover_theme: string }>();
  if (!candidate) return c.json({ error: 'Sugestão não encontrada.' }, 404);
  const bookId = id();
  const timestamp = now();
  await c.env.DB.batch([
    c.env.DB.prepare(PROMOTED_BOOK_INSERT_SQL).bind(
      bookId,
      candidate.title,
      candidate.author,
      candidate.total_pages,
      candidate.cover_theme,
      timestamp,
    ),
    c.env.DB.prepare('UPDATE clubs SET active_book_id=? WHERE id=?').bind(bookId, clubId),
    c.env.DB.prepare('UPDATE club_members SET current_page=0,updated_at=? WHERE club_id=?').bind(timestamp, clubId),
    c.env.DB.prepare('DELETE FROM candidate_votes WHERE candidate_id IN (SELECT id FROM book_candidates WHERE club_id=?)')
      .bind(clubId),
    c.env.DB.prepare('DELETE FROM book_candidates WHERE club_id=?').bind(clubId),
    c.env.DB.prepare('DELETE FROM club_milestones WHERE club_id=?').bind(clubId),
  ]);
  return c.json({ bookId });
});

app.get('/api/books/search', async c => {
  const query = (c.req.query('q') || '').trim();
  if (query.length < 2 || query.length > 100) return c.json({ items: [], degraded: false }, 400);
  const minute = Math.floor(Date.now() / 60000);
  const clientHash = await digest(c.req.header('CF-Connecting-IP') || 'unknown');
  const limited = await rateLimited(c.env.DB, clientHash, minute);
  if (limited) return c.json({ error: 'Muitas buscas. Tente novamente em instantes.' }, 429);
  const degraded = limited === null;
  const isbn = query.replace(/[\s-]/g, '');
  try {
    if (/^(?:\d{13}|\d{9}[\dXx])$/.test(isbn)) {
      const book = await isbnBook(isbn);
      if (book) return c.json({ items: [book], degraded });
    }
    const response = await fetch(
      `${OPEN_LIBRARY_SEARCH_URL}${encodeURIComponent(query)}${OPEN_LIBRARY_SEARCH_FIELDS}`,
      { signal: AbortSignal.timeout(4000) },
    );
    if (!response.ok) throw new Error('Busca indisponível.');
    const data = await response.json() as { docs?: Record<string, unknown>[] };
    const docs = Array.isArray(data.docs) ? data.docs : [];
    const items = docs
      .filter(item => item.number_of_pages_median !== 0 && typeof item.title === 'string' && typeof item.key === 'string')
      .map(item => ({
        externalId: item.key,
        title: item.title,
        author: Array.isArray(item.author_name) ? item.author_name[0] || 'Autoria desconhecida' : 'Autoria desconhecida',
        totalPages: typeof item.number_of_pages_median === 'number' && item.number_of_pages_median > 0
          ? item.number_of_pages_median
          : null,
        year: item.first_publish_year || null,
        isbn: Array.isArray(item.isbn) ? item.isbn[0] : null,
        publisher: Array.isArray(item.publisher) ? item.publisher[0] : null,
        source: 'open_library',
      }));
    return c.json({ items, degraded });
  } catch {
    return c.json({ items: [], degraded: true });
  }
});

app.post('/api/billing/checkout', c => c.json({ error: 'Pagamento indisponível.' }, 501));

app.post('/api/billing/webhook', async c => {
  const secret = c.env.BILLING_WEBHOOK_SECRET;
  const signature = c.req.header('x-signature') || '';
  if (!secret || !/^[a-f0-9]{64}$/i.test(signature)) return c.json({ error: 'Assinatura inválida.' }, 401);
  const raw = await c.req.text();
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['verify'],
  );
  const bytes = new Uint8Array(signature.match(/../g)!.map(pair => parseInt(pair, 16)));
  if (!await crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(raw))) {
    return c.json({ error: 'Assinatura inválida.' }, 401);
  }
  let event: Record<string, unknown>;
  try {
    event = JSON.parse(raw);
  } catch {
    return c.json({ error: 'Evento inválido.' }, 400);
  }
  const eventId = label(event.id);
  const provider = label(event.provider);
  if (!eventId || !provider) return c.json({ error: 'Evento inválido.' }, 400);
  const result = await c.env.DB.prepare(WEBHOOK_EVENT_INSERT_SQL).bind(provider, eventId, now()).run();
  return c.json({ ok: true, duplicate: result.meta.changes === 0 });
});

export default app;
