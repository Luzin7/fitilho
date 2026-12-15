import { PayloadTooLargeError } from '@shared/errors/domain-error';
export const now = (): string => new Date().toISOString();

export const id = (): string => crypto.randomUUID();

export function localHost(url: string): boolean {
  return ['localhost', '127.0.0.1', '[::1]'].includes(new URL(url).hostname);
}

export function secureCookie(url: string): boolean {
  return new URL(url).protocol === 'https:' || !localHost(url);
}

export function encode(bytes: ArrayBuffer): string {
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function digest(value: string): Promise<string> {
  return encode(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
}

export async function body(request: Request): Promise<Record<string, unknown>> {
  try {
    const value: unknown = await request.json();
    return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
  } catch {
    return {};
  }
}

export async function checkBodySize(request: Request, limit: number): Promise<void> {
  const size = request.headers.get('Content-Length');
  if (size && Number(size) > limit) throw new PayloadTooLargeError();
  const reader = request.clone().body?.getReader();
  if (!reader) return;
  let total = 0;
  while (true) {
    const chunk = await reader.read();
    if (chunk.done) return;
    total += chunk.value.byteLength;
    if (total > limit) { void reader.cancel(); throw new PayloadTooLargeError(); }
  }
}

export function label(value: unknown, max = 120): string {
  return typeof value === 'string' && value.trim().length <= max ? value.trim() : '';
}
