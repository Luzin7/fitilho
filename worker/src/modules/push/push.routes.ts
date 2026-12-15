import { presentError } from '@shared/errors/error.presenter';
import { PushNotConfiguredError, InvalidPushEndpointError, InvalidPushSubscriptionError, InvalidPushPreferencesError } from './push.errors';
import type { Hono } from 'hono';
import type { Env } from '@shared/http/env';
import { body } from '@shared/http/request';
import { validateSubscription, validateVapidConfig } from './web-push-crypto';
import { deleteSubscription, getPreferences, updatePreferences, upsertSubscription, validPreferences } from './push.service';

export function registerPush(app: Hono<Env>) {
app.get('/api/push/public-key', async c => {
  const config = await validateVapidConfig(c.env);
  return c.json({ enabled: Boolean(config), publicKey: config?.publicKey ?? null });
});

app.post('/api/push/subscriptions', async c => {
  if (!await validateVapidConfig(c.env)) return presentError(c, new PushNotConfiguredError());
  const subscription = await validateSubscription(await body(c.req.raw));
  if (!subscription) return presentError(c, new InvalidPushSubscriptionError());
  await upsertSubscription({ db: c.env.DB, userId: c.get('userId'), subscription, userAgent: c.req.header('User-Agent') || '' });
  return c.json({ ok: true });
});

app.delete('/api/push/subscriptions', async c => {
  const input = await body(c.req.raw);
  if (typeof input.endpoint !== 'string' || !input.endpoint.trim() || input.endpoint.length > 1000) return presentError(c, new InvalidPushEndpointError());
  await deleteSubscription({ db: c.env.DB, userId: c.get('userId'), endpoint: input.endpoint });
  return c.json({ ok: true });
});

app.get('/api/push/preferences', async c => c.json(await getPreferences({
  db: c.env.DB, userId: c.get('userId'), enabled: Boolean(await validateVapidConfig(c.env)),
})));

app.patch('/api/push/preferences', async c => {
  const input = await body(c.req.raw);
  if (!validPreferences(input)) return presentError(c, new InvalidPushPreferencesError());
  return c.json({ preferences: await updatePreferences({ db: c.env.DB, userId: c.get('userId'), input }) });
});

}
