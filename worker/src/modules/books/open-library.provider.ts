import { BookSearchUnavailableError } from './books.errors';

const OPEN_LIBRARY_SEARCH_URL = 'https://openlibrary.org/search.json?q=';
const OPEN_LIBRARY_SEARCH_FIELDS = '&limit=10&fields=key,title,author_name,first_publish_year,number_of_pages_median,isbn,publisher';

export async function openLibraryBooks(query: string) {
    const response = await fetch(
      `${OPEN_LIBRARY_SEARCH_URL}${encodeURIComponent(query)}${OPEN_LIBRARY_SEARCH_FIELDS}`,
      { signal: AbortSignal.timeout(4000) },
    );
    if (!response.ok) throw new BookSearchUnavailableError();
    const data = await response.json() as { docs?: Record<string, unknown>[] };
    const docs = Array.isArray(data.docs) ? data.docs : [];
    const items = docs
      .filter(item => item.number_of_pages_median !== 0 && typeof item.title === 'string' && typeof item.key === 'string')
      .map(item => ({
        externalId: item.key,
        title: item.title,
        author: Array.isArray(item.author_name) ? item.author_name[0] || 'Autoria desconhecida' : 'Autoria desconhecida',
        totalPages: typeof item.number_of_pages_median === 'number' && item.number_of_pages_median > 0
          ? item.number_of_pages_median
          : null,
        year: item.first_publish_year || null,
        isbn: Array.isArray(item.isbn) ? item.isbn[0] : null,
        publisher: Array.isArray(item.publisher) ? item.publisher[0] : null,
        source: 'open_library',
      }));
  return items;
}
