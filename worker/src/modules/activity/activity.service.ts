import { isCalendarDate, page, parseDate, tone } from '../../lib/validation';
import { id, label, now } from '../../lib/http';

type Input = Record<string, unknown>;
type Failure = { error: string; status: 400 | 404 | 409 };
type NoteInput = { id: string; body: string; tone: string | null; quote: boolean };
type CheckIn = { clientEventId: string; toPage: number; localDate: string; fromPage?: number; recordedAt: string; syncCurrentPage: boolean; note: NoteInput | null };
type Reading = { id: string; book_id: string; current_page: number; total_pages: number };
type Scope = { db: D1Database; userId: string; readingId: string };

export function safeId(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
}
export function calendarYear(value: unknown): number | null {
  if (typeof value !== 'string' || !/^\d{4}$/.test(value)) return null;
  const year = Number(value);
  return year >= 2000 && year <= 2100 ? year : null;
}
function validNote(value: unknown, toPage: number): NoteInput | null | false {
  if (value === undefined) return null;
  if (!value || typeof value !== 'object' || Array.isArray(value) || toPage === 0) return false;
  const note = value as Input;
  const text = label(note.body, 2000);
  if (!safeId(note.id) || !text || !tone(note.tone) || (note.quote !== undefined && typeof note.quote !== 'boolean')) return false;
  return { id: note.id, body: text, tone: typeof note.tone === 'string' ? note.tone : null, quote: note.quote === true };
}
export function validateCheckIn(input: Input, totalPages: number): CheckIn | Failure {
  if (!safeId(input.clientEventId) || !page(input.toPage, totalPages) || !isCalendarDate(input.localDate)) return { error: 'Check-in inválido.', status: 400 };
  if (input.fromPage !== undefined && !page(input.fromPage, totalPages)) return { error: 'Página inicial inválida.', status: 400 };
  if (input.syncCurrentPage !== undefined && typeof input.syncCurrentPage !== 'boolean') return { error: 'Sincronização inválida.', status: 400 };
  const recordedAt = input.recordedAt === undefined ? now() : typeof input.recordedAt === 'string' && input.recordedAt.includes('T') ? parseDate(input.recordedAt) : null;
  const note = validNote(input.note, input.toPage);
  if (!recordedAt || note === false) return { error: 'Nota ou data inválida.', status: 400 };
  return { clientEventId: input.clientEventId, toPage: input.toPage, localDate: input.localDate, fromPage: input.fromPage as number | undefined, recordedAt, syncCurrentPage: input.syncCurrentPage !== false, note };
}
async function getReading({ db, userId, readingId }: Scope): Promise<Reading | null> {
  return db.prepare('SELECT s.id,s.book_id,s.current_page,b.total_pages FROM solo_readings s JOIN books b ON b.id=s.book_id WHERE s.id=? AND s.user_id=?')
    .bind(readingId, userId).first<Reading>();
}
async function getEvent({ db, eventId }: { db: D1Database; eventId: string }) {
  return db.prepare('SELECT user_id,solo_reading_id,note_id,operation_id FROM reading_checkin_events WHERE id=?')
    .bind(eventId).first<{ user_id: string; solo_reading_id: string | null; note_id: string | null; operation_id: string }>();
}
async function responseData({ db, readingId, userId, eventId, noteId }: Scope & { eventId: string; noteId: string | null }) {
  const reading = await getReading({ db, readingId, userId });
  const log = await db.prepare('SELECT id,solo_reading_id AS soloReadingId,local_date AS localDate,from_page AS fromPage,to_page AS toPage,pages_delta AS pagesDelta,recorded_at AS recordedAt FROM reading_progress_logs WHERE id=? AND user_id=?').bind(eventId, userId).first();
  const note = noteId ? await db.prepare('SELECT id,page,body,tone,is_quote,created_at AS createdAt FROM reading_notes WHERE id=? AND author_id=? AND solo_reading_id=?').bind(noteId, userId, readingId).first<Record<string, unknown>>() : null;
  return { currentPage: reading?.current_page ?? 0, log: log ?? null, note: note ? { id: note.id, page: note.page, body: note.body, tone: note.tone, quote: note.is_quote === 1, createdAt: note.createdAt } : null };
}
function checkInStatements({ db, userId, readingId, reading, input, operation }: Scope & { reading: Reading; input: CheckIn; operation: string }): D1PreparedStatement[] {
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
async function legacyReplay(scope: Scope & { input: CheckIn }): Promise<{ status: 200; data: object } | Failure> {
  const existing = await scope.db.prepare('SELECT user_id,solo_reading_id FROM reading_progress_logs WHERE id=?').bind(scope.input.clientEventId).first<{ user_id: string; solo_reading_id: string | null }>();
  if (!existing || existing.user_id !== scope.userId || existing.solo_reading_id !== scope.readingId) return { error: 'Identificador em uso.', status: 409 };
  const previous = await responseData({ ...scope, eventId: scope.input.clientEventId, noteId: scope.input.note?.id ?? null });
  return { status: 200, data: { ...previous, duplicate: true } };
}
export async function checkInSolo(scope: Scope & { input: Input }): Promise<{ status: 200 | 201; data: object } | Failure> {
  const reading = await getReading(scope);
  if (!reading) return { error: 'Leitura não encontrada.', status: 404 };
  const input = validateCheckIn(scope.input, reading.total_pages);
  if ('error' in input) return input;
  const operation = id();
  await scope.db.batch(checkInStatements({ ...scope, reading, input, operation }));
  const event = await getEvent({ db: scope.db, eventId: input.clientEventId });
  if (!event) return legacyReplay({ ...scope, input });
  if (event.user_id !== scope.userId || event.solo_reading_id !== scope.readingId) return { error: 'Identificador em uso.', status: 409 };
  const data = await responseData({ ...scope, eventId: input.clientEventId, noteId: event.note_id });
  return event.operation_id === operation ? { status: 201, data } : { status: 200, data: { ...data, duplicate: true } };
}
export async function getSoloActivity({ db, userId, year }: { db: D1Database; userId: string; year: number }) {
  const goal = await db.prepare('SELECT year,target_books AS targetBooks,target_pages AS targetPages,updated_at AS updatedAt FROM reading_goals WHERE user_id=? AND year=?').bind(userId, year).first();
  const logs = await db.prepare('SELECT id,solo_reading_id AS soloReadingId,local_date AS localDate,from_page AS fromPage,to_page AS toPage,pages_delta AS pagesDelta,recorded_at AS recordedAt FROM reading_progress_logs WHERE user_id=? AND local_date>=? AND local_date<=? ORDER BY local_date,recorded_at,id').bind(userId, `${year - 1}-12-15`, `${year}-12-31`).all();
  return { year, goal: goal ?? null, progressLogs: logs.results };
}
function goalCount(value: unknown, max: number): boolean {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= max);
}
export async function upsertReadingGoal({ db, userId, year, input }: { db: D1Database; userId: string; year: number; input: Input }): Promise<{ goal: object | null } | Failure> {
  if (input.clear === true || (input.targetBooks === null && (input.targetPages === undefined || input.targetPages === null))) {
    await db.prepare('DELETE FROM reading_goals WHERE user_id=? AND year=?').bind(userId, year).run();
    return { goal: null };
  }
  const targetPages = input.targetPages ?? null;
  if (!goalCount(input.targetBooks, 1000) || !goalCount(targetPages, 500000)) return { error: 'Meta inválida.', status: 400 };
  const updatedAt = now();
  await db.prepare('INSERT INTO reading_goals (user_id,year,target_books,target_pages,updated_at) VALUES (?,?,?,?,?) ON CONFLICT(user_id,year) DO UPDATE SET target_books=excluded.target_books,target_pages=excluded.target_pages,updated_at=excluded.updated_at').bind(userId, year, input.targetBooks, targetPages, updatedAt).run();
  return { goal: { year, targetBooks: input.targetBooks, targetPages, updatedAt } };
}
