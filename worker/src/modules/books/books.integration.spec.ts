import { expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { app, background, club, database, decodePush, enableTestPush, env, guest, request } from '@shared/testing/integration-context';
import { encodeBase64Url } from '@modules/push/web-push-crypto';

it('filters zero-page book results and requests the page-count fields', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    urls.push(url);
    return new Response(JSON.stringify({
      docs: [
        { key: '/works/OL1W', title: 'A', number_of_pages_median: 0 },
        { key: '/works/OL2W', title: 'B', cover_i: 42, number_of_pages_median: 120 },
      ],
    }));
  }));
  const response = await request('/api/books/search?q=livro');
  const result = await response.json() as { items: unknown[] };
  expect(result.items).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain('cover');
  expect(urls[0]).toContain('fields=key,title,author_name,first_publish_year,number_of_pages_median,isbn,publisher');
});

it('rejects book search when the rate limit table is missing', async () => {
  database.exec('DROP TABLE search_rate_limits');
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({
    docs: [{ key: '/works/OL9W', title: 'Livro', number_of_pages_median: 120 }],
  }))));
  const response = await request('/api/books/search?q=livro');
  expect(response.status).toBe(503);
});

it('returns the ISBN mapping from BrasilAPI without calling Open Library', async () => {
  const urls: string[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    urls.push(url);
    return new Response(JSON.stringify({
      isbn: '9788532511010',
      title: 'Harry Potter e a Pedra Filosofal',
      authors: ['J. K. Rowling'],
      page_count: 223,
      year: 2000,
      publisher: 'Rocco',
    }));
  }));
  const response = await request('/api/books/search?q=9788532511010');
  const raw = await response.text();
  const result = JSON.parse(raw) as { items: Array<Record<string, unknown>>; degraded: boolean };
  expect(response.status).toBe(200);
  expect(result.degraded).toBe(false);
  expect(result.items).toHaveLength(1);
  expect(result.items[0]).toMatchObject({
    externalId: '9788532511010',
    title: 'Harry Potter e a Pedra Filosofal',
    author: 'J. K. Rowling',
    totalPages: 223,
    source: 'brasil_api',
  });
  expect(raw).not.toContain('cover');
  expect(urls.filter(url => url.includes('openlibrary'))).toHaveLength(0);
});

it('falls through to Open Library with a fresh budget when the ISBN lookup hangs', async () => {
  const signals: AbortSignal[] = [];
  let hang: (error: Error) => void = () => {};
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    signals.push(init!.signal as AbortSignal);
    return url.includes('brasilapi')
      ? new Promise<Response>((_resolve, reject) => { hang = reject; })
      : Promise.resolve(new Response(JSON.stringify({
        docs: [{ key: '/works/OL7W', title: 'Livro', number_of_pages_median: 120 }],
      })));
  }));
  const pending = request('/api/books/search?q=9788535902778');
  await vi.waitFor(() => expect(signals).toHaveLength(1));
  hang(new DOMException('The operation was aborted.', 'AbortError'));
  const result = await (await pending).json() as { items: unknown[] };
  expect(result.items).toHaveLength(1);
  expect(signals[0]).not.toBe(signals[1]);
});

it('limits book searches per client', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ docs: [] }))));
  for (let count = 0; count < 30; count++) expect((await request('/api/books/search?q=livro')).status).toBe(200);
  expect((await request('/api/books/search?q=livro')).status).toBe(429);
});
