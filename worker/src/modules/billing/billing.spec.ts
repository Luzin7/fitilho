import { expect, it } from 'vitest';
import { processWebhook } from './billing-webhook.service';

it('rejects an unsigned or stale webhook before using the database', async () => {
  const db = {} as D1Database;
  const result = await processWebhook({ db, secret: 'secret', timestamp: '1000000000', signature: '0'.repeat(64), raw: '{}' });
  expect(result.isLeft()).toBe(true);
  if (result.isLeft()) expect(result.value.status).toBe(401);
});
