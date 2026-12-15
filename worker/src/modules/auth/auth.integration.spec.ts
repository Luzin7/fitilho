import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

it('requires secure cookies outside local HTTP', async () => {
  const response = await request('https://fitilho.example/api/auth/guest', 'POST', { displayName: 'Ana' });
  expect(response.headers.get('set-cookie')).toContain('Secure');
});

it('verifies OAuth state before exchanging a Google authorization code', async () => {
  env.GOOGLE_CLIENT_ID = 'client';
  env.GOOGLE_CLIENT_SECRET = 'secret';
  const start = await request('/api/auth/google');
  const stateCookie = start.headers.get('set-cookie')!.split(';')[0];
  const state = new URL(start.headers.get('location')!).searchParams.get('state');
  const params = new URL(start.headers.get('location')!).searchParams;
  const verifier = decodeURIComponent(stateCookie.split('=')[1]).split('.')[1];
  expect(params.get('code_challenge_method')).toBe('S256');
  expect(params.get('code_challenge')).toBe(encodeBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)))));
  expect(params.get('redirect_uri')).toBe(`${env.APP_BASE_URL}/api/auth/google/callback`);
  const fetchMock = vi.fn(async (url: string, _init?: RequestInit) => new Response(JSON.stringify(
    url.includes('/token') ? { access_token: 'access' } : { sub: 'google-123', name: 'Ana' },
  )));
  vi.stubGlobal('fetch', fetchMock);
  expect((await request('/api/auth/google/callback?code=c&state=wrong', 'GET', undefined, stateCookie)).status).toBe(400);
  expect(fetchMock).not.toHaveBeenCalled();
  const callback = await request(`/api/auth/google/callback?code=c&state=${state}`, 'GET', undefined, stateCookie);
  expect(callback.status).toBe(302);
  expect(new URLSearchParams(fetchMock.mock.calls[0][1]?.body as string).get('code_verifier')).toBe(verifier);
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
