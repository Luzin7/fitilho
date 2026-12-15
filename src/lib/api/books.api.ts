import type { BookSearchResult } from "@shared/types/club";
import { httpResponse, requireSuccess, request } from "@lib/api/http-client";

export const booksApi = {
  search: (query: string) =>
    request<{ items: BookSearchResult[] }>(
      `/api/books/search?q=${encodeURIComponent(query)}`,
    )
};

export async function searchBooksProxy(query: string, signal: AbortSignal): Promise<Record<string, unknown>> {
  const response = await httpResponse(`/api/books/search?q=${encodeURIComponent(query)}`, { signal });
  await requireSuccess(response);
  return await response.json() as Record<string, unknown>;
}
