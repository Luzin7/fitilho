import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

it('keeps disabled checkout unavailable', async () => {
  expect((await request('/api/billing/checkout', 'POST', {})).status).toBe(501);
});

it('validates webhook HMAC and handles replays idempotently', async () => {
  expect((await request('/api/billing/webhook', 'POST', {})).status).toBe(503);
  env.FEATURE_BILLING_ENABLED = 'true';
  const event = { id: 'evt-1', provider: 'test' };
  const raw = JSON.stringify(event);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(env.BILLING_WEBHOOK_SECRET),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const mac = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${timestamp}.${raw}`));
  const signature = Array.from(new Uint8Array(mac), byte => byte.toString(16).padStart(2, '0')).join('');
  expect((await request('/api/billing/webhook', 'POST', event, undefined, { 'x-timestamp': timestamp, 'x-signature': '0'.repeat(64) })).status).toBe(401);
  expect((await request('/api/billing/webhook', 'POST', event, undefined, { 'x-timestamp': String(Number(timestamp) - 301), 'x-signature': signature })).status).toBe(401);
  const first = await (await request('/api/billing/webhook', 'POST', event, undefined, { 'x-timestamp': timestamp, 'x-signature': signature })).json();
  const second = await (await request('/api/billing/webhook', 'POST', event, undefined, { 'x-timestamp': timestamp, 'x-signature': signature })).json();
  expect(first).toMatchObject({ duplicate: false });
  expect(second).toMatchObject({ duplicate: true });
});
