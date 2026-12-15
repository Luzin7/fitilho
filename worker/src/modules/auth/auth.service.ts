import type { Context } from 'hono';
import { setCookie } from 'hono/cookie';
import type { Env } from '@shared/http/env';
import { localHost, now, secureCookie } from '@shared/http/request';
import { SESSION_COOKIE } from './auth.constants';

export function newSession(userId: string) {
  return { userId, token: crypto.randomUUID() + crypto.randomUUID(), timestamp: now(), expiresAt: new Date(Date.now() + 30 * 86400000).toISOString() };
}

export function issueSessionCookie(context: Context<Env>, token: string) {
  setCookie(context, SESSION_COOKIE, token, { httpOnly: true, secure: secureCookie(context.req.url), sameSite: 'Lax', path: '/', maxAge: 30 * 86400 });
}

export function googleRedirect(base: string): string | null {
  try {
    const url = new URL(base);
    if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHost(base))) return null;
    if (url.username || url.password) return null;
    return new URL('/api/auth/google/callback', url.origin).toString();
  } catch { return null; }
}

export async function equalState(left: string, right: string): Promise<boolean> {
  const a = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(left)));
  const b = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(right)));
  return a.reduce((difference, value, index) => difference | (value ^ b[index]), 0) === 0;
}
