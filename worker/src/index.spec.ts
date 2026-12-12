import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import app from './index';

let database: DatabaseSync;

let env: {
  DB: D1Database;
  APP_BASE_URL: string;
  FEATURE_BILLING_ENABLED: string;
  BILLING_WEBHOOK_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
};

function makeDb(database: DatabaseSync): D1Database {
  const prepare = (sql: string) => {
    const statement = database.prepare(sql);
    let args: unknown[] = [];
    const bound = {
      bind: (...values: unknown[]) => {
        args = values;
        return bound;
      },
      first: async () => statement.get(...args as never[]),
      all: async () => ({ results: statement.all(...args as never[]) }),
      run: async () => sql.trim().toUpperCase().startsWith('SELECT')
        ? { results: statement.all(...args as never[]) }
        : { meta: { changes: Number(statement.run(...args as never[]).changes) } },
    };
    return bound;
  };
  return {
    prepare,
    batch: async (queries: Array<{ run: () => Promise<unknown> }>) => {
      const results = [];
      database.exec('BEGIN');
      try {
        for (const query of queries) results.push(await query.run());
        database.exec('COMMIT');
        return results;
      } catch (error) {
        database.exec('ROLLBACK');
        throw error;
      }
    },
  } as unknown as D1Database;
}

async function request(path: string, method = 'GET', payload?: unknown, cookie?: string, headers: Record<string, string> = {}) {
  return app.request(path, {
    method,
    headers: {
      ...(cookie ? { Cookie: cookie } : {}),
      ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
  }, env);
}

async function guest(name: string) {
  const res = await request('/api/auth/guest', 'POST', { displayName: name });
  return res.headers.get('set-cookie')!.split(';')[0];
}

async function club(cookie: string) {
  const res = await request('/api/clubs', 'POST', {
    name: 'Leituras',
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, cookie);
  return await res.json() as { id: string; inviteCode: string };
}

beforeEach(() => {
  database = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../migrations/', import.meta.url)).filter(name => name.endsWith('.sql')).sort()) {
    database.exec(readFileSync(new URL(`../migrations/${file}`, import.meta.url), 'utf8'));
  }
  env = {
    DB: makeDb(database),
    APP_BASE_URL: 'https://fitilho.example',
    FEATURE_BILLING_ENABLED: 'false',
    BILLING_WEBHOOK_SECRET: 'test-secret',
  };
});

afterEach(() => {
  database.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it('reports database health without a session and fails closed when D1 fails', async () => {
  const response = await request('/api/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok', db: 'ok' });
  env.DB = { prepare: () => { throw new Error('D1 unavailable'); } } as unknown as D1Database;
  expect((await request('/api/health')).status).toBe(503);
});

it.each(['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173'])('allows local CORS and cookies for %s', async origin => {
  const response = await request('/api/auth/guest', 'POST', { displayName: 'Ana' }, undefined, { Origin: origin });
  expect(response.status).toBe(201);
  expect(response.headers.get('access-control-allow-origin')).toBe(origin);
  expect(response.headers.get('access-control-allow-credentials')).toBe('true');
  expect(response.headers.get('set-cookie')).toContain('HttpOnly');
  expect(response.headers.get('set-cookie')).not.toContain('Secure');
});

it('requires secure cookies outside local HTTP', async () => {
  const response = await request('https://fitilho.example/api/auth/guest', 'POST', { displayName: 'Ana' });
  expect(response.headers.get('set-cookie')).toContain('Secure');
});

it('never sends locked note fields and rejects premature reactions', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const c = await club(owner);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 80 }, owner);
  const created = await request(
    `/api/clubs/${c.id}/notes`,
    'POST',
    { page: 72, body: 'segredo futuro', tone: 'virada' },
    owner,
  );
  const note = await created.json() as { id: string };
  const response = await request(`/api/clubs/${c.id}/wall?currentPage=100`, 'GET', undefined, reader);
  const raw = await response.text();
  expect(response.status).toBe(200);
  expect(response.headers.get('cache-control')).toBe('private, no-store');
  expect(raw).not.toContain('segredo futuro');
  expect(raw).not.toContain('virada');
  expect(JSON.parse(raw).lockedTeasers).toEqual([{ page: 72, count: 1 }]);
  expect((await request(`/api/clubs/${c.id}/notes/${note.id}/react`, 'POST', { kind: 'marquei' }, reader)).status).toBe(403);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 72 }, reader);
  expect(await (await request(`/api/clubs/${c.id}/wall`, 'GET', undefined, reader)).text()).toContain('segredo futuro');
  expect((await request(`/api/clubs/${c.id}/notes/${note.id}/react`, 'POST', { kind: 'marquei' }, reader)).status).toBe(200);
});

it('keeps progress on a repeated join', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const c = await club(owner);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 30 }, reader);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  const m = database.prepare("SELECT current_page FROM club_members WHERE club_id=? AND role='member'").get(c.id);
  expect(m?.current_page).toBe(30);
});

it('returns the active book pages and title on clubs and wall', async () => {
  const owner = await guest('Ana');
  const c = await club(owner);
  const clubs = await (await request('/api/clubs', 'GET', undefined, owner)).json() as Array<Record<string, unknown>>;
  expect(clubs[0]).toMatchObject({
    id: c.id,
    total_pages: 100,
    book_title: 'Livro',
    book_author: 'Autora',
    book_cover_theme: 'sebo_creme',
  });
  expect(await (await request(`/api/clubs/${c.id}/wall`, 'GET', undefined, owner)).json()).toMatchObject({
    total_pages: 100,
    book_title: 'Livro',
    book_author: 'Autora',
  });
});

it('blocks cross-club access and unapproved origins', async () => {
  const owner = await guest('Ana');
  const outsider = await guest('Bia');
  const c = await club(owner);
  expect((await request(`/api/clubs/${c.id}/wall`, 'GET', undefined, outsider)).status).toBe(403);
  expect((await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 100 }, outsider)).status).toBe(403);
  expect(
    (await request('/api/auth/guest', 'POST', { displayName: 'Eve' }, undefined, { Origin: 'https://untrusted.example' })).status,
  ).toBe(403);
});

it('verifies OAuth state before exchanging a Google authorization code', async () => {
  env.GOOGLE_CLIENT_ID = 'client';
  env.GOOGLE_CLIENT_SECRET = 'secret';
  const start = await request('/api/auth/google');
  const stateCookie = start.headers.get('set-cookie')!.split(';')[0];
  const state = new URL(start.headers.get('location')!).searchParams.get('state');
  const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(
    url.includes('/token') ? { access_token: 'access' } : { sub: 'google-123', name: 'Ana' },
  )));
  vi.stubGlobal('fetch', fetchMock);
  expect((await request('/api/auth/google/callback?code=c&state=wrong', 'GET', undefined, stateCookie)).status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
  const callback = await request(`/api/auth/google/callback?code=c&state=${state}`, 'GET', undefined, stateCookie);
  expect(callback.status).toBe(302);
  expect(callback.headers.get('set-cookie')).toContain('fitilho_session=');
  expect(database.prepare("SELECT count(*) AS count FROM users WHERE auth_subject='google-123'").get()?.count).toBe(1);
});

it('exposes the auth provider on the current session', async () => {
  const cookie = await guest('Ana');
  expect(await (await request('/api/auth/me', 'GET', undefined, cookie)).json()).toMatchObject({
    display_name: 'Ana',
    handle: expect.stringMatching(/^@/),
    auth_provider: 'guest',
  });
  expect(await (await request('/api/me', 'GET', undefined, cookie)).json()).toMatchObject({
    display_name: 'Ana',
    handle: expect.stringMatching(/^@/),
    auth_provider: 'guest',
  });
});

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

it('rejects book edits on a club-shared book and hides other users readings', async () => {
  const owner = await guest('Ana');
  const other = await guest('Bia');
  const c = await club(owner);
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Pessoal', author: 'Autora', totalPages: 100 },
  }, owner)).json() as { id: string };
  const clubBook = (database.prepare('SELECT active_book_id FROM clubs WHERE id=?').get(c.id) as { active_book_id: string }).active_book_id;
  database.prepare('UPDATE solo_readings SET book_id=?,rating=4,current_page=10 WHERE id=?').run(clubBook, reading.id);
  const bookBefore = database.prepare('SELECT title,author,total_pages,edition_label,cover_theme FROM books WHERE id=?').get(clubBook);
  const readingBefore = database.prepare('SELECT rating,current_page,status FROM solo_readings WHERE id=?').get(reading.id);
  expect((await request(`/api/solo/${reading.id}`, 'PATCH', { book: { totalPages: 'abc' } }, owner)).status).toBe(400);
  const conflict = await request(`/api/solo/${reading.id}`, 'PATCH', { book: { title: 'X' } }, owner);
  expect(conflict.status).toBe(409);
  expect(await conflict.json()).toEqual({ error: 'Livro em uso por um clube.' });
  expect(database.prepare('SELECT title,author,total_pages,edition_label,cover_theme FROM books WHERE id=?').get(clubBook)).toEqual(bookBefore);
  expect(database.prepare('SELECT rating,current_page,status FROM solo_readings WHERE id=?').get(reading.id)).toEqual(readingBefore);
  expect(await (await request(`/api/solo/${reading.id}`, 'PATCH', { rating: 3 }, owner)).json())
    .toMatchObject({ rating: 3, book: { title: 'Livro', totalPages: 100 } });
  expect((await request(`/api/solo/${reading.id}`, 'PATCH', { rating: 2 }, other)).status).toBe(404);
});

it('deletes a solo reading with its private notes and reactions', async () => {
  const owner = await guest('Ana');
  const other = await guest('Bia');
  const c = await club(owner);
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, owner)).json() as { id: string };
  const note = await (await request(`/api/solo/${reading.id}/notes`, 'POST', { page: 10, body: 'Nota' }, owner)).json() as { id: string };
  const userId = (database.prepare("SELECT id FROM users WHERE display_name='Ana'").get() as { id: string }).id;
  const otherId = (database.prepare("SELECT id FROM users WHERE display_name='Bia'").get() as { id: string }).id;
  const bookId = (database.prepare('SELECT book_id FROM solo_readings WHERE id=?').get(reading.id) as { book_id: string }).book_id;
  database.prepare(
    "INSERT INTO note_reactions (note_id,user_id,reaction_key,created_at) VALUES (?,?,'marquei','2026-01-01T00:00:00.000Z')",
  ).run(note.id, userId);
  database.prepare(
    'INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,club_id,visibility,page,body,created_at) '
      + "VALUES ('club-note',?,(SELECT book_id FROM solo_readings WHERE id=?),?,?,'club',1,"
      + "'Nota do clube','2026-01-01T00:00:00.000Z')",
  ).run(userId, reading.id, reading.id, c.id);
  database.prepare(
    "INSERT INTO note_reactions (note_id,user_id,reaction_key,created_at) VALUES ('club-note',?,'marquei','2026-01-01T00:00:00.000Z')",
  ).run(otherId);
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, other)).status).toBe(404);
  expect(database.prepare('SELECT count(*) AS count FROM solo_readings WHERE id=?').get(reading.id)?.count).toBe(1);
  expect(await (await request(`/api/solo/${reading.id}`, 'DELETE', undefined, owner)).json()).toEqual({ ok: true });
  expect(database.prepare('SELECT count(*) AS count FROM solo_readings WHERE id=?').get(reading.id)?.count).toBe(0);
  expect(database.prepare('SELECT count(*) AS count FROM reading_notes WHERE solo_reading_id=?').get(reading.id)?.count).toBe(0);
  expect(database.prepare('SELECT count(*) AS count FROM note_reactions WHERE note_id=?').get(note.id)?.count).toBe(0);
  expect(database.prepare("SELECT count(*) AS count FROM note_reactions WHERE note_id='club-note' AND user_id=?").get(otherId)?.count).toBe(1);
  expect(database.prepare('SELECT count(*) AS count FROM books WHERE id=?').get(bookId)?.count).toBe(1);
  expect(database.prepare("SELECT solo_reading_id FROM reading_notes WHERE id='club-note'").get()?.solo_reading_id).toBeNull();
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, owner)).status).toBe(404);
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
  const otherId = (database.prepare("SELECT id FROM users WHERE display_name='Bia'").get() as { id: string }).id;
  database.prepare(
    "INSERT INTO note_reactions (note_id,user_id,reaction_key,created_at) VALUES (?,?,'marquei','2026-01-01T00:00:00.000Z')",
  ).run(note.id, userId);
  database.prepare(
    'INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,club_id,visibility,page,body,created_at) '
      + "VALUES ('club-note',?,(SELECT book_id FROM solo_readings WHERE id=?),?,?,'club',1,"
      + "'Nota do clube','2026-01-01T00:00:00.000Z')",
  ).run(otherId, reading.id, reading.id, c.id);
  const real = env.DB;
  const failing = "DELETE FROM reading_notes WHERE solo_reading_id=? AND visibility='private'";
  env.DB = {
    prepare: (sql: string) => sql.startsWith(failing)
      ? { bind: () => ({ run: async () => { throw new Error('batch fault'); } }) } as unknown as D1PreparedStatement
      : real.prepare(sql),
    batch: real.batch,
  } as unknown as D1Database;
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, owner)).status).toBe(500);
  expect(database.prepare('SELECT count(*) AS count FROM solo_readings WHERE id=?').get(reading.id)?.count).toBe(1);
  expect(database.prepare("SELECT count(*) AS count FROM reading_notes WHERE solo_reading_id=? AND visibility='private'").get(reading.id)?.count).toBe(1);
  expect(database.prepare('SELECT count(*) AS count FROM note_reactions WHERE note_id=?').get(note.id)?.count).toBe(1);
  expect(database.prepare("SELECT solo_reading_id FROM reading_notes WHERE id='club-note'").get()?.solo_reading_id).toBe(reading.id);
});

it('detaches a club note authored by another member when deleting a reading', async () => {
  const owner = await guest('Ana');
  const c = await club(owner);
  const reading = await (await request('/api/solo', 'POST', {
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, owner)).json() as { id: string };
  await guest('Bia');
  const otherId = (database.prepare("SELECT id FROM users WHERE display_name='Bia'").get() as { id: string }).id;
  database.prepare(
    'INSERT INTO reading_notes (id,author_id,book_id,solo_reading_id,club_id,visibility,page,body,created_at) '
      + "VALUES ('club-note',?,(SELECT book_id FROM solo_readings WHERE id=?),?,?,'club',1,"
      + "'Nota do clube','2026-01-01T00:00:00.000Z')",
  ).run(otherId, reading.id, reading.id, c.id);
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, owner)).status).toBe(200);
  expect(database.prepare("SELECT club_id,solo_reading_id FROM reading_notes WHERE id='club-note'").get())
    .toEqual({ club_id: c.id, solo_reading_id: null });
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

it('filters zero-page book results and requests the page-count fields', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    urls.push(url);
    return new Response(JSON.stringify({
      docs: [
        { key: '/works/OL1W', title: 'A', number_of_pages_median: 0 },
        { key: '/works/OL2W', title: 'B', cover_i: 42, number_of_pages_median: 120 },
      ],
    }));
  }));
  const response = await request('/api/books/search?q=livro');
  const result = await response.json() as { items: unknown[] };
  expect(result.items).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain('cover');
  expect(urls[0]).toContain('fields=key,title,author_name,first_publish_year,number_of_pages_median,isbn,publisher');
});

it('serves book search when the rate limit table is missing', async () => {
  database.exec('DROP TABLE search_rate_limits');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    docs: [{ key: '/works/OL9W', title: 'Livro', number_of_pages_median: 120 }],
  }))));
  const response = await request('/api/books/search?q=livro');
  const result = await response.json() as { items: unknown[]; degraded: boolean };
  expect(response.status).toBe(200);
  expect(result.items).toHaveLength(1);
  expect(result.degraded).toBe(true);
});

it('returns the ISBN mapping from BrasilAPI without calling Open Library', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    urls.push(url);
    return new Response(JSON.stringify({
      isbn: '9788532511010',
      title: 'Harry Potter e a Pedra Filosofal',
      authors: ['J. K. Rowling'],
      page_count: 223,
      year: 2000,
      publisher: 'Rocco',
    }));
  }));
  const response = await request('/api/books/search?q=9788532511010');
  const raw = await response.text();
  const result = JSON.parse(raw) as { items: Array<Record<string, unknown>>; degraded: boolean };
  expect(response.status).toBe(200);
  expect(result.degraded).toBe(false);
  expect(result.items).toHaveLength(1);
  expect(result.items[0]).toMatchObject({
    externalId: '9788532511010',
    title: 'Harry Potter e a Pedra Filosofal',
    author: 'J. K. Rowling',
    totalPages: 223,
    source: 'brasil_api',
  });
  expect(raw).not.toContain('cover');
  expect(urls.filter(url => url.includes('openlibrary'))).toHaveLength(0);
});

it('falls through to Open Library with a fresh budget when the ISBN lookup hangs', async () => {
  const signals: AbortSignal[] = [];
  let hang: (error: Error) => void = () => {};
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    signals.push(init!.signal as AbortSignal);
    return url.includes('brasilapi')
      ? new Promise<Response>((_resolve, reject) => { hang = reject; })
      : Promise.resolve(new Response(JSON.stringify({
        docs: [{ key: '/works/OL7W', title: 'Livro', number_of_pages_median: 120 }],
      })));
  }));
  const pending = request('/api/books/search?q=9788535902778');
  await vi.waitFor(() => expect(signals).toHaveLength(1));
  hang(new DOMException('The operation was aborted.', 'AbortError'));
  const result = await (await pending).json() as { items: unknown[] };
  expect(result.items).toHaveLength(1);
  expect(signals[0]).not.toBe(signals[1]);
});

it('limits book searches per client', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ docs: [] }))));
  for (let count = 0; count < 30; count++) expect((await request('/api/books/search?q=livro')).status).toBe(200);
  expect((await request('/api/books/search?q=livro')).status).toBe(429);
});

it('keeps disabled checkout unavailable', async () => {
  expect((await request('/api/billing/checkout', 'POST', {})).status).toBe(501);
});

it('validates webhook HMAC and handles replays idempotently', async () => {
  const event = { id: 'evt-1', provider: 'test' };
  const raw = JSON.stringify(event);
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.BILLING_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(raw));
  const signature = Array.from(new Uint8Array(mac), byte => byte.toString(16).padStart(2, '0')).join('');
  expect((await request('/api/billing/webhook', 'POST', event, undefined, { 'x-signature': '0'.repeat(64) })).status).toBe(401);
  const first = await (await request('/api/billing/webhook', 'POST', event, undefined, { 'x-signature': signature })).json();
  const second = await (await request('/api/billing/webhook', 'POST', event, undefined, { 'x-signature': signature })).json();
  expect(first).toMatchObject({ duplicate: false });
  expect(second).toMatchObject({ duplicate: true });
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

it('suggests club candidates and lists them without votes', async () => {
  const owner = await guest('Ana');
  const c = await club(owner);
  const created = await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'Capitães da Areia',
    author: 'Jorge Amado',
    totalPages: 280,
    pitch: 'Clássico',
    coverTheme: 'noturno_tinta',
  }, owner);
  expect(created.status).toBe(201);
  const candidate = await created.json() as { id: string };
  const detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, owner)).json() as {
    candidates: Array<Record<string, unknown>>;
  };
  expect(detail.candidates).toEqual([{
    id: candidate.id,
    title: 'Capitães da Areia',
    author: 'Jorge Amado',
    totalPages: 280,
    pitch: 'Clássico',
    coverTheme: 'noturno_tinta',
    suggestedBy: 'Ana',
    createdAt: expect.any(String),
    votesCount: 0,
    votedByMe: false,
  }]);
});

it('toggles a candidate vote and moves it to another candidate', async () => {
  const owner = await guest('Ana');
  const c = await club(owner);
  const a = await (await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'A',
    author: 'Autora',
    totalPages: 100,
  }, owner)).json() as { id: string };
  const b = await (await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'B',
    author: 'Autora',
    totalPages: 100,
  }, owner)).json() as { id: string };
  expect(await (await request(`/api/clubs/${c.id}/candidates/${a.id}/vote`, 'POST', {}, owner)).json()).toEqual({ voted: true });
  let detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, owner)).json() as {
    candidates: Array<{ id: string; votesCount: number; votedByMe: boolean }>;
  };
  expect(detail.candidates.find(item => item.id === a.id)).toMatchObject({ votesCount: 1, votedByMe: true });
  expect(await (await request(`/api/clubs/${c.id}/candidates/${a.id}/vote`, 'POST', {}, owner)).json()).toEqual({ voted: false });
  detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, owner)).json() as {
    candidates: Array<{ id: string; votesCount: number; votedByMe: boolean }>;
  };
  expect(detail.candidates.find(item => item.id === a.id)).toMatchObject({ votesCount: 0, votedByMe: false });
  await request(`/api/clubs/${c.id}/candidates/${a.id}/vote`, 'POST', {}, owner);
  expect(await (await request(`/api/clubs/${c.id}/candidates/${b.id}/vote`, 'POST', {}, owner)).json()).toEqual({ voted: true });
  detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, owner)).json() as {
    candidates: Array<{ id: string; votesCount: number; votedByMe: boolean }>;
  };
  expect(detail.candidates.find(item => item.id === a.id)).toMatchObject({ votesCount: 0, votedByMe: false });
  expect(detail.candidates.find(item => item.id === b.id)).toMatchObject({ votesCount: 1, votedByMe: true });
});

it('denies non-members on every club detail and candidate route', async () => {
  const owner = await guest('Ana');
  const outsider = await guest('Bia');
  const c = await club(owner);
  const candidate = await (await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'A',
    author: 'Autora',
    totalPages: 100,
  }, owner)).json() as { id: string };
  expect((await request(`/api/clubs/${c.id}`, 'GET', undefined, outsider)).status).toBe(403);
  expect((await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'B',
    author: 'Autora',
    totalPages: 100,
  }, outsider)).status).toBe(403);
  expect((await request(`/api/clubs/${c.id}/candidates/${candidate.id}/vote`, 'POST', {}, outsider)).status).toBe(403);
  expect((await request(`/api/clubs/${c.id}/candidates/${candidate.id}/promote`, 'POST', {}, outsider)).status).toBe(403);
});

it('promotes a candidate, resets every member and empties the ballot', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const c = await club(owner);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 30 }, reader);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 40 }, owner);
  const candidate = await (await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'Novo',
    author: 'Autora Nova',
    totalPages: 220,
    coverTheme: 'floresta_classico',
  }, owner)).json() as { id: string };
  await request(`/api/clubs/${c.id}/candidates/${candidate.id}/vote`, 'POST', {}, reader);
  const promoted = await (await request(`/api/clubs/${c.id}/candidates/${candidate.id}/promote`, 'POST', {}, owner)).json() as { bookId: string };
  expect(database.prepare('SELECT title,author,total_pages,cover_theme,edition_label FROM books WHERE id=?').get(promoted.bookId))
    .toMatchObject({ title: 'Novo', author: 'Autora Nova', total_pages: 220, cover_theme: 'floresta_classico', edition_label: '' });
  expect(database.prepare('SELECT active_book_id FROM clubs WHERE id=?').get(c.id)?.active_book_id).toBe(promoted.bookId);
  expect(database.prepare('SELECT count(*) AS count FROM club_members WHERE club_id=? AND current_page=0').get(c.id)?.count).toBe(2);
  expect(database.prepare('SELECT count(*) AS count FROM book_candidates WHERE club_id=?').get(c.id)?.count).toBe(0);
  expect(database.prepare('SELECT count(*) AS count FROM candidate_votes').get()?.count).toBe(0);
  const detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, reader)).json() as {
    currentPage: number;
    book: Record<string, unknown>;
    candidates: unknown[];
  };
  expect(detail).toMatchObject({
    currentPage: 0,
    book: { title: 'Novo', author: 'Autora Nova', totalPages: 220, coverTheme: 'floresta_classico' },
    candidates: [],
  });
});

it('stores, clears and resets club milestones', async () => {
  const owner = await guest('Ana');
  const outsider = await guest('Bia');
  const c = await club(owner);
  const url = `/api/clubs/${c.id}/milestone`;
  expect(await (await request(url, 'PUT', { targetPage: 60, targetDate: '2026-03-31' }, owner)).json())
    .toEqual({ milestone: { targetPage: 60, targetDate: '2026-03-31' } });
  const clubs = await (await request('/api/clubs', 'GET', undefined, owner)).json() as Array<Record<string, unknown>>;
  expect(clubs[0]).toMatchObject({ id: c.id, milestone: { targetPage: 60, targetDate: '2026-03-31' } });
  expect(clubs[0]).not.toHaveProperty('milestone_page');
  expect(await (await request(`/api/clubs/${c.id}`, 'GET', undefined, owner)).json())
    .toMatchObject({ milestone: { targetPage: 60, targetDate: '2026-03-31' } });
  expect(await (await request(url, 'PUT', { targetPage: 80, targetDate: '2026-04-30' }, owner)).json())
    .toEqual({ milestone: { targetPage: 80, targetDate: '2026-04-30' } });
  expect((await request(url, 'PUT', { targetPage: 101, targetDate: '2026-04-30' }, owner)).status).toBe(400);
  expect((await request(url, 'PUT', { targetPage: 0, targetDate: '2026-04-30' }, owner)).status).toBe(400);
  expect((await request(url, 'PUT', { targetPage: 80, targetDate: '2026-02-30' }, owner)).status).toBe(400);
  expect((await request(url, 'PUT', { targetPage: 80, targetDate: '31/04/2026' }, owner)).status).toBe(400);
  expect((await request(url, 'PUT', { targetPage: 80, targetDate: '2026-04-30' }, outsider)).status).toBe(403);
  expect(await (await request(url, 'PUT', { clear: true }, owner)).json()).toEqual({ milestone: null });
  expect(database.prepare('SELECT count(*) AS count FROM club_milestones').get()?.count).toBe(0);
  await request(url, 'PUT', { targetPage: 90, targetDate: '2026-05-31' }, owner);
  expect(await (await request(url, 'PUT', { targetPage: null, targetDate: null }, owner)).json()).toEqual({ milestone: null });
  expect((await (await request('/api/clubs', 'GET', undefined, owner)).json() as Array<Record<string, unknown>>)[0].milestone)
    .toBeNull();
  await request(url, 'PUT', { targetPage: 50, targetDate: '2026-06-30' }, owner);
  const candidate = await (await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'Novo',
    author: 'Autora',
    totalPages: 220,
  }, owner)).json() as { id: string };
  await request(`/api/clubs/${c.id}/candidates/${candidate.id}/promote`, 'POST', {}, owner);
  expect(database.prepare('SELECT count(*) AS count FROM club_milestones WHERE club_id=?').get(c.id)?.count).toBe(0);
  expect(await (await request(`/api/clubs/${c.id}`, 'GET', undefined, owner)).json()).toMatchObject({ milestone: null });
});

it('drops a milestone that outgrew the active book between read and write', async () => {
  const owner = await guest('Ana');
  const c = await club(owner);
  const url = `/api/clubs/${c.id}/milestone`;
  expect((await request(url, 'PUT', { targetPage: 90, targetDate: '2026-07-31' }, owner)).status).toBe(200);
  database.prepare("INSERT INTO books (id,title,author,total_pages,cover_theme,created_at) VALUES ('short','Curto','Autora',50,'sebo_creme','2026-01-01T00:00:00.000Z')").run();
  const d1 = env.DB;
  const prepare = d1.prepare.bind(d1);
  let swapped = false;
  env.DB = {
    ...d1,
    prepare: (sql: string) => {
      const statement = prepare(sql) as unknown as { first: (...args: unknown[]) => Promise<unknown> };
      if (!sql.includes('FROM club_members m')) return statement as unknown as ReturnType<typeof prepare>;
      const first = statement.first.bind(statement);
      statement.first = async (...args: unknown[]) => {
        const row = await first(...args);
        if (!swapped) {
          swapped = true;
          database.prepare("UPDATE clubs SET active_book_id='short' WHERE id=?").run(c.id);
        }
        return row;
      };
      return statement as unknown as ReturnType<typeof prepare>;
    },
  } as unknown as D1Database;
  expect((await request(url, 'PUT', { targetPage: 60, targetDate: '2026-07-31' }, owner)).status).toBe(409);
  expect(database.prepare('SELECT count(*) AS count FROM club_milestones WHERE club_id=?').get(c.id)?.count).toBe(0);
});

it('hides notes from the previous book after a promoted candidate becomes active', async () => {
  const owner = await guest('Ana');
  const c = await club(owner);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 50 }, owner);
  const old = await (await request(`/api/clubs/${c.id}/notes`, 'POST', { page: 10, body: 'nota do livro antigo' }, owner)).json() as { id: string };
  const candidate = await (await request(`/api/clubs/${c.id}/candidates`, 'POST', {
    title: 'Novo',
    author: 'Autora Nova',
    totalPages: 220,
  }, owner)).json() as { id: string };
  await request(`/api/clubs/${c.id}/candidates/${candidate.id}/promote`, 'POST', {}, owner);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 80 }, owner);
  const wall = await request(`/api/clubs/${c.id}/wall`, 'GET', undefined, owner);
  const wallRaw = await wall.text();
  expect(wall.status).toBe(200);
  expect(wallRaw).not.toContain('nota do livro antigo');
  expect(JSON.parse(wallRaw)).toMatchObject({ unlocked: [], lockedTeasers: [] });
  const advanced = await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 81 }, owner);
  const advancedRaw = await advanced.text();
  expect(advancedRaw).not.toContain('nota do livro antigo');
  expect(JSON.parse(advancedRaw)).toMatchObject({ currentPage: 81, unlocked: [], lockedTeasers: [] });
  expect((await request(`/api/clubs/${c.id}/notes/${old.id}/react`, 'POST', { kind: 'marquei' }, owner)).status).toBe(403);
});

it('records a check-in once without replaying a page change', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  const payload = { clientEventId: 'event-1', toPage: 20, localDate: '2026-01-01', note: { id: 'note-1', body: 'Ideia', tone: 'reflexao', quote: true } };
  const first = await request(`/api/solo/${reading.id}/check-in`, 'POST', payload, cookie);
  expect(first.status).toBe(201);
  await request(`/api/solo/${reading.id}/progress`, 'PATCH', { currentPage: 30 }, cookie);
  const replay = await request(`/api/solo/${reading.id}/check-in`, 'POST', payload, cookie);
  expect(replay.status).toBe(200);
  expect(await replay.json()).toMatchObject({ duplicate: true, currentPage: 30, log: { pagesDelta: 20 }, note: { id: 'note-1' } });
  expect(database.prepare('SELECT COUNT(*) AS count FROM reading_progress_logs').get()?.count).toBe(1);
});

it('isolates pulse route and locked notes', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const entry = await club(owner);
  await request(`/api/clubs/join/${entry.inviteCode}`, 'POST', {}, reader);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 80 }, owner);
  await request(`/api/clubs/${entry.id}/notes`, 'POST', { page: 72, body: 'segredo', tone: 'virada' }, owner);
  const response = await request('/api/clubs/pulse', 'GET', undefined, reader);
  expect(response.status).toBe(200);
  const value = await response.json() as { hasClubs: boolean; items: Array<Record<string, unknown>> };
  expect(value.hasClubs).toBe(true);
  const locked = value.items.find(item => item.type === 'club_note');
  expect(locked).toMatchObject({ locked: true, page: 72 });
  expect(locked).not.toHaveProperty('body');
  expect(locked).not.toHaveProperty('tone');
  expect(locked).not.toHaveProperty('quote');
});

it('keeps zero-delta check-ins idempotent and replays historical logs without changing the current page', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  const first = { clientEventId: 'zero-1', toPage: 0, localDate: '2026-01-01' };
  expect((await request(`/api/solo/${reading.id}/check-in`, 'POST', first, cookie)).status).toBe(201);
  await request(`/api/solo/${reading.id}/progress`, 'PATCH', { currentPage: 70 }, cookie);
  expect(await (await request(`/api/solo/${reading.id}/check-in`, 'POST', first, cookie)).json()).toMatchObject({ currentPage: 70, duplicate: true, log: null });
  const replay = { clientEventId: 'offline-1', fromPage: 30, toPage: 20, localDate: '2025-12-31', syncCurrentPage: false };
  const result = await request(`/api/solo/${reading.id}/check-in`, 'POST', replay, cookie);
  expect(result.status).toBe(201);
  expect(await result.json()).toMatchObject({ currentPage: 70, log: { fromPage: 30, toPage: 20, pagesDelta: -10 } });
});

it('rejects a foreign event or note id without changing another reading', async () => {
  const ana = await guest('Ana');
  const bia = await guest('Bia');
  const book = { book: { title: 'Livro', author: 'Autora', totalPages: 100 } };
  const a = await (await request('/api/solo', 'POST', book, ana)).json() as { id: string };
  const b = await (await request('/api/solo', 'POST', book, bia)).json() as { id: string };
  const event = { clientEventId: 'shared-event', toPage: 10, localDate: '2026-01-01', note: { id: 'shared-note', body: 'Privada' } };
  expect((await request(`/api/solo/${a.id}/check-in`, 'POST', event, ana)).status).toBe(201);
  expect((await request(`/api/solo/${b.id}/check-in`, 'POST', event, bia)).status).toBe(409);
  expect((await request(`/api/solo/${b.id}/check-in`, 'POST', { ...event, clientEventId: 'new-event' }, bia)).status).toBe(409);
  expect(database.prepare('SELECT current_page FROM solo_readings WHERE id=?').get(b.id)?.current_page).toBe(0);
});

it('stores annual goals and activity across the year boundary', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  await request(`/api/solo/${reading.id}/check-in`, 'POST', { clientEventId: 'last-year', toPage: 20, localDate: '2025-12-31' }, cookie);
  await request(`/api/solo/${reading.id}/check-in`, 'POST', { clientEventId: 'this-year', toPage: 10, localDate: '2026-01-01' }, cookie);
  expect((await request(`/api/solo/${reading.id}/check-in`, 'POST', { clientEventId: 'invalid-date', toPage: 10, localDate: '2026-02-30' }, cookie)).status).toBe(400);
  expect((await request('/api/goals/2026', 'PUT', { targetBooks: 12 }, cookie)).status).toBe(200);
  const activity = await (await request('/api/solo/activity?year=2026', 'GET', undefined, cookie)).json() as { goal: { targetBooks: number }; progressLogs: Array<{ pagesDelta: number }> };
  expect(activity.goal.targetBooks).toBe(12);
  expect(activity.progressLogs.map(log => log.pagesDelta)).toEqual([20, -10]);
  expect((await request('/api/goals/2026', 'PUT', { targetBooks: 1001 }, cookie)).status).toBe(400);
  expect(await (await request('/api/goals/2026', 'PUT', { clear: true }, cookie)).json()).toEqual({ goal: null });
});

it('deduplicates forward progress and does not emit events when moving backward', async () => {
  const cookie = await guest('Ana');
  const entry = await club(cookie);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 10 }, cookie);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 20 }, cookie);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 5 }, cookie);
  const events = database.prepare('SELECT page FROM club_progress_events WHERE club_id=?').all(entry.id);
  expect(events).toEqual([{ page: 20 }]);
  database.prepare('UPDATE club_progress_events SET created_at=? WHERE club_id=?')
    .run(new Date(Date.now() - 16 * 60000).toISOString(), entry.id);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 25 }, cookie);
  expect(database.prepare('SELECT page FROM club_progress_events WHERE club_id=? ORDER BY page').all(entry.id)).toEqual([{ page: 20 }, { page: 25 }]);
});

it('retains progress after reading deletion and applies migration twice', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  await request(`/api/solo/${reading.id}/check-in`, 'POST', { clientEventId: 'preserve-1', toPage: 10, localDate: '2026-01-01' }, cookie);
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, cookie)).status).toBe(200);
  expect(database.prepare('SELECT solo_reading_id FROM reading_progress_logs WHERE id=?').get('preserve-1')?.solo_reading_id).toBeNull();
  database.exec(readFileSync(new URL('../migrations/0007_reading_flow.sql', import.meta.url), 'utf8'));
});

it('relocks notes after retreat and excludes nonmember club activity', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const outsider = await guest('Caio');
  const entry = await club(owner);
  await request(`/api/clubs/join/${entry.inviteCode}`, 'POST', {}, reader);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 90 }, owner);
  await request(`/api/clubs/${entry.id}/notes`, 'POST', { page: 72, body: 'segredo', tone: 'virada' }, owner);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 72 }, reader);
  const open = await (await request('/api/clubs/pulse', 'GET', undefined, reader)).json() as { items: Array<Record<string, unknown>> };
  expect(open.items.find(item => item.type === 'club_note')).toMatchObject({ locked: false, body: 'segredo' });
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 20 }, reader);
  const closed = await (await request('/api/clubs/pulse', 'GET', undefined, reader)).json() as { items: Array<Record<string, unknown>> };
  expect(closed.items.find(item => item.type === 'club_note')).toMatchObject({ locked: true });
  expect(JSON.stringify(closed)).not.toContain('segredo');
  expect(await (await request('/api/clubs/pulse', 'GET', undefined, outsider)).json()).toEqual({ hasClubs: false, items: [] });
});

it('rejects a progress-log id already owned by a different user', async () => {
  const ana = await guest('Ana');
  const bia = await guest('Bia');
  const book = { book: { title: 'Livro', author: 'Autora', totalPages: 100 } };
  const a = await (await request('/api/solo', 'POST', book, ana)).json() as { id: string };
  const b = await (await request('/api/solo', 'POST', book, bia)).json() as { id: string };
  const row = database.prepare('SELECT user_id FROM solo_readings WHERE id=?').get(a.id) as { user_id: string };
  database.prepare('INSERT INTO reading_progress_logs (id,user_id,solo_reading_id,local_date,from_page,to_page,pages_delta,recorded_at) VALUES (?,?,?,?,?,?,?,?)')
    .run('legacy-id', row.user_id, a.id, '2026-01-01', 0, 5, 5, '2026-01-01T12:00:00Z');
  const payload = { clientEventId: 'legacy-id', toPage: 10, localDate: '2026-01-02' };
  expect((await request(`/api/solo/${b.id}/check-in`, 'POST', payload, bia)).status).toBe(409);
  expect(await (await request(`/api/solo/${a.id}/check-in`, 'POST', payload, ana)).json()).toMatchObject({ duplicate: true, currentPage: 0, log: { pagesDelta: 5 } });
});

it('summarizes clubs and filters their pulse without leaking locked notes', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const outsider = await guest('Cris');
  const c = await club(owner);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 80 }, owner);
  await request(`/api/clubs/${c.id}/notes`, 'POST', { page: 72, body: 'segredo exclusivo', tone: 'virada' }, owner);
  const list = await (await request('/api/clubs', 'GET', undefined, reader)).json() as Array<Record<string, unknown>>;
  expect(list[0]).toMatchObject({ membersCount: 2, minMemberPage: 0, maxMemberPage: 80, lockedNotesAheadCount: 1 });
  const detail = await (await request(`/api/clubs/${c.id}`, 'GET', undefined, reader)).json() as Record<string, unknown>;
  expect(detail).toMatchObject({ inviteCode: c.inviteCode, myRole: 'member', membersCount: 2 });
  for (const filter of ['all', 'notes', 'locked']) {
    const response = await request(`/api/clubs/${c.id}/pulse?filter=${filter}`, 'GET', undefined, reader);
    const data = await response.json() as { counts: unknown; items: Array<Record<string, unknown>> };
    expect(data.counts).toEqual({ unlockedNotes: 0, lockedNotes: 1 });
    const locked = data.items.find(item => item.locked === true)!;
    expect(locked).toBeDefined();
    expect(locked).not.toHaveProperty('body');
    expect(locked).not.toHaveProperty('tone');
    expect(locked).not.toHaveProperty('quote');
  }
  expect((await request(`/api/clubs/${c.id}/pulse`, 'GET', undefined, outsider)).status).toBe(403);
  expect((await request(`/api/clubs/${c.id}/pulse?filter=invalid`, 'GET', undefined, reader)).status).toBe(400);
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

it('shows reactions only after unlocking and locks again on retreat', async () => {
  const owner = await guest('Ana');
  const reader = await guest('Bia');
  const c = await club(owner);
  await request(`/api/clubs/join/${c.inviteCode}`, 'POST', {}, reader);
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 80 }, owner);
  const note = await (await request(`/api/clubs/${c.id}/notes`, 'POST', { page: 40, body: 'texto aberto', tone: 'reflexao' }, owner)).json() as { id: string };
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 50 }, reader);
  await request(`/api/clubs/${c.id}/notes/${note.id}/react`, 'POST', { kind: 'marquei' }, reader);
  const open = await (await request(`/api/clubs/${c.id}/pulse?filter=notes`, 'GET', undefined, reader)).json() as { counts: unknown; items: Array<Record<string, unknown>> };
  expect(open.counts).toEqual({ unlockedNotes: 1, lockedNotes: 0 });
  expect(open.items[0]).toMatchObject({ locked: false, body: 'texto aberto', reactions: { senti_igual: 0, boa_leitura: 0, marquei: 1 }, myReactions: ['marquei'] });
  await request(`/api/clubs/${c.id}/progress`, 'PATCH', { currentPage: 20 }, reader);
  const locked = await (await request(`/api/clubs/${c.id}/pulse?filter=locked`, 'GET', undefined, reader)).json() as { counts: unknown; items: Array<Record<string, unknown>> };
  expect(locked.counts).toEqual({ unlockedNotes: 0, lockedNotes: 1 });
  expect(locked.items[0]).not.toHaveProperty('reactions');
  expect(locked.items[0]).not.toHaveProperty('body');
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
