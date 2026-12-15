import { presentError } from '@shared/errors/error.presenter';
import { NetworkIdentityUnavailableError, GuestRateLimitError, GuestRateUnavailableError, InvalidDisplayNameError, GoogleNotConfiguredError, InvalidOAuthOriginError, InvalidOAuthStateError, GoogleAuthenticationUnavailableError } from './auth.errors';
import type { Context, Hono } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import type { Env } from '@shared/http/env';
import { body, digest, id, label, localHost, secureCookie } from '@shared/http/request';
import { apiRateLimited } from '@shared/http/rate-limit';
import { encodeBase64Url } from '@modules/push/web-push-crypto';
import { googleProfile } from './google-oauth.provider';
import { SESSION_COOKIE, OAUTH_STATE_COOKIE } from './auth.constants';
import { createGuest, createSession, currentUser, googleUser, renameUser, revokeSession } from './auth.repository';
import { equalState, googleRedirect, issueSessionCookie, newSession } from './auth.service';

async function guest(c: Context<Env>) {
  const ip = c.req.header('CF-Connecting-IP');
  if (!ip && !localHost(c.req.url)) return presentError(c, new NetworkIdentityUnavailableError());
  const identity = ip || `${c.req.header('User-Agent') || 'local'}:${c.req.header('Accept-Language') || ''}`;
  try {
    if (await apiRateLimited({ db: c.env.DB, key: `guest:${await digest(identity)}`, seconds: 60, max: 30 })) return presentError(c, new GuestRateLimitError());
  } catch { console.error('guest rate limiter unavailable'); return presentError(c, new GuestRateUnavailableError()); }
  const input = await body(c.req.raw);
  const displayName = label(input.displayName);
  if (!displayName) return presentError(c, new InvalidDisplayNameError());
  const userId = id();
  const session = newSession(userId);
  await createGuest({ db: c.env.DB, session, displayName });
  issueSessionCookie(c, session.token);
  return c.json({ id: userId, displayName }, 201);
}

async function startGoogle(c: Context<Env>) {
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) {
    return presentError(c, new GoogleNotConfiguredError());
  }
  const redirect = googleRedirect(c.env.APP_BASE_URL);
  if (!redirect) return presentError(c, new InvalidOAuthOriginError());
  const state = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const verifier = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)));
  const challenge = encodeBase64Url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
  setCookie(c, OAUTH_STATE_COOKIE, `${state}.${verifier}`, {
    httpOnly: true,
    secure: secureCookie(c.req.url),
    sameSite: 'Lax',
    path: '/api/auth/google',
    maxAge: 600,
  });
  const params = new URLSearchParams({
    client_id: c.env.GOOGLE_CLIENT_ID,
    redirect_uri: redirect,
    response_type: 'code',
    scope: 'openid profile email',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params}`);
}

async function finishGoogle(c: Context<Env>) {
  const code = c.req.query('code');
  const state = c.req.query('state');
  const expected = getCookie(c, OAUTH_STATE_COOKIE);
  deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/api/auth/google', secure: secureCookie(c.req.url) });
  if (!c.env.GOOGLE_CLIENT_ID || !c.env.GOOGLE_CLIENT_SECRET) {
    return presentError(c, new GoogleNotConfiguredError());
  }
  const [expectedState, verifier] = (expected || '').split('.');
  if (!code || !state || !expectedState || !verifier || !await equalState(state, expectedState)) {
    return presentError(c, new InvalidOAuthStateError());
  }
  const redirect = googleRedirect(c.env.APP_BASE_URL);
  if (!redirect) return presentError(c, new InvalidOAuthOriginError());
  try {
    const profile = await googleProfile({
      code,
      clientId: c.env.GOOGLE_CLIENT_ID,
      secret: c.env.GOOGLE_CLIENT_SECRET,
      redirect,
      verifier,
    });
    const userId = await googleUser(c.env.DB, profile);
    const session = newSession(userId);
    await createSession(c.env.DB, session);
    issueSessionCookie(c, session.token);
    return c.redirect(c.env.APP_BASE_URL);
  } catch (error) {
    console.error('google authentication failed', { caller: 'oauth_callback', error: error instanceof Error ? error.name : 'unknown' });
    return presentError(c, new GoogleAuthenticationUnavailableError());
  }
}

export function registerPublicAuth(app: Hono<Env>) {
  app.post('/api/auth/guest', guest);
  app.get('/api/auth/google', startGoogle);
  app.get('/api/auth/google/callback', finishGoogle);
}

export function registerPrivateAuth(app: Hono<Env>) {
const readMe = async (c: Context<Env>) => c.json(await currentUser(c.env.DB, c.get('userId')));
app.get('/api/auth/me', readMe);
app.get('/api/me', readMe);

app.patch('/api/me', async c => {
  const displayName = label((await body(c.req.raw)).displayName);
  if (!displayName) return presentError(c, new InvalidDisplayNameError());
  const userId = c.get('userId');
  return c.json(await renameUser({ db: c.env.DB, userId, displayName }));
});

app.post('/api/auth/logout', async c => {
  const token = getCookie(c, SESSION_COOKIE);
  if (token) await revokeSession(c.env.DB, token);
  deleteCookie(c, SESSION_COOKIE, { path: '/', secure: secureCookie(c.req.url) });
  return c.json({ ok: true });
});

}
