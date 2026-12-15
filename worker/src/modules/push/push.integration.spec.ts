import { dispatchPush } from './push.service';
import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request, TestFailure } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

it('reports disabled web push without a session', async () => {
  const response = await request('/api/push/public-key');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ enabled: false, publicKey: null });
  expect(response.headers.get('cache-control')).toBe('private, no-store');
});

it('sends a synchronous test push only to the authenticated user and selected endpoint', async () => {
  const owner = await guest('A');
  const other = await guest('B');
  expect((await request('/api/push/test', 'POST')).status).toBe(401);
  expect((await request('/api/push/test', 'POST', undefined, owner)).status).toBe(503);
  database.exec('DELETE FROM api_rate_limits');
  const { keys, receiver } = await enableTestPush();
  expect((await request('/api/push/test', 'POST', undefined, owner)).status).toBe(404);
  database.exec('DELETE FROM api_rate_limits');
  const endpoint = 'https://fcm.googleapis.com/fcm/send/test';
  const otherEndpoint = 'https://fcm.googleapis.com/fcm/send/other';
  await request('/api/push/subscriptions', 'POST', { endpoint, keys }, owner);
  await request('/api/push/subscriptions', 'POST', { endpoint: otherEndpoint, keys }, other);
  expect((await request('/api/push/test', 'POST', { endpoint: otherEndpoint }, owner)).status).toBe(404);
  database.exec('DELETE FROM api_rate_limits');
  const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status: 201 }));
  const response = await request('/api/push/test', 'POST', { endpoint }, owner);
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ ok: true, sent: 1, removed: 0 });
  expect(fetchMock).toHaveBeenCalledTimes(1);
  const payload = await decodePush({ encrypted: fetchMock.mock.calls[0][1]!.body as ArrayBuffer, receiver, auth: keys.auth });
  expect(payload).toEqual({ title: 'Fitilho', body: 'Avisos de clube ativos neste aparelho.', url: '/?tab=perfil#avisos-clubes', tag: 'fitilho-push-test' });
});

it.each([404, 410])('cleans expired test subscription after provider status %i', async status => {
  const owner = await guest('A');
  const { keys } = await enableTestPush();
  const endpoint = 'https://fcm.googleapis.com/fcm/send/test';
  await request('/api/push/subscriptions', 'POST', { endpoint, keys }, owner);
  vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response(null, { status }));
  const response = await request('/api/push/test', 'POST', undefined, owner);
  expect(response.status).toBe(410);
  expect(await response.json()).toMatchObject({ sent: 0, removed: 1 });
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ activeDevices: 0 });
});

it('reports test push failure without deleting the subscription', async () => {
  const owner = await guest('A');
  const { keys } = await enableTestPush();
  await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/test', keys }, owner);
  vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TestFailure('timeout'));
  expect((await request('/api/push/test', 'POST', undefined, owner)).status).toBe(502);
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ activeDevices: 1 });
});

it('validates push configuration, preferences, endpoints and shared-device rebinding', async () => {
  const owner = await guest('A');
  const reader = await guest('B');
  expect((await request('/api/push/subscriptions', 'POST', {}, owner)).status).toBe(503);
  expect((await request('/api/push/preferences')).status).toBe(401);
  const { keys } = await enableTestPush();
  expect(await (await request('/api/push/public-key')).json()).toEqual({ enabled: true, publicKey: env.VAPID_PUBLIC_KEY });
  const endpoint = 'https://fcm.googleapis.com/fcm/send/device';
  expect((await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com.evil.test/x', keys }, owner)).status).toBe(400);
  expect((await request('/api/push/subscriptions', 'POST', { endpoint, keys }, owner)).status).toBe(200);
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ enabled: true, activeDevices: 1, preferences: { clubNotes: true, noteReactions: true, memberJoined: true, bookPromoted: true } });
  expect((await request('/api/push/preferences', 'PATCH', { clubNotes: 'false' }, owner)).status).toBe(400);
  expect((await request('/api/push/preferences', 'PATCH', { clubNotes: false }, owner)).status).toBe(200);
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ preferences: { clubNotes: false, noteReactions: true } });
  expect((await request('/api/push/subscriptions', 'POST', { endpoint, keys }, reader)).status).toBe(200);
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ activeDevices: 0 });
  expect(await (await request('/api/push/preferences', 'GET', undefined, reader)).json()).toMatchObject({ activeDevices: 1 });
  await request('/api/push/subscriptions', 'DELETE', { endpoint }, owner);
  expect(await (await request('/api/push/preferences', 'GET', undefined, reader)).json()).toMatchObject({ activeDevices: 1 });
  await request('/api/push/subscriptions', 'DELETE', { endpoint }, reader);
  await request('/api/push/subscriptions', 'DELETE', { endpoint }, reader);
  expect(await (await request('/api/push/preferences', 'GET', undefined, reader)).json()).toMatchObject({ activeDevices: 0 });
});

it('limits guest creation and test push on the server', async () => {
  const owner = await guest('A');
  expect((await request('/api/push/test', 'POST', {}, owner)).status).toBe(503);
  expect((await request('/api/push/test', 'POST', {}, owner)).status).toBe(429);
  for (let index = 0; index < 29; index++) expect((await request('/api/auth/guest', 'POST', { displayName: 'A' })).status).toBe(201);
  expect((await request('/api/auth/guest', 'POST', { displayName: 'A' })).status).toBe(429);
});

it('dispatches club pushes only to eligible recipients and suppresses repeated events', async () => {
  const { keys, receiver } = await enableTestPush();
  const timeout = vi.spyOn(AbortSignal, 'timeout');
  const fetchMock = vi.fn(async (_url: string | URL | Request, _init: RequestInit) => new Response('', { status: 201 }));
  vi.stubGlobal('fetch', fetchMock);
  const owner = await guest('A');
  const reader = await guest('B');
  const clubData = await club(owner);
  const queue = background();
  await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/owner', keys }, owner);
  await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/reader', keys }, reader);
  await request(`/api/clubs/join/${clubData.inviteCode}`, 'POST', {}, reader, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await request(`/api/clubs/join/${clubData.inviteCode}`, 'POST', {}, reader, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await request(`/api/clubs/${clubData.id}/progress`, 'PATCH', { currentPage: 80 }, owner);
  const locked = await request(`/api/clubs/${clubData.id}/notes`, 'POST', { page: 70, body: 'segredo futuro', tone: 'virada' }, owner, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(1);
  await request(`/api/clubs/${clubData.id}/progress`, 'PATCH', { currentPage: 70 }, reader);
  const note = await request(`/api/clubs/${clubData.id}/notes`, 'POST', { page: 70, body: 'segredo futuro', tone: 'virada' }, owner, {}, queue.ctx);
  const { id: noteId } = await note.json() as { id: string };
  await queue.drain();
  expect(locked.status).toBe(201);
  expect(fetchMock).toHaveBeenCalledTimes(2);
  expect(timeout).toHaveBeenCalledWith(4000);
  const decoded = await decodePush({ encrypted: fetchMock.mock.calls[1][1].body as ArrayBuffer, receiver, auth: keys.auth });
  expect(decoded).toMatchObject({ title: 'Leituras', body: 'A deixou uma nota na pág. 70 de Livro.', clubId: clubData.id });
  expect(JSON.stringify(decoded)).not.toContain('segredo futuro');
  expect(JSON.stringify(decoded)).not.toContain('virada');
  await request(`/api/clubs/${clubData.id}/notes/${noteId}/react`, 'POST', { kind: 'marquei' }, reader, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(3);
  await request(`/api/clubs/${clubData.id}/notes/${noteId}/react`, 'POST', { kind: 'marquei' }, reader, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(3);
  const candidate = await request(`/api/clubs/${clubData.id}/candidates`, 'POST', { title: 'Próximo', author: 'Autor', totalPages: 80 }, owner);
  const { id: candidateId } = await candidate.json() as { id: string };
  await request(`/api/clubs/${clubData.id}/candidates/${candidateId}/promote`, 'POST', {}, owner, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(4);
  await request('/api/push/preferences', 'PATCH', { memberJoined: false }, owner);
  const third = await guest('C');
  await request(`/api/clubs/join/${clubData.inviteCode}`, 'POST', {}, third, {}, queue.ctx);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(5);
  expect(String(fetchMock.mock.calls[4][0])).toContain('/reader');
});

it.each([404, 410, 500])('removes only expired push endpoints for status %i', async status => {
  const { keys } = await enableTestPush();
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status })));
  const owner = await guest('A');
  const reader = await guest('B');
  const clubData = await club(owner);
  const queue = background();
  await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/owner', keys }, owner);
  await request(`/api/clubs/join/${clubData.inviteCode}`, 'POST', {}, reader, {}, queue.ctx);
  await queue.drain();
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ activeDevices: status === 500 ? 1 : 0 });
});

it('limits each user to five subscriptions', async () => {
  const { keys } = await enableTestPush();
  const owner = await guest('A');
  for (let index = 0; index < 7; index += 1) {
    expect((await request('/api/push/subscriptions', 'POST', { endpoint: `https://fcm.googleapis.com/fcm/send/${index}`, keys }, owner)).status).toBe(200);
  }
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ activeDevices: 5 });
});

it('bounds delivery to 36 requests and six concurrent calls', async () => {
  const { keys } = await enableTestPush();
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  let active = 0;
  let highest = 0;
  const fetchMock = vi.fn(async () => {
    active += 1;
    highest = Math.max(highest, active);
    await new Promise(resolve => setTimeout(resolve, 3));
    active -= 1;
    return new Response('', { status: 201 });
  });
  vi.stubGlobal('fetch', fetchMock);
  const owner = await guest('A');
  const clubData = await club(owner);
  const queue = background();
  for (let index = 0; index < 52; index += 1) {
    const user = `recipient-${index}`;
    database.prepare('INSERT INTO users (id,auth_provider,display_name,handle,created_at,updated_at) VALUES (?,?,?,?,?,?)').run(user, 'guest', 'Reader', `@reader${index}`, '2026-01-01', '2026-01-01');
    database.prepare('INSERT INTO club_members (club_id,user_id,role,current_page,joined_at,updated_at) VALUES (?,?,?,?,?,?)').run(clubData.id, user, 'member', 20, '2026-01-01', '2026-01-01');
    database.prepare('INSERT INTO push_subscriptions (id,user_id,endpoint,p256dh,auth,user_agent,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?)').run(`device-${index}`, user, `https://fcm.googleapis.com/fcm/send/${index}`, keys.p256dh, keys.auth, '', '2026-01-01', '2026-01-01');
  }
  await request(`/api/clubs/${clubData.id}/progress`, 'PATCH', { currentPage: 20 }, owner);
  expect((await request(`/api/clubs/${clubData.id}/notes`, 'POST', { page: 20, body: 'Nota' }, owner, {}, queue.ctx)).status).toBe(201);
  await queue.drain();
  expect(fetchMock).toHaveBeenCalledTimes(36);
  expect(highest).toBeLessThanOrEqual(6);
  expect(warning).toHaveBeenCalledWith('push recipients truncated', expect.objectContaining({ limit: 36 }));
  expect(warning).toHaveBeenCalledWith('push members truncated', expect.objectContaining({ limit: 50 }));
});

it('preserves subscriptions when push fetch fails', async () => {
  const { keys } = await enableTestPush();
  vi.stubGlobal('fetch', vi.fn(async () => { throw new TestFailure('timeout'); }));
  const owner = await guest('A');
  const reader = await guest('B');
  const clubData = await club(owner);
  const queue = background();
  await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/owner', keys }, owner);
  await request(`/api/clubs/join/${clubData.inviteCode}`, 'POST', {}, reader, {}, queue.ctx);
  await queue.drain();
  expect(await (await request('/api/push/preferences', 'GET', undefined, owner)).json()).toMatchObject({ activeDevices: 1 });
});

it('reports the number of devices left unsent when the deadline expires', async () => {
  const { keys } = await enableTestPush();
  const owner = await guest('A');
  const reader = await guest('B');
  const clubData = await club(owner);
  await request('/api/push/subscriptions', 'POST', { endpoint: 'https://fcm.googleapis.com/fcm/send/owner', keys }, owner);
  await request(`/api/clubs/join/${clubData.inviteCode}`, 'POST', {}, reader);
  const actor = database.prepare('SELECT id FROM users WHERE display_name = ?').get('B') as { id: string };
  const warning = vi.spyOn(console, 'warn').mockImplementation(() => {});
  const controller = new AbortController();
  controller.abort();
  await dispatchPush({ db: env.DB, env, event: { type: 'memberJoined', clubId: clubData.id, actorId: actor.id }, deadline: controller.signal });
  expect(warning).toHaveBeenCalledWith('push deadline reached', { eventType: 'memberJoined', clubId: clubData.id, unsentDevices: 1 });
});
