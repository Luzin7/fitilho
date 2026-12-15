import { afterEach, expect, it, vi } from 'vitest';
import { searchBooks } from './book-search.service';

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

it('filters zero-page books and strips external cover data', async () => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ docs: [
    { key: '/works/one', title: 'One', number_of_pages_median: 0 },
    { key: '/works/two', title: 'Two', number_of_pages_median: 10, cover: 'https://example.test/cover' },
  ] }))));
  const result = await searchBooks('test');
  expect(result.degraded).toBe(false);
  expect(result.items).toHaveLength(1);
  expect(JSON.stringify(result)).not.toContain('cover');
});

it('marks a failed upstream search as degraded', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.stubGlobal('fetch', vi.fn(async () => new Response(null, { status: 503 })));
  expect(await searchBooks('test')).toEqual({ items: [], degraded: true });
});
