import type { Hono } from 'hono';
import type { Env } from '@shared/http/env';
import { presentError } from '@shared/errors/error.presenter';
import { BillingDisabledError, CheckoutUnavailableError } from './billing.errors';
import { processWebhook } from './billing-webhook.service';

export function registerBilling(app: Hono<Env>) {
  app.post('/api/billing/checkout', c => presentError(c, new CheckoutUnavailableError()));
  app.post('/api/billing/webhook', async c => {
    if (c.env.FEATURE_BILLING_ENABLED !== 'true') return presentError(c, new BillingDisabledError());
    const result = await processWebhook({ db: c.env.DB, secret: c.env.BILLING_WEBHOOK_SECRET, signature: c.req.header('x-signature') || '', timestamp: c.req.header('x-timestamp') || '', raw: await c.req.text() });
    if (result.isLeft()) return presentError(c, result.value);
    return c.json(result.value);
  });
}
