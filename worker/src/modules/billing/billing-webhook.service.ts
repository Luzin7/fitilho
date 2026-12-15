import { label } from '@shared/http/request';
import { left, right } from '@shared/core/either';
import { InvalidWebhookEventError, InvalidWebhookSignatureError } from './billing.errors';
import { recordWebhook } from './billing.repository';

type WebhookInput = { db: D1Database; secret?: string; signature: string; timestamp: string; raw: string };

async function validSignature({ secret, signature, timestamp, raw }: Omit<WebhookInput, 'db'>): Promise<boolean> {
  if (!secret || !/^\d{10}$/.test(timestamp) || Math.abs(Date.now() / 1000 - Number(timestamp)) > 300 || !/^[a-f0-9]{64}$/i.test(signature)) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['verify']);
  const bytes = new Uint8Array(signature.match(/../g)!.map(pair => parseInt(pair, 16)));
  return crypto.subtle.verify('HMAC', key, bytes, new TextEncoder().encode(`${timestamp}.${raw}`));
}

export async function processWebhook(input: WebhookInput) {
  if (!await validSignature(input)) return left(new InvalidWebhookSignatureError());
  let event: Record<string, unknown>;
  try { event = JSON.parse(input.raw); } catch { return left(new InvalidWebhookEventError()); }
  const eventId = label(event?.id);
  const provider = label(event?.provider);
  if (!eventId || !provider) return left(new InvalidWebhookEventError());
  return right({ ok: true, duplicate: await recordWebhook({ db: input.db, provider, eventId }) });
}
