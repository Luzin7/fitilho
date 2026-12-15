import { presentError } from '@shared/errors/error.presenter';
import { InvalidBookError, InvalidEditionError, ReadingNotFoundError, InvalidPageError, InvalidNoteError, NoteNotFoundError, ReadingLinkedToOtherUserNoteError } from './solo.errors';
import type { Context } from 'hono';
import type { Env } from '@shared/http/env';
import { body, id, label, now } from '@shared/http/request';
import { coverTheme, editionLabel, page, tone } from '@shared/http/validation';
import { fieldValue, soloBookPatch, soloFields, soloPatchRow, soloWriteStatements } from './solo.service';
import { createReading, deleteReading, findReading, foreignClubNote, insertNote, listReadings, readingForNote, readingForPatch, readingForProgress, softDeleteNote, updateProgress } from './solo.repository';


export const handleGetSolo = async (c: Context<Env>) => {
  const userId = c.get('userId');
  const { records, notes } = await listReadings(c.env.DB, userId);
  const notesByReading = new Map<unknown, Record<string, unknown>[]>();
  for (const note of notes) {
    const group = notesByReading.get(note.solo_reading_id) || [];
    group.push(note);
    notesByReading.set(note.solo_reading_id, group);
  }
  const readings = records.map(row => {
    const normalizedNotes = (notesByReading.get(row.id) || []).map(note => ({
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
  });
  return c.json(readings);
};

export const handlePostSolo = async (c: Context<Env>) => {
  const input = await body(c.req.raw);
  const book = typeof input.book === 'object' && input.book && !Array.isArray(input.book)
    ? input.book as Record<string, unknown>
    : {};
  const title = label(book.title);
  const author = label(book.author);
  const total = book.totalPages;
  const edition = editionLabel(book.editionLabel);
  if (!title || !author || !page(total, 100000) || total === 0) return presentError(c, new InvalidBookError());
  if (edition === null) return presentError(c, new InvalidEditionError());
  const fields = soloFields(input, total);
  if ('error' in fields) return presentError(c, fields.error);
  const bookId = id();
  const readingId = id();
  const timestamp = now();
  const currentPage = fieldValue(fields, 'current_page') ?? 0;
  const status = fieldValue(fields, 'status') ?? 'reading';
  const rating = fieldValue(fields, 'rating') ?? null;
  const startedAt = fieldValue(fields, 'started_at') ?? timestamp;
  const finishedAt = fieldValue(fields, 'finished_at') ?? null;
  await createReading({ db: c.env.DB, book: [bookId, title, author, total, edition, coverTheme(book.coverTheme), timestamp], reading: [readingId, c.get('userId'), bookId, status, currentPage, rating, startedAt, finishedAt, timestamp] });
  return c.json({ id: readingId, bookId, currentPage, status, rating, startedAt, finishedAt, updatedAt: timestamp }, 201);
};

export const handlePatchSoloByIdProgress = async (c: Context<Env>) => {
  const reading = await readingForProgress({ db: c.env.DB, readingId: c.req.param('id')!, userId: c.get('userId') });
  if (!reading) return presentError(c, new ReadingNotFoundError());
  const input = await body(c.req.raw);
  if (!page(input.currentPage, reading.total_pages)) return presentError(c, new InvalidPageError());
  await updateProgress({ db: c.env.DB, page: input.currentPage, timestamp: now(), readingId: c.req.param('id')!, userId: c.get('userId') });
  return c.json({ currentPage: input.currentPage });
};

export const handlePatchSoloById = async (c: Context<Env>) => {
  const reading = await readingForPatch({ db: c.env.DB, readingId: c.req.param('id')!, userId: c.get('userId') });
  if (!reading) return presentError(c, new ReadingNotFoundError());
  const input = await body(c.req.raw);
  const patch = await soloBookPatch({ db: c.env.DB, reading, userId: c.get('userId'), input });
  if ('error' in patch) return presentError(c, patch.error);
  await c.env.DB.batch(soloWriteStatements({ db: c.env.DB, reading, userId: c.get('userId'), patch, timestamp: now() }));
  const row = await soloPatchRow(c.env.DB, reading.id, c.get('userId'));
  if (!row) return presentError(c, new ReadingNotFoundError());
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
};

export const handlePostSoloByIdNotes = async (c: Context<Env>) => {
  const reading = await readingForNote({ db: c.env.DB, readingId: c.req.param('id')!, userId: c.get('userId') });
  if (!reading) return presentError(c, new ReadingNotFoundError());
  const input = await body(c.req.raw);
  const text = label(input.body, 2000);
  if (!text || !page(input.page, reading.total_pages) || input.page === 0 || !tone(input.tone)) {
    return presentError(c, new InvalidNoteError());
  }
  const noteId = id();
  const toneValue = input.tone ?? null;
  const isQuote = input.quote === true ? 1 : 0;
  const timestamp = now();
  await insertNote(c.env.DB, [noteId, c.get('userId'), reading.book_id, c.req.param('id')!, input.page, text, toneValue, isQuote, timestamp]);
  return c.json({ id: noteId, page: input.page, body: text, tone: toneValue, quote: isQuote === 1, createdAt: timestamp }, 201);
};

export const handleDeleteSoloByIdNotesByNoteid = async (c: Context<Env>) => {
  const result = await softDeleteNote(c.env.DB, [now(), c.req.param('noteId')!, c.req.param('id')!, c.get('userId')]);
  return result.meta.changes === 1 ? c.json({ ok: true }) : presentError(c, new NoteNotFoundError());
};

export const handleDeleteSoloById = async (c: Context<Env>) => {
  const reading = await findReading({ db: c.env.DB, readingId: c.req.param('id')!, userId: c.get('userId') });
  if (!reading) return presentError(c, new ReadingNotFoundError());
  const foreignNote = await foreignClubNote({ db: c.env.DB, readingId: reading.id, userId: c.get('userId') });
  if (foreignNote) return presentError(c, new ReadingLinkedToOtherUserNoteError());
  await deleteReading({ db: c.env.DB, readingId: reading.id, userId: c.get('userId') });
  return c.json({ ok: true });
};
