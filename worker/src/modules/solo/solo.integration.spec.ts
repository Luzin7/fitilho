import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request, TestFailure } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

it('creates solo readings, advances progress, and saves private notes', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  expect(created.status).toBe(201);
  const reading = await created.json() as { id: string };
  expect((await request(`/api/solo/${reading.id}/progress`, 'PATCH', { currentPage: 20 }, cookie)).status).toBe(200);
  expect((await request(`/api/solo/${reading.id}/notes`, 'POST', { page: 20, body: 'Minha nota' }, cookie)).status).toBe(201);
  expect((await request(
    `/api/solo/${reading.id}/notes`,
    'POST',
    { page: 20, body: 'Minha nota', tone: ['virada'] },
    cookie,
  )).status).toBe(400);
  expect((await (await request('/api/solo', 'GET', undefined, cookie)).json() as unknown[]).length).toBe(1);
});

it('creates a solo reading with initial progress, status and dates', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
    currentPage: 12,
    status: 'reading',
    rating: 4.5,
    startedAt: '2026-01-05',
    finishedAt: '2026-02-10T10:00:00-03:00',
  }, cookie);
  expect(created.status).toBe(201);
  expect(await created.json()).toEqual({
    id: expect.any(String),
    bookId: expect.any(String),
    currentPage: 12,
    status: 'reading',
    rating: 4.5,
    startedAt: '2026-01-05T00:00:00.000Z',
    finishedAt: '2026-02-10T13:00:00.000Z',
    updatedAt: expect.any(String),
  });
  const list = await (await request('/api/solo', 'GET', undefined, cookie)).json() as Array<Record<string, unknown>>;
  expect(list[0]).toMatchObject({
    currentPage: 12,
    status: 'reading',
    rating: 4.5,
    startedAt: '2026-01-05T00:00:00.000Z',
    finishedAt: '2026-02-10T13:00:00.000Z',
    notes: [],
  });
});

it('auto-finishes a solo reading created as finished and rejects invalid optional fields', async () => {
  const cookie = await guest('Ana');
  const book = { title: 'Livro', author: 'Autora', totalPages: 80 };
  const finished = await (await request('/api/solo', 'POST', { book, status: 'finished' }, cookie)).json() as { finishedAt: string };
  expect(finished.finishedAt).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
  const plain = await request('/api/solo', 'POST', { book: { title: 'Sem extras', author: 'Autora', totalPages: 60 } }, cookie);
  expect(plain.status).toBe(201);
  expect(await plain.json()).toMatchObject({ currentPage: 0, status: 'reading', rating: null, finishedAt: null });
  for (const extra of [
    { status: 'paused' },
    { status: ['finished'] },
    { currentPage: 81 },
    { rating: 4.2 },
    { startedAt: '2026-02-30' },
    { finishedAt: 'ontem' },
  ]) {
    expect((await request('/api/solo', 'POST', { book, ...extra }, cookie)).status).toBe(400);
  }
});

it('marks quote notes and soft-deletes only the author private note', async () => {
  const owner = await guest('Ana');
  const other = await guest('Bia');
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, owner)).json() as { id: string };
  const url = `/api/solo/${reading.id}/notes`;
  const quoted = await (await request(url, 'POST', { page: 10, body: 'Frase marcada', tone: 'trecho', quote: true }, owner)).json() as { id: string };
  expect(quoted).toMatchObject({ page: 10, body: 'Frase marcada', tone: 'trecho', quote: true, createdAt: expect.any(String) });
  const plain = await (await request(url, 'POST', { page: 11, body: 'Sem citação' }, owner)).json() as { id: string };
  expect(plain).toMatchObject({ quote: false, tone: null });
  const stringQuote = await (await request(url, 'POST', { page: 12, body: 'Citação textual', quote: 'true' }, owner)).json() as { id: string };
  expect(stringQuote).toMatchObject({ quote: false });
  const listQuote = await (await request(url, 'POST', { page: 13, body: 'Citação em lista', quote: ['true'] }, owner)).json() as { id: string; quote: boolean };
  expect(listQuote.quote).toBe(false);
  const notes = async () => ((await (await request('/api/solo', 'GET', undefined, owner)).json()) as Array<{
    notes: Array<Record<string, unknown>>;
  }>)[0].notes;
  expect((await notes()).find(note => note.id === quoted.id)).toMatchObject({ quote: true });
  expect((await notes()).find(note => note.id === plain.id)).toMatchObject({ quote: false, tone: null });
  const otherReading = await (await request('/api/solo', 'POST', {
    book: { title: 'Outro', author: 'Autora', totalPages: 50 },
  }, other)).json() as { id: string };
  const c = await club(owner);
  database.prepare(
    'INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,club_id,visibility,page,body,created_at) '
      + "VALUES ('club-note',(SELECT id FROM users WHERE display_name='Ana'),"
      + "(SELECT active_book_id FROM clubs WHERE id=?),?,?,'club',1,'Nota pública','2026-01-01T00:00:00.000Z')",
  ).run(c.id, reading.id, c.id);
  expect((await request(`/api/solo/${reading.id}/notes/club-note`, 'DELETE', undefined, owner)).status).toBe(404);
  expect((await request(`/api/solo/${otherReading.id}/notes/${plain.id}`, 'DELETE', undefined, owner)).status).toBe(404);
  expect((await request('/api/solo', 'OPTIONS')).headers.get('access-control-allow-methods')).toContain('DELETE');
  expect((await request(`/api/solo/${reading.id}/notes/${plain.id}`, 'DELETE', undefined, other)).status).toBe(404);
  expect(await (await request(`/api/solo/${reading.id}/notes/${plain.id}`, 'DELETE', undefined, owner)).json()).toEqual({ ok: true });
  expect((await request(`/api/solo/${reading.id}/notes/${plain.id}`, 'DELETE', undefined, owner)).status).toBe(404);
  expect((await notes()).map(note => note.id)).toEqual([quoted.id, stringQuote.id, listQuote.id]);
});

it('persists the solo book edition label', async () => {
  const cookie = await guest('Ana');
  expect((await request('/api/solo', 'POST', {
    book: { title: 'Com edição', author: 'Autora', totalPages: 100, editionLabel: '  2ª edição  ' },
  }, cookie)).status).toBe(201);
  expect((await request('/api/solo', 'POST', {
    book: { title: 'Sem edição', author: 'Autora', totalPages: 100 },
  }, cookie)).status).toBe(201);
  const list = await (await request('/api/solo', 'GET', undefined, cookie)).json() as Array<{ book: Record<string, unknown> }>;
  expect(list.find(item => item.book.title === 'Com edição')?.book).toMatchObject({ editionLabel: '2ª edição' });
  expect(list.find(item => item.book.title === 'Sem edição')?.book).toMatchObject({ editionLabel: '' });
  for (const editionLabel of [7, ['2ª edição'], 'x'.repeat(121)]) {
    expect((await request('/api/solo', 'POST', {
      book: { title: 'Edição inválida', author: 'Autora', totalPages: 100, editionLabel },
    }, cookie)).status).toBe(400);
  }
});

it('patches every solo book field and reflects it in the response', async () => {
  const cookie = await guest('Ana');
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, cookie)).json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  const response = await request(url, 'PATCH', {
    book: { title: 'Novo título', author: 'Nova autoria', editionLabel: 'Bolso', totalPages: 120, coverTheme: 'noturno_tinta' },
  }, cookie);
  expect(response.status).toBe(200);
  expect(await response.json()).toMatchObject({
    id: reading.id,
    status: 'reading',
    currentPage: 0,
    book: { title: 'Novo título', author: 'Nova autoria', totalPages: 120, editionLabel: 'Bolso', coverTheme: 'noturno_tinta' },
  });
  expect((await (await request('/api/solo', 'GET', undefined, cookie)).json() as Array<{ book: Record<string, unknown> }>)[0].book)
    .toMatchObject({ title: 'Novo título', author: 'Nova autoria', totalPages: 120, editionLabel: 'Bolso', coverTheme: 'noturno_tinta' });
  for (const book of [{ title: '' }, { author: '   ' }, { editionLabel: 7 }, { totalPages: 0 }, { coverTheme: 'rosa' }]) {
    expect((await request(url, 'PATCH', { book }, cookie)).status).toBe(400);
  }
});

it('rejects a solo total below the highest note page', async () => {
  const cookie = await guest('Ana');
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, cookie)).json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  await request(`${url}/notes`, 'POST', { page: 80, body: 'Nota alta' }, cookie);
  const rejected = await request(url, 'PATCH', { book: { totalPages: 70 } }, cookie);
  expect(rejected.status).toBe(400);
  expect(await rejected.json()).toEqual({ error: 'Total de páginas menor que a página de uma anotação existente.' });
  expect(database.prepare('SELECT total_pages FROM books WHERE title=?').get('Livro')?.total_pages).toBe(100);
});

it('rejects a non-object book and ignores one with no recognized keys', async () => {
  const owner = await guest('Ana');
  const other = await guest('Bia');
  const c = await club(owner);
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Pessoal', author: 'Autora', totalPages: 100 },
  }, owner)).json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  const clubBook = (database.prepare('SELECT active_book_id FROM clubs WHERE id=?').get(c.id) as { active_book_id: string }).active_book_id;
  database.prepare('UPDATE solo_readings SET book_id=? WHERE id=?').run(clubBook, reading.id);
  const before = database.prepare('SELECT title,author,total_pages,edition_label,cover_theme FROM books WHERE id=?').get(clubBook);
  for (const book of [null, [], 'x', 5, true]) {
    const response = await request(url, 'PATCH', { book }, owner);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Livro inválido.' });
  }
  for (const book of [{}, { isbn: '9788535902778' }]) {
    const response = await request(url, 'PATCH', { book }, owner);
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: 'Nada para atualizar.' });
  }
  expect(database.prepare('SELECT title,author,total_pages,edition_label,cover_theme FROM books WHERE id=?').get(clubBook)).toEqual(before);
  const rated = await request(url, 'PATCH', { book: {}, rating: 5 }, owner);
  expect(rated.status).toBe(200);
  expect(await rated.json()).toMatchObject({ rating: 5, book: { title: 'Livro', totalPages: 100 } });
  expect(database.prepare('SELECT rating FROM solo_readings WHERE id=?').get(reading.id)?.rating).toBe(5);
  expect(database.prepare('SELECT title,author,total_pages,edition_label,cover_theme FROM books WHERE id=?').get(clubBook)).toEqual(before);
  expect((await request(url, 'PATCH', { rating: 4 }, other)).status).toBe(404);
});

it('clamps the stored page inside the update when only the total shrinks', async () => {
  const cookie = await guest('Ana');
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 200 },
  }, cookie)).json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  database.prepare('UPDATE solo_readings SET current_page=150 WHERE id=?').run(reading.id);
  expect(await (await request(url, 'PATCH', { book: { totalPages: 100 } }, cookie)).json())
    .toMatchObject({ currentPage: 100, book: { totalPages: 100 } });
  expect(database.prepare('SELECT current_page FROM solo_readings WHERE id=?').get(reading.id)?.current_page).toBe(100);
  database.prepare('UPDATE solo_readings SET current_page=40 WHERE id=?').run(reading.id);
  expect(await (await request(url, 'PATCH', { book: { totalPages: 100 } }, cookie)).json()).toMatchObject({ currentPage: 40 });
  expect(database.prepare('SELECT current_page FROM solo_readings WHERE id=?').get(reading.id)?.current_page).toBe(40);
});

it('keeps a concurrent progress write when the total shrinks in the same patch', async () => {
  const cookie = await guest('Ana');
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 200 },
  }, cookie)).json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  database.prepare('UPDATE solo_readings SET current_page=150 WHERE id=?').run(reading.id);
  const d1 = env.DB;
  const prepare = d1.prepare.bind(d1);
  let raced = false;
  env.DB = {
    ...d1,
    prepare: (sql: string) => {
      const statement = prepare(sql) as unknown as { first: (...args: unknown[]) => Promise<unknown> };
      if (!sql.includes('s.id,s.book_id')) return statement as unknown as ReturnType<typeof prepare>;
      const first = statement.first.bind(statement);
      statement.first = async (...args: unknown[]) => {
        const row = await first(...args);
        if (!raced) {
          raced = true;
          database.prepare('UPDATE solo_readings SET current_page=40 WHERE id=?').run(reading.id);
        }
        return row;
      };
      return statement as unknown as ReturnType<typeof prepare>;
    },
  } as unknown as D1Database;
  expect(await (await request(url, 'PATCH', { book: { totalPages: 100 } }, cookie)).json())
    .toMatchObject({ currentPage: 40, book: { totalPages: 100 } });
  expect(database.prepare('SELECT current_page FROM solo_readings WHERE id=?').get(reading.id)?.current_page).toBe(40);
});

it('clamps the stored solo page when the total shrinks', async () => {
  const cookie = await guest('Ana');
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, cookie)).json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  await request(url, 'PATCH', { currentPage: 90 }, cookie);
  expect(await (await request(url, 'PATCH', { book: { totalPages: 60 } }, cookie)).json())
    .toMatchObject({ currentPage: 60, book: { totalPages: 60 } });
  expect((await request(url, 'PATCH', { book: { totalPages: 50 }, currentPage: 51 }, cookie)).status).toBe(400);
  expect((await (await request('/api/solo', 'GET', undefined, cookie)).json() as Array<{ currentPage: number }>)[0].currentPage).toBe(60);
});

it('keeps the stored page when a patch does not send a new total', async () => {
  const cookie = await guest('Ana');
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, cookie)).json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  database.prepare('UPDATE solo_readings SET current_page=150 WHERE id=?').run(reading.id);
  expect(await (await request(url, 'PATCH', { rating: 5 }, cookie)).json())
    .toMatchObject({ rating: 5, currentPage: 150, book: { totalPages: 100 } });
  expect(database.prepare('SELECT current_page FROM solo_readings WHERE id=?').get(reading.id)?.current_page).toBe(150);
});

it('rolls back the whole delete batch when a statement fails', async () => {
  const owner = await guest('Ana');
  const c = await club(owner);
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, owner)).json() as { id: string };
  await guest('Bia');
  const note = await (await request(`/api/solo/${reading.id}/notes`, 'POST', { page: 10, body: 'Nota' }, owner)).json() as { id: string };
  const userId = (database.prepare("SELECT id FROM users WHERE display_name='Ana'").get() as { id: string }).id;
  database.prepare(
    "INSERT INTO note_reactions (note_id,user_id,reaction_key,created_at) VALUES (?,?,'marquei','2026-01-01T00:00:00.000Z')",
  ).run(note.id, userId);
  database.prepare(
    'INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,club_id,visibility,page,body,created_at) '
      + "VALUES ('club-note',?,(SELECT book_id FROM solo_readings WHERE id=?),?,?,'club',1,"
      + "'Nota do clube','2026-01-01T00:00:00.000Z')",
  ).run(userId, reading.id, reading.id, c.id);
  const real = env.DB;
  const failing = "DELETE FROM reading_notes WHERE solo_reading_id=? AND visibility='private'";
  env.DB = {
    prepare: (sql: string) => sql.startsWith(failing)
      ? { bind: () => ({ run: async () => { throw new TestFailure('batch fault'); } }) } as unknown as D1PreparedStatement
      : real.prepare(sql),
    batch: real.batch,
  } as unknown as D1Database;
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, owner)).status).toBe(500);
  expect(database.prepare('SELECT count(*) AS count FROM solo_readings WHERE id=?').get(reading.id)?.count).toBe(1);
  expect(database.prepare("SELECT count(*) AS count FROM reading_notes WHERE solo_reading_id=? AND visibility='private'").get(reading.id)?.count).toBe(1);
  expect(database.prepare('SELECT count(*) AS count FROM note_reactions WHERE note_id=?').get(note.id)?.count).toBe(1);
  expect(database.prepare("SELECT solo_reading_id FROM reading_notes WHERE id='club-note'").get()?.solo_reading_id).toBe(reading.id);
});

it('falls back to the default cover theme when the value is unknown', async () => {
  const cookie = await guest('Ana');
  expect((await request('/api/solo', 'POST', {
    book: { title: 'Sem tema', author: 'Autora', totalPages: 100, coverTheme: 'tema_invalido' },
  }, cookie)).status).toBe(201);
  expect((await request('/api/solo', 'POST', {
    book: { title: 'Tema válido', author: 'Autora', totalPages: 100, coverTheme: 'noturno_tinta' },
  }, cookie)).status).toBe(201);
  expect((await request('/api/clubs', 'POST', {
    name: 'Leituras',
    book: { title: 'Clube tema', author: 'Autora', totalPages: 100, coverTheme: 'outro_invalido' },
  }, cookie)).status).toBe(201);
  expect(database.prepare('SELECT cover_theme FROM books WHERE title=?').get('Sem tema')?.cover_theme).toBe('sebo_creme');
  expect(database.prepare('SELECT cover_theme FROM books WHERE title=?').get('Tema válido')?.cover_theme).toBe('noturno_tinta');
  expect(database.prepare('SELECT cover_theme FROM books WHERE title=?').get('Clube tema')?.cover_theme).toBe('sebo_creme');
});

it('round-trips half-star solo ratings and rejects values outside 0.5..5', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  expect(await (await request(`/api/solo/${reading.id}`, 'PATCH', { rating: 3.5 }, cookie)).json()).toMatchObject({ rating: 3.5 });
  expect(await (await request(`/api/solo/${reading.id}`, 'PATCH', { rating: 0.5 }, cookie)).json()).toMatchObject({ rating: 0.5 });
  const list = await (await request('/api/solo', 'GET', undefined, cookie)).json() as Array<Record<string, unknown>>;
  expect(list[0]).toMatchObject({ rating: 0.5, status: 'reading' });
  expect(await (await request(`/api/solo/${reading.id}`, 'PATCH', { rating: null }, cookie)).json()).toMatchObject({ rating: null });
  expect((await (await request('/api/solo', 'GET', undefined, cookie)).json() as Array<Record<string, unknown>>)[0].rating).toBeNull();
  for (const rating of [0, 3.3, 5.5, '3', 6]) {
    expect((await request(`/api/solo/${reading.id}`, 'PATCH', { rating }, cookie)).status).toBe(400);
  }
  expect((await request(`/api/solo/${reading.id}`, 'PATCH', {}, cookie)).status).toBe(400);
  const raw = await app.request(`/api/solo/${reading.id}`, {
    method: 'PATCH',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: '{"rating":NaN}',
  }, env);
  expect(raw.status).toBe(400);
  expect((await app.request(`/api/solo/${reading.id}`, {
    method: 'PATCH',
    headers: { Cookie: cookie, 'Content-Type': 'application/json' },
    body: '{"rating":1e400}',
  }, env)).status).toBe(400);
});

it('partially updates a solo reading and keeps finished dates coherent', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  const url = `/api/solo/${reading.id}`;
  const first = await (await request(url, 'PATCH', { status: 'reading', currentPage: 40, startedAt: '2026-01-05' }, cookie)).json() as Record<string, unknown>;
  expect(first).toMatchObject({
    id: reading.id,
    status: 'reading',
    currentPage: 40,
    rating: null,
    startedAt: '2026-01-05T00:00:00.000Z',
    finishedAt: null,
    updatedAt: expect.any(String),
  });
  expect(first.book).toEqual({ title: 'Livro', author: 'Autora', totalPages: 100, editionLabel: '', coverTheme: 'sebo_creme' });
  expect(Object.keys(first).sort()).toEqual(['book', 'currentPage', 'finishedAt', 'id', 'rating', 'startedAt', 'status', 'updatedAt']);
  expect(await (await request(url, 'PATCH', {
    status: 'finished',
    finishedAt: '2026-02-10T10:00:00-03:00',
  }, cookie)).json()).toMatchObject({ status: 'finished', finishedAt: '2026-02-10T13:00:00.000Z' });
  expect(await (await request(url, 'PATCH', { status: 'finished' }, cookie)).json())
    .toMatchObject({ status: 'finished', finishedAt: expect.stringMatching(/T/) });
  expect(await (await request(url, 'PATCH', { status: 'reading' }, cookie)).json()).toMatchObject({ status: 'reading', finishedAt: null });
  await request(url, 'PATCH', { status: 'finished' }, cookie);
  expect(await (await request(url, 'PATCH', { finishedAt: null }, cookie)).json()).toMatchObject({ status: 'finished', finishedAt: null });
  expect(await (await request(url, 'PATCH', { finishedAt: '2026-03-01' }, cookie)).json())
    .toMatchObject({ finishedAt: '2026-03-01T00:00:00.000Z' });
  for (const payload of [
    { status: 'paused' },
    { status: ['finished'] },
    { currentPage: 101 },
    { currentPage: -1 },
    { rating: 4.2 },
    { startedAt: '2026-02-30' },
    { finishedAt: '2026-13-01' },
    { startedAt: 'ontem' },
  ]) expect((await request(url, 'PATCH', payload, cookie)).status).toBe(400);
  expect((await request('/api/solo/missing', 'PATCH', { rating: 4 }, cookie)).status).toBe(404);
});

it('accepts half-star ratings at the database level and rejects other fractions', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  database.prepare('UPDATE solo_readings SET rating=? WHERE id=?').run(4.5, reading.id);
  expect(database.prepare('SELECT rating FROM solo_readings WHERE id=?').get(reading.id)?.rating).toBe(4.5);
  expect(() => database.prepare('UPDATE solo_readings SET rating=? WHERE id=?').run(4.2, reading.id)).toThrow();
  expect(() => database.prepare('UPDATE solo_readings SET rating=? WHERE id=?').run(0, reading.id)).toThrow();
  const owner = database.prepare('SELECT user_id,book_id FROM solo_readings WHERE id=?').get(reading.id) as { user_id: string; book_id: string };
  const insert = "INSERT INTO solo_readings (id,user_id,book_id,rating,started_at,updated_at) VALUES (?,?,?,?,'2026-01-01T00:00:00.000Z','2026-01-01T00:00:00.000Z')";
  database.prepare(insert).run('half-ok', owner.user_id, owner.book_id, 4.5);
  expect(database.prepare('SELECT rating FROM solo_readings WHERE id=?').get('half-ok')?.rating).toBe(4.5);
  expect(() => database.prepare(insert).run('half-bad', owner.user_id, owner.book_id, 4.2)).toThrow();
});

it('updates profile and leaves with owner succession and archival', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const c = await club(owner);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  expect((await request('/api/me', 'PATCH', { displayName: '  Bianca  ' }, reader)).status).toBe(200);
  expect((await request('/api/me', 'PATCH', { displayName: '  ' }, reader)).status).toBe(400);
  expect((await request(`/api/clubs/${c.id}/members/me`, 'DELETE', undefined, owner)).status).toBe(200);
  const detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, reader)).json() as Record<string, unknown>;
  expect(detail.myRole).toBe('owner');
  expect((await request(`/api/clubs/${c.id}/members/me`, 'DELETE', undefined, reader)).status).toBe(200);
  expect((await request(`/api/clubs/${c.id}/members/me`, 'DELETE', undefined, reader)).status).toBe(404);
  expect(database.prepare('SELECT archived_at FROM clubs WHERE id=?').get(c.id)?.archived_at).toBeTruthy();
});

it('removes ordinary member votes without transferring ownership', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const c = await club(owner);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  const candidate = await (await request(`/api/clubs/${c.id}/candidates`, 'POST', { title: 'Outro', author: 'Autora', totalPages: 100 }, owner)).json() as { id: string };
  expect((await request(`/api/clubs/${c.id}/candidates/${candidate.id}/vote`, 'POST', {}, reader)).status).toBe(200);
  expect((await request(`/api/clubs/${c.id}/members/me`, 'DELETE', undefined, reader)).status).toBe(200);
  expect(database.prepare('SELECT COUNT(*) AS count FROM candidate_votes WHERE candidate_id=?').get(candidate.id)?.count).toBe(0);
  const detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, owner)).json() as Record<string, unknown>;
  expect(detail).toMatchObject({ myRole: 'owner', membersCount: 1 });
});


it('loads all readings and private notes in one D1 batch with two queries', async () => {
  const owner = await guest('Batch owner');
  const other = await guest('Batch other');
  for (let index = 0; index < 3; index++) {
    const response = await request('/api/solo', 'POST', { book: { title: `Book ${index}`, author: 'Author', totalPages: 100 } }, owner);
    const reading = await response.json() as { id: string };
    await request(`/api/solo/${reading.id}/notes`, 'POST', { page: 1, body: `Note ${index}` }, owner);
  }
  await request('/api/solo', 'POST', { book: { title: 'Private', author: 'Other', totalPages: 10 } }, other);
  const original = env.DB;
  const batch = vi.fn((queries: D1PreparedStatement[]) => original.batch(queries));
  env.DB = { prepare: original.prepare, batch } as unknown as D1Database;
  const result = await (await request('/api/solo', 'GET', undefined, owner)).json() as Array<{ book: { title: string }; notes: Array<{ body: string }> }>;
  expect(batch).toHaveBeenCalledTimes(1);
  expect(batch.mock.calls[0][0]).toHaveLength(2);
  expect(result).toHaveLength(3);
  expect(result.map(row => row.notes[0].body)).toEqual(['Note 0', 'Note 1', 'Note 2']);
  expect(result.map(row => row.book.title)).not.toContain('Private');
});
