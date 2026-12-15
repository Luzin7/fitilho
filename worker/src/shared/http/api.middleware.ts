import type { Context, Hono } from 'hono';
import { getCookie } from 'hono/cookie';
import type { Env } from '@shared/http/env';
import { mutationAllowed } from '@shared/http/middleware';
import { presentError } from '@shared/errors/error.presenter';
import { SESSION_COOKIE } from '@modules/auth/auth.constants';
import { ApiRateLimitError, ApiRateUnavailableError, ExpiredSessionError, UnauthenticatedError, UnauthorizedMutationError, UnauthorizedOriginError } from '@modules/auth/auth.errors';
import { checkBodySize, digest, localHost, now } from '@shared/http/request';
import { PayloadTooLargeError } from '@shared/errors/domain-error';
import { apiRateLimited } from '@shared/http/rate-limit';

const LOCAL_ORIGINS = ['http://localhost:4173', 'http://127.0.0.1:4173', 'http://localhost:5173', 'http://127.0.0.1:5173'];

export function registerPublicMiddleware(app: Hono<Env>) {
app.use('/api/*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'private, no-store');
  c.header('Vary', 'Origin, Cookie');
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('X-Frame-Options', 'DENY');
  c.header('Referrer-Policy', 'no-referrer');
  if (new URL(c.req.url).protocol === 'https:') c.header('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
});

app.use('/api/*', async (c, next) => {
  if (!['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method)) return next();
  try {
    await checkBodySize(c.req.raw, c.req.path.includes('/import') || c.req.path === '/api/billing/webhook' ? 262144 : 65536);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) return presentError(c, error);
    throw error;
  }
  return next();
});

app.use('/api/*', async (c, next) => {
  const origin = c.req.header('Origin');
  if (origin && origin !== c.env.APP_BASE_URL.replace(/\/$/, '') && !(localHost(c.req.url) && LOCAL_ORIGINS.includes(origin))) {
    return presentError(c, new UnauthorizedOriginError());
  }
  if (origin) {
    c.header('Access-Control-Allow-Origin', origin);
    c.header('Access-Control-Allow-Credentials', 'true');
    c.header('Vary', 'Origin, Cookie');
  }
  if (c.req.method === 'OPTIONS') {
    c.header('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    c.header('Access-Control-Allow-Headers', 'Content-Type');
    return c.body(null, 204);
  }
  return next();
});

app.get('/api/health', async c => {
  try {
    await c.env.DB.prepare('SELECT 1').first();
    return c.json({ status: 'ok', db: 'ok' });
  } catch {
    return c.json({ status: 'error', db: 'error' }, 503);
  }
});

}

async function checkMutationRate({ c, ratePath, userId }: { c: Context<Env>; ratePath: string; userId: string }): Promise<Response | null> {
  try {
    if (await apiRateLimited({ db: c.env.DB, key: `${ratePath}:${userId}`, seconds: ratePath === 'push-test' ? 10 : 60, max: ratePath === 'push-test' ? 1 : 30 })) return presentError(c, new ApiRateLimitError());
    return null;
  } catch { console.error('api rate limiter unavailable', { path: ratePath }); return presentError(c, new ApiRateUnavailableError()); }
}

export function registerSessionMiddleware(app: Hono<Env>) {


app.use('/api/*', async (c, next) => {
  if (
    c.req.path === '/api/books/search'
    || c.req.path === '/api/billing/webhook'
    || c.req.path === '/api/billing/checkout'
    || c.req.path === '/api/push/public-key'
  ) return next();
  const token = getCookie(c, SESSION_COOKIE);
  if (!token) return presentError(c, new UnauthenticatedError());
  const session = await c.env.DB.prepare('SELECT user_id FROM sessions WHERE id_hash=? AND expires_at>?')
    .bind(await digest(token), now())
    .first<{ user_id: string }>();
  if (!session) return presentError(c, new ExpiredSessionError());
  c.set('userId', session.user_id);
  const mutation = ['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method);
  if (!mutationAllowed(c.req.raw)) return presentError(c, new UnauthorizedMutationError());
  const critical = c.req.path === '/api/clubs' || /^\/api\/clubs\/[^/]+\/(?:milestone|members\/me|candidates\/[^/]+\/promote)$/.test(c.req.path);
  const ratePath = c.req.path === '/api/push/test' ? 'push-test' : c.req.path === '/api/push/subscriptions' && c.req.method === 'POST' ? 'subscriptions' : /^\/api\/clubs\/join\//.test(c.req.path) ? 'club-join' : critical ? 'club-critical' : null;
  const limited = mutation && ratePath ? await checkMutationRate({ c, ratePath, userId: session.user_id }) : null;
  if (limited) return limited;
  return next();
});

}
