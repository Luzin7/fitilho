import type { BookSearchResult } from "@shared/types/club";
import { BookSearchUnavailableError } from "@engine/books/errors/book-search-unavailable.error";

type Data = Record<string, unknown>;
function record(value: unknown): Data {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Data)
    : {};
}
function firstString(value: unknown): string | null {
  return Array.isArray(value) && typeof value[0] === "string" ? value[0] : null;
}
function positive(value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value > 0
    ? value
    : null;
}
async function json(url: string, signal: AbortSignal): Promise<Data> {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new BookSearchUnavailableError("Busca indisponível.");
  return record(await response.json());
}
function fromOpenLibrary(value: unknown): BookSearchResult | null {
  const item = record(value);
  const title = typeof item.title === "string" ? item.title.trim() : "";
  const id = typeof item.key === "string" ? item.key : "";
  if (!title || !id || item.number_of_pages_median === 0) return null;
  return {
    externalId: id,
    title,
    author: firstString(item.author_name) || "Autoria desconhecida",
    totalPages: positive(item.number_of_pages_median),
    year: positive(item.first_publish_year),
    isbn: firstString(item.isbn),
    publisher: firstString(item.publisher),
    source: "open_library",
  };
}
function fromBrasil(value: Data): BookSearchResult | null {
  const title = typeof value.title === "string" ? value.title.trim() : "";
  if (!title || value.page_count === 0) return null;
  return {
    externalId: String(value.isbn || ""),
    title,
    author: firstString(value.authors) || "Autoria desconhecida",
    totalPages: positive(value.page_count),
    year: positive(value.year),
    isbn: typeof value.isbn === "string" ? value.isbn : null,
    publisher: typeof value.publisher === "string" ? value.publisher : null,
    source: "brasil_api",
  };
}
async function enrichEdition(
  book: BookSearchResult,
  signal: AbortSignal,
): Promise<BookSearchResult> {
  if (book.totalPages || !/^\/works\/OL\d+W$/.test(book.externalId))
    return book;
  try {
    const data = await json(
      `https://openlibrary.org${book.externalId}/editions.json?limit=10`,
      signal,
    );
    const entries = Array.isArray(data.entries) ? data.entries.map(record) : [];
    const edition = entries.find((entry) => positive(entry.number_of_pages));
    if (!edition) return book;
    return { ...book, totalPages: positive(edition.number_of_pages) };
  } catch {
    return book;
  }
}
async function directSearch(
  query: string,
  signal: AbortSignal,
): Promise<BookSearchResult[]> {
  const isbn = query.replace(/[\s-]/g, "");
  if (/^(?:\d{13}|\d{9}[\dXx])$/.test(isbn)) {
    try {
      const book = fromBrasil(
        await json(
          `https://brasilapi.com.br/api/isbn/v1/${encodeURIComponent(isbn)}`,
          signal,
        ),
      );
      if (book) return [book];
    } catch (error) {
      if (signal.aborted) throw error;
    }
  }
  const response = await json(
    `https://openlibrary.org/search.json?q=${encodeURIComponent(query)}&limit=10&fields=key,title,author_name,first_publish_year,number_of_pages_median,isbn,publisher`,
    signal,
  );
  const books = (Array.isArray(response.docs) ? response.docs : [])
    .map(fromOpenLibrary)
    .filter((item): item is BookSearchResult => item !== null);
  return Promise.all(books.map((book) => enrichEdition(book, signal)));
}
export async function searchBooks(query: string): Promise<BookSearchResult[]> {
  const normalized = query.trim();
  if (normalized.length < 2 || normalized.length > 100) return [];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const base = import.meta.env.VITE_API_BASE_URL;
    if (!base) return await directSearch(normalized, controller.signal);
    const data = await json(
      `${base.replace(/\/$/, "")}/api/books/search?q=${encodeURIComponent(normalized)}`,
      controller.signal,
    );
    const items = (Array.isArray(data.items) ? data.items : [])
      .map((item) => record(item))
      .filter((item) => item.totalPages !== 0)
      .map((item) => ({
        externalId: String(item.externalId || ""),
        title: String(item.title || ""),
        author: String(item.author || ""),
        totalPages: positive(item.totalPages),
        year: positive(item.year),
        isbn: typeof item.isbn === "string" ? item.isbn : null,
        publisher: typeof item.publisher === "string" ? item.publisher : null,
        source:
          item.source === "brasil_api"
            ? ("brasil_api" as const)
            : ("open_library" as const),
      }))
      .filter((item) => item.title && item.externalId);
    if (data.degraded === true && !items.length)
      throw new BookSearchUnavailableError("Busca indisponível.");
    return items;
  } catch (error) {
    if (error instanceof BookSearchUnavailableError) throw error;
    throw new BookSearchUnavailableError("Busca indisponível.", {
      cause: error,
    });
  } finally {
    clearTimeout(timer);
  }
}
