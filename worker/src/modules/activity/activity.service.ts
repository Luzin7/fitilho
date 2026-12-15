import type { AppError } from '@shared/errors/domain-error';
import { InvalidCheckInError, InvalidInitialPageError, InvalidSyncError, InvalidNoteOrDateError, IdentifierInUseError, ReadingNotFoundError, InvalidGoalError } from './activity.errors';
import { isCalendarDate, page, parseDate, tone } from '@shared/http/validation';
import { id, label, now } from '@shared/http/request';
import { activityRows, checkInStatements, clearGoal, getEvent, getReading, legacyLog, responseData, storeGoal } from './activity.repository';

type Input = Record<string, unknown>;
type Failure = { error: AppError; status: 400 | 404 | 409 };
type NoteInput = { id: string; body: string; tone: string | null; quote: boolean };
export type CheckIn = { clientEventId: string; toPage: number; localDate: string; fromPage?: number; recordedAt: string; syncCurrentPage: boolean; note: NoteInput | null };
export type Reading = { id: string; book_id: string; current_page: number; total_pages: number };
export type Scope = { db: D1Database; userId: string; readingId: string };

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
  if (!safeId(input.clientEventId) || !page(input.toPage, totalPages) || !isCalendarDate(input.localDate)) return { error: new InvalidCheckInError(), status: 400 };
  if (input.fromPage !== undefined && !page(input.fromPage, totalPages)) return { error: new InvalidInitialPageError(), status: 400 };
  if (input.syncCurrentPage !== undefined && typeof input.syncCurrentPage !== 'boolean') return { error: new InvalidSyncError(), status: 400 };
  const recordedAt = input.recordedAt === undefined ? now() : typeof input.recordedAt === 'string' && input.recordedAt.includes('T') ? parseDate(input.recordedAt) : null;
  const note = validNote(input.note, input.toPage);
  if (!recordedAt || note === false) return { error: new InvalidNoteOrDateError(), status: 400 };
  return { clientEventId: input.clientEventId, toPage: input.toPage, localDate: input.localDate, fromPage: input.fromPage as number | undefined, recordedAt, syncCurrentPage: input.syncCurrentPage !== false, note };
}
async function legacyReplay(scope: Scope & { input: CheckIn }): Promise<{ status: 200; data: object } | Failure> {
  const existing = await legacyLog(scope.db, scope.input.clientEventId);
  if (!existing || existing.user_id !== scope.userId || existing.solo_reading_id !== scope.readingId) return { error: new IdentifierInUseError(), status: 409 };
  const previous = await responseData({ ...scope, eventId: scope.input.clientEventId, noteId: scope.input.note?.id ?? null });
  return { status: 200, data: { ...previous, duplicate: true } };
}
export async function checkInSolo(scope: Scope & { input: Input }): Promise<{ status: 200 | 201; data: object } | Failure> {
  const reading = await getReading(scope);
  if (!reading) return { error: new ReadingNotFoundError(), status: 404 };
  const input = validateCheckIn(scope.input, reading.total_pages);
  if ('error' in input) return input;
  const operation = id();
  await scope.db.batch(checkInStatements({ ...scope, reading, input, operation }));
  const event = await getEvent({ db: scope.db, eventId: input.clientEventId });
  if (!event) return legacyReplay({ ...scope, input });
  if (event.user_id !== scope.userId || event.solo_reading_id !== scope.readingId) return { error: new IdentifierInUseError(), status: 409 };
  const data = await responseData({ ...scope, eventId: input.clientEventId, noteId: event.note_id });
  return event.operation_id === operation ? { status: 201, data } : { status: 200, data: { ...data, duplicate: true } };
}
export async function getSoloActivity({ db, userId, year }: { db: D1Database; userId: string; year: number }) {
  return activityRows({ db, userId, year });
}
function goalCount(value: unknown, max: number): boolean {
  return value === null || (typeof value === 'number' && Number.isSafeInteger(value) && value >= 1 && value <= max);
}
export async function upsertReadingGoal({ db, userId, year, input }: { db: D1Database; userId: string; year: number; input: Input }): Promise<{ goal: object | null } | Failure> {
  if (input.clear === true || (input.targetBooks === null && (input.targetPages === undefined || input.targetPages === null))) {
    await clearGoal({ db, userId, year });
    return { goal: null };
  }
  const targetPages = input.targetPages ?? null;
  if (!goalCount(input.targetBooks, 1000) || !goalCount(targetPages, 500000)) return { error: new InvalidGoalError(), status: 400 };
  const updatedAt = now();
  await storeGoal({ db, userId, year, targetBooks: input.targetBooks, targetPages, updatedAt });
  return { goal: { year, targetBooks: input.targetBooks, targetPages, updatedAt } };
}
