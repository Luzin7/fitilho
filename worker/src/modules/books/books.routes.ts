import { presentError } from '@shared/errors/error.presenter';
import { BookNetworkIdentityUnavailableError, BookSearchUnavailableError, BookSearchRateLimitError } from './books.errors';
import type { Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env } from '@shared/http/env';
import { digest, localHost } from '@shared/http/request';
import { rateLimited } from './rate-limit.repository';
import { SESSION_COOKIE } from '@modules/auth/auth.constants';
import { searchBooks } from './book-search.service';

export function registerBooks(app: Hono<Env>) {
app.get('/api/books/search', async c => {
  const query = (c.req.query('q') || '').trim();
  if (query.length < 2 || query.length > 100) return c.json({ items: [], degraded: false }, 400);
  const minute = Math.floor(Date.now() / 60000);
  const ip = c.req.header('CF-Connecting-IP');
  if (!ip && !localHost(c.req.url)) return presentError(c, new BookNetworkIdentityUnavailableError());
  const localIdentity = getCookie(c, SESSION_COOKIE) || `${c.req.header('User-Agent') || 'local'}:${c.req.header('Accept-Language') || ''}`;
  const clientHash = await digest(ip || localIdentity);
  const limited = await rateLimited(c.env.DB, clientHash, minute);
  if (limited === null) return presentError(c, new BookSearchUnavailableError());
  if (limited) return presentError(c, new BookSearchRateLimitError());
  return c.json(await searchBooks(query));
});

}
