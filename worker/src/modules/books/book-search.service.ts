import { isbnBook } from './brasil-api.provider';
import { openLibraryBooks } from './open-library.provider';

export async function searchBooks(query: string) {
  const degraded = false;
  const isbn = query.replace(/[\s-]/g, '');
  try {
    if (/^(?:\d{13}|\d{9}[\dXx])$/.test(isbn)) {
      const book = await isbnBook(isbn);
      if (book) return { items: [book], degraded };
    }
    const items = await openLibraryBooks(query);
    return { items, degraded };
  } catch (error) {
    console.error('open library search failed', { caller: 'books', inputClass: 'query', error: error instanceof Error ? error.name : 'unknown' });
    return { items: [], degraded: true };
  }
}
