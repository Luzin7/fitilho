import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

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

it('preserves another author club note when deleting a reading', async () => {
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
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, owner)).status).toBe(409);
  expect(database.prepare("SELECT club_id,solo_reading_id FROM reading_notes WHERE id='club-note'").get())
    .toEqual({ club_id: c.id, solo_reading_id: reading.id });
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

it('restricts milestones and promotion to club owners', async () => {
  const owner = await guest('A');
  const reader = await guest('B');
  const data = await club(owner);
  await request(`/api/clubs/join/${data.inviteCode}`, 'POST', {}, reader);
  const candidate = await (await request(`/api/clubs/${data.id}/candidates`, 'POST', { title: 'Outro', author: 'Autora', totalPages: 100 }, owner)).json() as { id: string };
  expect((await request(`/api/clubs/${data.id}/milestone`, 'PUT', { targetPage: 10, targetDate: '2026-12-31' }, reader)).status).toBe(403);
  expect((await request(`/api/clubs/${data.id}/candidates/${candidate.id}/promote`, 'POST', {}, reader)).status).toBe(403);
  expect((await request(`/api/clubs/${data.id}/milestone`, 'PUT', { targetPage: 10, targetDate: '2026-12-31' }, owner)).status).toBe(200);
  expect((await request(`/api/clubs/${data.id}/candidates/${candidate.id}/promote`, 'POST', {}, owner)).status).toBe(200);
});

it('does not insert a reaction if the club is archived between authorization and insertion', async () => {
  const owner = await guest('A');
  const data = await club(owner);
  await request(`/api/clubs/${data.id}/progress`, 'PATCH', { currentPage: 10 }, owner);
  const note = await (await request(`/api/clubs/${data.id}/notes`, 'POST', { page: 10, body: 'Nota' }, owner)).json() as { id: string };
  const original = env.DB;
  env.DB = {
    prepare: (sql: string) => {
      if (sql.startsWith('INSERT INTO note_reactions')) database.prepare('UPDATE clubs SET archived_at=? WHERE id=?').run('2026-01-01', data.id);
      return original.prepare(sql);
    },
    batch: original.batch,
  } as unknown as D1Database;
  await request(`/api/clubs/${data.id}/notes/${note.id}/react`, 'POST', { kind: 'marquei' }, owner);
  expect(database.prepare('SELECT COUNT(*) AS count FROM note_reactions WHERE note_id=?').get(note.id)?.count).toBe(0);
});

it('lets only the owner remove a member and revokes access and push eligibility', async () => {
  const { keys } = await enableTestPush();
  const owner = await guest('Dona');
  const reader = await guest('Leitora');
  const entry = await club(owner);
  await request(`/api/clubs/join/${entry.inviteCode}`, 'POST', {}, reader);
  const detail = await (await request(`/api/clubs/${entry.id}`, 'GET', undefined, owner)).json() as { membersProgress: Array<{ userId: string; role: string; displayName: string; isMe: boolean }> };
  const ownId = detail.membersProgress.find(item => item.isMe)!.userId;
  const member = detail.membersProgress.find(item => item.displayName === 'Leitora')!;
  expect(member).toMatchObject({ userId: expect.any(String), role: 'member', isMe: false });
  const path = `/api/clubs/${entry.id}/members/${member.userId}`;
  expect((await request(path, 'DELETE')).status).toBe(401);
  expect((await request(path, 'DELETE', undefined, owner, { 'Sec-Fetch-Site': 'cross-site' })).status).toBe(403);
  expect((await request(`/api/clubs/${entry.id}/members/${ownId}`, 'DELETE', undefined, reader)).status).toBe(403);
  expect((await request(`/api/clubs/${entry.id}/members/${ownId}`, 'DELETE', undefined, owner)).status).toBe(400);
  expect((await request(`/api/clubs/${entry.id}/members/inexistente`, 'DELETE', undefined, owner)).status).toBe(404);
  await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/reader', keys }, reader);
  const candidate = await (await request(`/api/clubs/${entry.id}/candidates`, 'POST', { title: 'Outro', author: 'Autora', totalPages: 100 }, owner)).json() as { id: string };
  await request(`/api/clubs/${entry.id}/candidates/${candidate.id}/vote`, 'POST', {}, reader);
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 10 }, reader);
  const note = await (await request(`/api/clubs/${entry.id}/notes`, 'POST', { page: 10, body: 'Nota preservada' }, reader)).json() as { id: string };
  expect((await request(path, 'DELETE', undefined, owner)).status).toBe(200);
  expect(database.prepare('SELECT COUNT(*) AS count FROM candidate_votes WHERE user_id=?').get(member.userId)?.count).toBe(0);
  expect(database.prepare('SELECT id FROM reading_notes WHERE id=?').get(note.id)).toBeDefined();
  const updated = await (await request(`/api/clubs/${entry.id}`, 'GET', undefined, owner)).json() as { membersProgress: Array<{ userId: string }> };
  expect(updated.membersProgress.some(item => item.userId === member.userId)).toBe(false);
  expect((await request(`/api/clubs/${entry.id}`, 'GET', undefined, reader)).status).toBe(403);
  expect((await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 11 }, reader)).status).toBe(403);
  expect((await request(`/api/clubs/${entry.id}/candidates`, 'POST', { title: 'Bloqueado', author: 'A', totalPages: 100 }, reader)).status).toBe(403);
  const fetchMock = vi.fn(async () => new Response('', { status: 201 }));
  vi.stubGlobal('fetch', fetchMock);
  const queue = background();
  await request(`/api/clubs/${entry.id}/progress`, 'PATCH', { currentPage: 10 }, owner);
  await request(`/api/clubs/${entry.id}/notes`, 'POST', { page: 10, body: 'Nova nota' }, owner, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).not.toHaveBeenCalled();
});
