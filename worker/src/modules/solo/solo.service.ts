import { label, now } from '../../lib/http';
import { editionLabel, halfStar, isCoverTheme, page, parseDate } from '../../lib/validation';

export type UpdateFields = { columns: string[]; values: unknown[] };

export type SoloReadingRow = { id: string; book_id: string; total_pages: number };

type SoloBookPatch = { bookFields: UpdateFields; fields: UpdateFields; totalPagesSent: number | null };

type SoloPatchError = { error: string; status: 400 | 409 };

type SoloPatchRow = {
  id: string;
  status: string;
  current_page: number;
  rating: number | null;
  started_at: string;
  finished_at: string | null;
  updated_at: string;
  title: string;
  author: string;
  total_pages: number;
  cover_theme: string;
  edition_label: string;
};

const SOLO_STATUSES = ['want_to_read', 'reading', 'finished', 'abandoned'];

const SOLO_BOOK_KEYS = ['title', 'author', 'editionLabel', 'totalPages', 'coverTheme'];

const SOLO_PATCH_ROW_SQL = 'SELECT s.id,s.status,s.current_page,s.rating,s.started_at,s.finished_at,s.updated_at,'
  + 'b.title,b.author,b.total_pages,b.cover_theme,b.edition_label FROM solo_readings s JOIN books b ON b.id=s.book_id '
  + 'WHERE s.id=? AND s.user_id=?';

const HIGHEST_PRIVATE_NOTE_PAGE_SQL = "SELECT max(page) AS page FROM reading_notes WHERE solo_reading_id=? "
  + "AND author_id=? AND visibility='private' AND deleted_at IS NULL";

function soloReadingFields(input: Record<string, unknown>, totalPages: number): UpdateFields | { error: string } {
  const fields: UpdateFields = { columns: [], values: [] };
  if ('rating' in input) {
    if (!halfStar(input.rating)) return { error: 'Nota inválida.' };
    fields.columns.push('rating');
    fields.values.push(input.rating);
  }
  if ('status' in input) {
    if (typeof input.status !== 'string' || !SOLO_STATUSES.includes(input.status)) return { error: 'Status inválido.' };
    fields.columns.push('status');
    fields.values.push(input.status);
  }
  if ('currentPage' in input) {
    if (!page(input.currentPage, totalPages)) return { error: 'Página inválida.' };
    fields.columns.push('current_page');
    fields.values.push(input.currentPage);
  }
  return fields;
}

function soloDateFields(input: Record<string, unknown>): UpdateFields | { error: string } {
  const fields: UpdateFields = { columns: [], values: [] };
  if ('startedAt' in input) {
    const startedAt = parseDate(input.startedAt);
    if (!startedAt) return { error: 'Data de início inválida.' };
    fields.columns.push('started_at');
    fields.values.push(startedAt);
  }
  if ('finishedAt' in input) {
    const finishedAt = input.finishedAt === null ? null : parseDate(input.finishedAt);
    if (finishedAt === null && input.finishedAt !== null) return { error: 'Data de término inválida.' };
    fields.columns.push('finished_at');
    fields.values.push(finishedAt);
  }
  return fields;
}

export function soloFields(input: Record<string, unknown>, totalPages: number): UpdateFields | { error: string } {
  const reading = soloReadingFields(input, totalPages);
  if ('error' in reading) return reading;
  const dates = soloDateFields(input);
  if ('error' in dates) return dates;
  const columns = [...reading.columns, ...dates.columns];
  const values = [...reading.values, ...dates.values];
  if (!dates.columns.includes('finished_at') && 'status' in input) {
    columns.push('finished_at');
    values.push(input.status === 'finished' ? now() : null);
  }
  return { columns, values };
}

export function fieldValue(fields: UpdateFields, column: string): unknown {
  return fields.columns.includes(column) ? fields.values[fields.columns.indexOf(column)] : undefined;
}

function soloBookTextFields(book: Record<string, unknown>): UpdateFields | { error: string } {
  const fields: UpdateFields = { columns: [], values: [] };
  if ('title' in book) {
    if (!label(book.title)) return { error: 'Título inválido.' };
    fields.columns.push('title');
    fields.values.push(label(book.title));
  }
  if ('author' in book) {
    if (!label(book.author)) return { error: 'Autoria inválida.' };
    fields.columns.push('author');
    fields.values.push(label(book.author));
  }
  if ('editionLabel' in book) {
    const edition = editionLabel(book.editionLabel);
    if (edition === null) return { error: 'Edição inválida.' };
    fields.columns.push('edition_label');
    fields.values.push(edition);
  }
  return fields;
}

function soloBookMetaFields(book: Record<string, unknown>): UpdateFields | { error: string } {
  const fields: UpdateFields = { columns: [], values: [] };
  if ('totalPages' in book) {
    if (!page(book.totalPages, 100000) || book.totalPages === 0) return { error: 'Total de páginas inválido.' };
    fields.columns.push('total_pages');
    fields.values.push(book.totalPages);
  }
  if ('coverTheme' in book) {
    if (!isCoverTheme(book.coverTheme)) return { error: 'Capa inválida.' };
    fields.columns.push('cover_theme');
    fields.values.push(book.coverTheme);
  }
  return fields;
}

function soloBookFields(book: Record<string, unknown>): UpdateFields | { error: string } {
  const text = soloBookTextFields(book);
  if ('error' in text) return text;
  const meta = soloBookMetaFields(book);
  if ('error' in meta) return meta;
  return { columns: [...text.columns, ...meta.columns], values: [...text.values, ...meta.values] };
}

function isPlainBook(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function resolveBookUpdate(present: boolean, value: unknown, clubLinked: boolean): { fields: UpdateFields } | SoloPatchError {
  if (!present) return { fields: { columns: [], values: [] } };
  if (!isPlainBook(value)) return { error: 'Livro inválido.', status: 400 };
  if (!SOLO_BOOK_KEYS.some(key => key in value)) return { fields: { columns: [], values: [] } };
  const fields = soloBookFields(value);
  if ('error' in fields) return { error: fields.error, status: 400 };
  return clubLinked ? { error: 'Livro em uso por um clube.', status: 409 } : { fields };
}

async function totalFitsNotes(
  { db, readingId, userId, total }: { db: D1Database; readingId: string; userId: string; total: number },
): Promise<boolean> {
  const highest = await db.prepare(HIGHEST_PRIVATE_NOTE_PAGE_SQL)
    .bind(readingId, userId)
    .first<{ page: number | null }>();
  return !highest?.page || highest.page <= total;
}

export async function soloBookPatch(
  { db, reading, userId, input }: {
    db: D1Database;
    reading: SoloReadingRow;
    userId: string;
    input: Record<string, unknown>;
  },
): Promise<SoloBookPatch | SoloPatchError> {
  const linked = Boolean(
    await db.prepare('SELECT 1 AS linked FROM clubs WHERE active_book_id=?').bind(reading.book_id).first(),
  );
  const book = resolveBookUpdate(input.book !== undefined, input.book, linked);
  if ('error' in book) return book;
  const bookTotal = fieldValue(book.fields, 'total_pages');
  const totalPagesSent = typeof bookTotal === 'number' ? bookTotal : null;
  const total = totalPagesSent ?? reading.total_pages;
  const fields = soloFields(input, total);
  if ('error' in fields) return { error: fields.error, status: 400 };
  if (!fields.columns.length && !book.fields.columns.length) return { error: 'Nada para atualizar.', status: 400 };
  if (totalPagesSent !== null && !(await totalFitsNotes({ db, readingId: reading.id, userId, total: totalPagesSent }))) {
    return { error: 'Total de páginas menor que a página de uma anotação existente.', status: 400 };
  }
  return { bookFields: book.fields, fields, totalPagesSent };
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
