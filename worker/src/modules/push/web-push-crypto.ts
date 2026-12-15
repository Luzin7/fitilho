export type VapidBindings = {
  VAPID_PUBLIC_KEY?: string;
  VAPID_PRIVATE_KEY?: string;
  VAPID_SUBJECT?: string;
};

export type VapidConfig = { publicKey: string; privateKey: CryptoKey; subject: string };
export type PushSubscription = { endpoint: string; keys: { p256dh: string; auth: string } };

class PushValidationError extends Error {}

const encoder = new TextEncoder();
const asBuffer = (value: Uint8Array): ArrayBuffer => new Uint8Array(value).buffer;
const concat = (...values: Uint8Array[]): Uint8Array => {
  const output = new Uint8Array(values.reduce((sum, item) => sum + item.length, 0));
  let offset = 0;
  for (const item of values) { output.set(item, offset); offset += item.length; }
  return output;
};

export function encodeBase64Url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function decodeBase64Url(input: string): Uint8Array {
  if (!/^[A-Za-z0-9_-]+$/.test(input) || input.length % 4 === 1) throw new PushValidationError();
  const raw = atob(input.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(input.length / 4) * 4, '='));
  const bytes = Uint8Array.from(raw, char => char.charCodeAt(0));
  if (encodeBase64Url(bytes) !== input) throw new PushValidationError();
  return bytes;
}

function validEndpoint(endpoint: string): boolean {
  if (endpoint.length > 1000 || !/^https:\/\//i.test(endpoint)) return false;
  try {
    const url = new URL(endpoint);
    const authority = endpoint.slice(endpoint.indexOf('//') + 2).split(/[/?#]/, 1)[0];
    if (url.protocol !== 'https:' || url.username || url.password || url.port || authority.includes(':') || url.hash) return false;
    return ['fcm.googleapis.com', 'android.googleapis.com'].includes(url.hostname)
      || ['.push.services.mozilla.com', '.push.apple.com', '.notify.windows.com'].some(suffix => url.hostname.endsWith(suffix) && url.hostname.length > suffix.length);
  } catch { return false; }
}

async function publicKey(raw: Uint8Array, algorithm: 'ECDSA' | 'ECDH'): Promise<CryptoKey> {
  if (raw.length !== 65 || raw[0] !== 4) throw new PushValidationError();
  return crypto.subtle.importKey('raw', asBuffer(raw), { name: algorithm, namedCurve: 'P-256' }, true, algorithm === 'ECDSA' ? ['verify'] : []);
}

export async function validateSubscription(value: unknown): Promise<PushSubscription | null> {
  try {
    if (!value || typeof value !== 'object') return null;
    const item = value as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    if (typeof item.endpoint !== 'string' || !validEndpoint(item.endpoint)) return null;
    if (typeof item.keys?.p256dh !== 'string' || typeof item.keys?.auth !== 'string') return null;
    if (decodeBase64Url(item.keys.auth).length !== 16) return null;
    await publicKey(decodeBase64Url(item.keys.p256dh), 'ECDH');
    return { endpoint: item.endpoint, keys: { p256dh: item.keys.p256dh, auth: item.keys.auth } };
  } catch { return null; }
}

export async function validateVapidConfig(env: VapidBindings): Promise<VapidConfig | null> {
  try {
    const { VAPID_PUBLIC_KEY: pub, VAPID_PRIVATE_KEY: priv, VAPID_SUBJECT: subject } = env;
    if (!pub || !priv || !subject || !/^(mailto:[^\s@]+@[^\s@]+|https:\/\/[^\s]+)$/i.test(subject)) return null;
    const raw = decodeBase64Url(pub);
    const privateBytes = decodeBase64Url(priv);
    if (privateBytes.length !== 32) return null;
    const verifyKey = await publicKey(raw, 'ECDSA');
    const jwk = { kty: 'EC', crv: 'P-256', x: encodeBase64Url(raw.slice(1, 33)), y: encodeBase64Url(raw.slice(33)), d: priv };
    const privateKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
    const message = encoder.encode('fitilho-vapid-validation');
    const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, privateKey, message);
    if (!await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, verifyKey, signature, message)) return null;
    return { publicKey: pub, privateKey, subject };
  } catch { return null; }
}

export async function createVapidAuthHeader(config: VapidConfig, endpoint: string, nowMs = Date.now()): Promise<string> {
  const header = encodeBase64Url(encoder.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const claims = encodeBase64Url(encoder.encode(JSON.stringify({ aud: new URL(endpoint).origin, exp: Math.floor(nowMs / 1000) + 43200, sub: config.subject })));
  const content = `${header}.${claims}`;
  const signature = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, config.privateKey, encoder.encode(content));
  return `vapid t=${content}.${encodeBase64Url(new Uint8Array(signature))}, k=${config.publicKey}`;
}

async function hkdf({ secret, salt, info, bits }: { secret: Uint8Array; salt: Uint8Array; info: Uint8Array; bits: number }): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey('raw', asBuffer(secret), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: asBuffer(salt), info: asBuffer(info) }, key, bits));
}

export async function encryptPushPayload(subscription: PushSubscription, payload: string, options?: { pair: CryptoKeyPair; salt: Uint8Array }): Promise<Uint8Array> {
  const plaintext = encoder.encode(payload);
  if (plaintext.length > 3800) throw new PushValidationError();
  const receiver = decodeBase64Url(subscription.keys.p256dh);
  const receiverKey = await publicKey(receiver, 'ECDH');
  if (options && options.salt.length !== 16) throw new PushValidationError();
  const pair = options?.pair ?? await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair;
  const sender = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, pair.privateKey, 256));
  const ikm = await hkdf({ secret: shared, salt: decodeBase64Url(subscription.keys.auth), info: concat(encoder.encode('WebPush: info\0'), receiver, sender), bits: 256 });
  const salt = options?.salt ?? crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf({ secret: ikm, salt, info: encoder.encode('Content-Encoding: aes128gcm\0'), bits: 128 });
  const nonce = await hkdf({ secret: ikm, salt, info: encoder.encode('Content-Encoding: nonce\0'), bits: 96 });
  const key = await crypto.subtle.importKey('raw', asBuffer(cek), 'AES-GCM', false, ['encrypt']);
  const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: asBuffer(nonce), tagLength: 128 }, key, asBuffer(concat(plaintext, new Uint8Array([2]))));
  return concat(salt, new Uint8Array([0, 0, 16, 0, 65]), sender, new Uint8Array(ciphertext));
}

export async function sendEncryptedPush({ config, subscription, payload, deadline }: { config: VapidConfig; subscription: PushSubscription; payload: string; deadline?: AbortSignal }): Promise<Response> {
  if (!await validateSubscription(subscription)) throw new PushValidationError();
  const encrypted = await encryptPushPayload(subscription, payload);
  return fetch(subscription.endpoint, {
    method: 'POST',
    headers: { Authorization: await createVapidAuthHeader(config, subscription.endpoint), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: '86400', Urgency: 'normal' },
    body: asBuffer(encrypted),
    signal: deadline ? AbortSignal.any([deadline, AbortSignal.timeout(4000)]) : AbortSignal.timeout(4000),
    redirect: 'error',
  });
}
