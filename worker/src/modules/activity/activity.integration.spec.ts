import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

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

it('retains progress after reading deletion and applies migration twice', async () => {
  const cookie = await guest('Ana');
  const created = await request('/api/solo', 'POST', { book: { title: 'Livro', author: 'Autora', totalPages: 100 } }, cookie);
  const reading = await created.json() as { id: string };
  await request(`/api/solo/${reading.id}/check-in`, 'POST', { clientEventId: 'preserve-1', toPage: 10, localDate: '2026-01-01' }, cookie);
  expect((await request(`/api/solo/${reading.id}`, 'DELETE', undefined, cookie)).status).toBe(200);
  expect(database.prepare('SELECT solo_reading_id FROM reading_progress_logs WHERE id=?').get('preserve-1')?.solo_reading_id).toBeNull();
  database.exec(readFileSync(new URL('../../../migrations/0007_reading_flow.sql', import.meta.url), 'utf8'));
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
