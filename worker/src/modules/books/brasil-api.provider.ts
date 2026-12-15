const BRASIL_API_BOOK_URL = 'https://brasilapi.com.br/api/isbn/v1/';

export async function isbnBook(isbn: string): Promise<Record<string, unknown> | null> {
  try {
    const response = await fetch(`${BRASIL_API_BOOK_URL}${encodeURIComponent(isbn)}`, { signal: AbortSignal.timeout(4000) });
    if (!response.ok) {
      console.error('brasil api search failed', { caller: 'books', inputClass: 'isbn', status: response.status });
      return null;
    }
    const item = await response.json() as Record<string, unknown>;
    if (!item.title || item.page_count === 0) return null;
    return {
      externalId: String(item.isbn || isbn),
      title: item.title,
      author: Array.isArray(item.authors) ? item.authors[0] || 'Autoria desconhecida' : 'Autoria desconhecida',
      totalPages: typeof item.page_count === 'number' && item.page_count > 0 ? item.page_count : null,
      year: item.year || null,
      isbn: item.isbn || null,
      publisher: item.publisher || null,
      source: 'brasil_api',
    };
  } catch (error) {
    console.error('brasil api search failed', { caller: 'books', inputClass: 'isbn', error: error instanceof Error ? error.name : 'unknown' });
    return null;
  }
}
