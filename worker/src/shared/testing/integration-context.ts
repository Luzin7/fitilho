import { beforeEach, afterEach, expect, it, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, readdirSync } from 'node:fs';
import app from '@app';
import { testDatabase } from '@shared/testing/test-app';
import { decodeBase64Url, encodeBase64Url } from '@modules/push/web-push-crypto';

export let database: DatabaseSync;

export class TestFailure extends Error {}

export let env: {
  DB: D1Database;
  APP_BASE_URL: string;
  FEATURE_BILLING_ENABLED: string;
  BILLING_WEBHOOK_SECRET: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

export async function request(path: string, method = 'GET', payload?: unknown, cookie?: string, headers: Record<string, string> = {}, ctx?: ExecutionContext) {
  return app.request(path, {
    method,
    headers: {
      'CF-Connecting-IP': '192.0.2.1',
      'Sec-Fetch-Site': 'same-origin',
      ...(cookie ? { Cookie: cookie } : {}),
      ...(payload !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...headers,
    },
    ...(payload !== undefined ? { body: JSON.stringify(payload) } : {}),
  }, env, ctx);
}

export async function enableTestPush() {
  const vapid = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']) as CryptoKeyPair;
  env.VAPID_PUBLIC_KEY = encodeBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', vapid.publicKey)));
  env.VAPID_PRIVATE_KEY = (await crypto.subtle.exportKey('jwk', vapid.privateKey)).d;
  env.VAPID_SUBJECT = 'mailto:push@example.com';
  const receiver = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  return { receiver, keys: { p256dh: encodeBase64Url(new Uint8Array(await crypto.subtle.exportKey('raw', receiver.publicKey))), auth: encodeBase64Url(new Uint8Array(16).fill(7)) } };
}

export function background() {
  const tasks: Promise<unknown>[] = [];
  return { ctx: { waitUntil: (task: Promise<unknown>) => { tasks.push(task); }, passThroughOnException: () => {} } as unknown as ExecutionContext, drain: async () => { await Promise.all(tasks.splice(0)); } };
}

export async function decodePush({ encrypted, receiver, auth }: { encrypted: ArrayBuffer; receiver: CryptoKeyPair; auth: string }) {
  const record = new Uint8Array(encrypted);
  const sender = record.slice(21, 86);
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', receiver.publicKey));
  const peer = await crypto.subtle.importKey('raw', sender, { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, receiver.privateKey, 256);
  const encode = new TextEncoder();
  const merge = (...parts: Uint8Array[]) => new Uint8Array(parts.flatMap(part => Array.from(part)));
  const derive = async (source: ArrayBuffer, salt: Uint8Array, info: Uint8Array, bits: number) => {
    const key = await crypto.subtle.importKey('raw', source, 'HKDF', false, ['deriveBits']);
    return crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: new Uint8Array(salt).buffer, info: new Uint8Array(info).buffer }, key, bits);
  };
  const ikm = await derive(secret, decodeBase64Url(auth), merge(encode.encode('WebPush: info\0'), raw, sender), 256);
  const cek = await derive(ikm, record.slice(0, 16), encode.encode('Content-Encoding: aes128gcm\0'), 128);
  const nonce = await derive(ikm, record.slice(0, 16), encode.encode('Content-Encoding: nonce\0'), 96);
  const key = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plaintext = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: nonce }, key, record.slice(86)));
  expect(plaintext.at(-1)).toBe(2);
  return JSON.parse(new TextDecoder().decode(plaintext.slice(0, -1))) as Record<string, unknown>;
}

export async function guest(name: string) {
  const res = await request('/api/auth/guest', 'POST', { displayName: name });
  return res.headers.get('set-cookie')!.split(';')[0];
}

export async function club(cookie: string) {
  const res = await request('/api/clubs', 'POST', {
    name: 'Leituras',
    book: { title: 'Livro', author: 'Autora', totalPages: 100 },
  }, cookie);
  return await res.json() as { id: string; inviteCode: string };
}

beforeEach(() => {
  database = new DatabaseSync(':memory:');
  for (const file of readdirSync(new URL('../../../migrations/', import.meta.url)).filter(name => name.endsWith('.sql')).sort()) {
    database.exec(readFileSync(new URL(`../../../migrations/${file}`, import.meta.url), 'utf8'));
  }
  env = {
    DB: testDatabase(database),
    APP_BASE_URL: 'https://fitilho.example',
    FEATURE_BILLING_ENABLED: 'false',
    BILLING_WEBHOOK_SECRET: 'test-secret',
  };
});

afterEach(() => {
  database.close();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});


export { app };
