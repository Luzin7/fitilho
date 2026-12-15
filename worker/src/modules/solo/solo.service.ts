import { bookLinked, totalFitsNotes } from './solo.repository';
export { soloPatchRow, soloWriteStatements } from './solo.repository';
import type { AppError } from '@shared/errors/domain-error';
import { InvalidNoteError, InvalidStatusError, InvalidPageError, InvalidStartDateError, InvalidFinishDateError, InvalidTitleError, InvalidAuthorError, InvalidEditionError, InvalidPageCountError, InvalidCoverError, InvalidBookError, BookUsedByClubError, NothingToUpdateError, PageCountBelowExistingNoteError } from './solo.errors';
import { label, now } from '@shared/http/request';
import { editionLabel, halfStar, isCoverTheme, page, parseDate } from '@shared/http/validation';

export type UpdateFields = { columns: string[]; values: unknown[] };

export type SoloReadingRow = { id: string; book_id: string; total_pages: number };

export type SoloBookPatch = { bookFields: UpdateFields; fields: UpdateFields; totalPagesSent: number | null };

type SoloPatchError = { error: AppError; status: 400 | 409 };

export type SoloPatchRow = {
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

function validateReadingFields(input: Record<string, unknown>, totalPages: number): AppError | null {
  if ('rating' in input && !halfStar(input.rating)) return new InvalidNoteError();
  if ('status' in input && (typeof input.status !== 'string' || !SOLO_STATUSES.includes(input.status))) return new InvalidStatusError();
  if ('currentPage' in input && !page(input.currentPage, totalPages)) return new InvalidPageError();
  return null;
}

function soloReadingFields(input: Record<string, unknown>, totalPages: number): UpdateFields | { error: AppError } {
  const error = validateReadingFields(input, totalPages);
  if (error) return { error };
  const fields: UpdateFields = { columns: [], values: [] };
  if ('rating' in input) {
    fields.columns.push('rating');
    fields.values.push(input.rating);
  }
  if ('status' in input) {
    fields.columns.push('status');
    fields.values.push(input.status);
  }
  if ('currentPage' in input) {
    fields.columns.push('current_page');
    fields.values.push(input.currentPage);
  }
  return fields;
}

function soloDateFields(input: Record<string, unknown>): UpdateFields | { error: AppError } {
  const fields: UpdateFields = { columns: [], values: [] };
  if ('startedAt' in input) {
    const startedAt = parseDate(input.startedAt);
    if (!startedAt) return { error: new InvalidStartDateError() };
    fields.columns.push('started_at');
    fields.values.push(startedAt);
  }
  if ('finishedAt' in input) {
    const finishedAt = input.finishedAt === null ? null : parseDate(input.finishedAt);
    if (finishedAt === null && input.finishedAt !== null) return { error: new InvalidFinishDateError() };
    fields.columns.push('finished_at');
    fields.values.push(finishedAt);
  }
  return fields;
}

export function soloFields(input: Record<string, unknown>, totalPages: number): UpdateFields | { error: AppError } {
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

function validateBookTextFields(book: Record<string, unknown>): AppError | null {
  if ('title' in book && !label(book.title)) return new InvalidTitleError();
  if ('author' in book && !label(book.author)) return new InvalidAuthorError();
  if ('editionLabel' in book && editionLabel(book.editionLabel) === null) return new InvalidEditionError();
  return null;
}

function soloBookTextFields(book: Record<string, unknown>): UpdateFields | { error: AppError } {
  const error = validateBookTextFields(book);
  if (error) return { error };
  const fields: UpdateFields = { columns: [], values: [] };
  if ('title' in book) {
    fields.columns.push('title');
    fields.values.push(label(book.title));
  }
  if ('author' in book) {
    fields.columns.push('author');
    fields.values.push(label(book.author));
  }
  if ('editionLabel' in book) {
    const edition = editionLabel(book.editionLabel);
    fields.columns.push('edition_label');
    fields.values.push(edition);
  }
  return fields;
}

function soloBookMetaFields(book: Record<string, unknown>): UpdateFields | { error: AppError } {
  const fields: UpdateFields = { columns: [], values: [] };
  if ('totalPages' in book) {
    if (!page(book.totalPages, 100000) || book.totalPages === 0) return { error: new InvalidPageCountError() };
    fields.columns.push('total_pages');
    fields.values.push(book.totalPages);
  }
  if ('coverTheme' in book) {
    if (!isCoverTheme(book.coverTheme)) return { error: new InvalidCoverError() };
    fields.columns.push('cover_theme');
    fields.values.push(book.coverTheme);
  }
  return fields;
}

function soloBookFields(book: Record<string, unknown>): UpdateFields | { error: AppError } {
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
  if (!isPlainBook(value)) return { error: new InvalidBookError(), status: 400 };
  if (!SOLO_BOOK_KEYS.some(key => key in value)) return { fields: { columns: [], values: [] } };
  const fields = soloBookFields(value);
  if ('error' in fields) return { error: fields.error, status: 400 };
  return clubLinked ? { error: new BookUsedByClubError(), status: 409 } : { fields };
}

export async function soloBookPatch(
  { db, reading, userId, input }: {
    db: D1Database;
    reading: SoloReadingRow;
    userId: string;
    input: Record<string, unknown>;
  },
): Promise<SoloBookPatch | SoloPatchError> {
  const linked = await bookLinked(db, reading.book_id);
  const book = resolveBookUpdate(input.book !== undefined, input.book, linked);
  if ('error' in book) return book;
  const bookTotal = fieldValue(book.fields, 'total_pages');
  const totalPagesSent = typeof bookTotal === 'number' ? bookTotal : null;
  const total = totalPagesSent ?? reading.total_pages;
  const fields = soloFields(input, total);
  if ('error' in fields) return { error: fields.error, status: 400 };
  if (!fields.columns.length && !book.fields.columns.length) return { error: new NothingToUpdateError(), status: 400 };
  if (totalPagesSent !== null && !(await totalFitsNotes({ db, readingId: reading.id, userId, total: totalPagesSent }))) {
    return { error: new PageCountBelowExistingNoteError(), status: 400 };
  }
  return { bookFields: book.fields, fields, totalPagesSent };
}
