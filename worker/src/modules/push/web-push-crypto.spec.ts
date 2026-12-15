import { expect, it } from 'vitest';
import { createVapidAuthHeader, decodeBase64Url, encodeBase64Url, encryptPushPayload, validateSubscription, validateVapidConfig } from './web-push-crypto';

const enc = new TextEncoder();
const buffer = (value: Uint8Array): ArrayBuffer => new Uint8Array(value).buffer;
const join = (...items: Uint8Array[]) => Uint8Array.from(items.flatMap(item => Array.from(item)));

async function keyPair(name: 'ECDSA' | 'ECDH') {
  return await crypto.subtle.generateKey({ name, namedCurve: 'P-256' }, true, name === 'ECDSA' ? ['sign', 'verify'] : ['deriveBits']) as CryptoKeyPair;
}

async function hkdf({ secret, salt, info, length }: { secret: Uint8Array; salt: Uint8Array; info: Uint8Array; length: number }) {
  const key = await crypto.subtle.importKey('raw', buffer(secret), 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: buffer(salt), info: buffer(info) }, key, length));
}

async function subscription() {
  const receiver = await keyPair('ECDH');
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', receiver.publicKey));
  return { receiver, raw, value: { endpoint: 'https://fcm.googleapis.com/fcm/send/test', keys: { p256dh: encodeBase64Url(raw), auth: encodeBase64Url(new Uint8Array(16).fill(7)) } } };
}

it('encrypts aes128gcm with a decryptable payload', async () => {
  const { receiver, raw, value } = await subscription();
  const record = await encryptPushPayload(value, 'conteúdo');
  expect(Array.from(record.slice(16, 21))).toEqual([0, 0, 16, 0, 65]);
  const sender = record.slice(21, 86);
  const senderKey = await crypto.subtle.importKey('raw', buffer(sender), { name: 'ECDH', namedCurve: 'P-256' }, false, []);
  const secret = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: senderKey }, receiver.privateKey, 256));
  const ikm = await hkdf({ secret, salt: decodeBase64Url(value.keys.auth), info: join(enc.encode('WebPush: info\0'), raw, sender), length: 256 });
  const keyBytes = await hkdf({ secret: ikm, salt: record.slice(0, 16), info: enc.encode('Content-Encoding: aes128gcm\0'), length: 128 });
  const nonce = await hkdf({ secret: ikm, salt: record.slice(0, 16), info: enc.encode('Content-Encoding: nonce\0'), length: 96 });
  const key = await crypto.subtle.importKey('raw', buffer(keyBytes), 'AES-GCM', false, ['decrypt']);
  const result = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: buffer(nonce) }, key, buffer(record.slice(86))));
  expect(result.at(-1)).toBe(2);
  expect(new TextDecoder().decode(result.slice(0, -1))).toBe('conteúdo');
});

it('signs a VAPID JWT verifiable with the public key', async () => {
  const pair = await keyPair('ECDSA');
  const raw = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  const config = await validateVapidConfig({ VAPID_PUBLIC_KEY: encodeBase64Url(raw), VAPID_PRIVATE_KEY: jwk.d, VAPID_SUBJECT: 'mailto:push@example.com' });
  expect(config).not.toBeNull();
  const other = await keyPair('ECDSA');
  expect(await validateVapidConfig({ VAPID_PUBLIC_KEY: encodeBase64Url(raw), VAPID_PRIVATE_KEY: (await crypto.subtle.exportKey('jwk', other.privateKey)).d, VAPID_SUBJECT: 'mailto:push@example.com' })).toBeNull();
  const header = await createVapidAuthHeader(config!, 'https://fcm.googleapis.com/x', 100000);
  const token = header.match(/^vapid t=([^,]+), k=/)![1];
  const [head, claims, sig] = token.split('.');
  expect(JSON.parse(new TextDecoder().decode(decodeBase64Url(claims)))).toEqual({ aud: 'https://fcm.googleapis.com', exp: 43300, sub: 'mailto:push@example.com' });
  expect(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, buffer(decodeBase64Url(sig)), enc.encode(`${head}.${claims}`))).toBe(true);
});

it('rejects untrusted endpoints and malformed subscription keys', async () => {
  const { value } = await subscription();
  expect(await validateSubscription(value)).toEqual(value);
  for (const endpoint of ['https://updates.push.services.mozilla.com/x', 'https://web.push.apple.com/x', 'https://db.notify.windows.com/x']) {
    expect(await validateSubscription({ ...value, endpoint })).not.toBeNull();
  }
  for (const endpoint of ['http://fcm.googleapis.com/x', 'https://fcm.googleapis.com:443/x', 'https://fcm.googleapis.com.evil.test/x', 'https://127.0.0.1/x', 'https://user@fcm.googleapis.com/x', 'https://push.apple.com/x']) {
    expect(await validateSubscription({ ...value, endpoint })).toBeNull();
  }
  expect(await validateSubscription({ ...value, keys: { ...value.keys, auth: 'bad' } })).toBeNull();
  expect(await validateSubscription({ ...value, keys: { ...value.keys, p256dh: encodeBase64Url(new Uint8Array(65)) } })).toBeNull();
});

it('matches the RFC 8291 encryption example', async () => {
  const senderRaw = decodeBase64Url('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const jwk = { kty: 'EC', crv: 'P-256', x: encodeBase64Url(senderRaw.slice(1, 33)), y: encodeBase64Url(senderRaw.slice(33)), d: 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw' };
  const privateKey = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const publicKey = await crypto.subtle.importKey('raw', buffer(senderRaw), { name: 'ECDH', namedCurve: 'P-256' }, true, []);
  const expected = decodeBase64Url('DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
  const item = { endpoint: 'https://fcm.googleapis.com/x', keys: { p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' } };
  const output = await encryptPushPayload(item, 'When I grow up, I want to be a watermelon', { pair: { privateKey, publicKey }, salt: expected.slice(0, 16) });
  expect(output).toEqual(expected);
});
