import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request, TestFailure } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

it('reports database health without a session and fails closed when D1 fails', async () => {
  const response = await request('/api/health');
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: 'ok', db: 'ok' });
  env.DB = { prepare: () => { throw new TestFailure('D1 unavailable'); } } as unknown as D1Database;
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

it('enforces mutation CSRF checks, payload limits and defensive headers', async () => {
  const owner = await guest('A');
  const unsafe = await app.request('/api/me', { method: 'PATCH', headers: { Cookie: owner, 'Content-Type': 'text/plain' }, body: '{}' }, env);
  expect(unsafe.status).toBe(403);
  const cross = await request('/api/me', 'PATCH', { displayName: 'B' }, owner, { 'Sec-Fetch-Site': 'cross-site' });
  expect(cross.status).toBe(403);
  const tooLarge = await request('/api/me', 'PATCH', { displayName: 'x'.repeat(65536) }, owner);
  expect(tooLarge.status).toBe(413);
  const response = await request('https://fitilho.example/api/health');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');
  expect(response.headers.get('x-frame-options')).toBe('DENY');
  expect(response.headers.get('referrer-policy')).toBe('no-referrer');
  expect(response.headers.get('strict-transport-security')).toContain('max-age=');
});


it('removes expired rate-limit records without deleting an active window', async () => {
  const time = Math.floor(Date.now() / 1000);
  database.prepare('INSERT INTO api_rate_limits (rate_key, window_start, requests) VALUES (?, ?, ?)').run('expired', time - 61, 1);
  database.prepare('INSERT INTO api_rate_limits (rate_key, window_start, requests) VALUES (?, ?, ?)').run('active', time - 59, 1);
  expect((await request('/api/auth/guest', 'POST', { displayName: 'Ana' })).status).toBe(201);
  expect(database.prepare('SELECT rate_key FROM api_rate_limits WHERE rate_key = ?').get('expired')).toBeUndefined();
  expect(database.prepare('SELECT rate_key FROM api_rate_limits WHERE rate_key = ?').get('active')).toBeDefined();
});
