import { afterEach, expect, it, vi } from "vitest";
import { searchBooks } from "./book-search.service";
import { BookSearchUnavailableError } from "./errors/book-search-unavailable.error";
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.useRealTimers();
});
it("filters zero page results, ignores cover URLs and requests page counts", async () => {
  const urls: string[] = [];
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string) => {
      urls.push(url);
      return new Response(
        JSON.stringify({
          docs: [
            { key: "/works/OL1W", title: "Zero", number_of_pages_median: 0 },
            {
              key: "/works/OL2W",
              title: "Livro",
              author_name: ["Ana"],
              number_of_pages_median: 100,
              cover_i: 123,
            },
          ],
        }),
      );
    }),
  );
  const books = await searchBooks("Livro");
  expect(books).toHaveLength(1);
  expect(books[0].totalPages).toBe(100);
  expect(JSON.stringify(books)).not.toContain("cover");
  expect(urls[0]).toContain(
    "fields=key,title,author_name,first_publish_year,number_of_pages_median,isbn,publisher",
  );
});
it("fills missing pages from Open Library editions", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal(
    "fetch",
    vi.fn(
      async (url: string) =>
        new Response(
          JSON.stringify(
            url.includes("/editions.json")
              ? { entries: [{ number_of_pages: 230 }] }
              : { docs: [{ key: "/works/OL3W", title: "Livro" }] },
          ),
        ),
    ),
  );
  expect((await searchBooks("Livro"))[0].totalPages).toBe(230);
});
it("rejects when the search service is unreachable", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "");
  const cause = new Error("offline");
  vi.stubGlobal("fetch", vi.fn().mockRejectedValue(cause));
  const error = await searchBooks("Livro").catch((item) => item);
  expect(error).toBeInstanceOf(BookSearchUnavailableError);
  expect(error.cause).toBe(cause);
});
it("rejects when an ISBN lookup is aborted", async () => {
  vi.useFakeTimers();
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal(
    "fetch",
    vi.fn(
      (_url: string, init?: RequestInit) =>
        new Promise<Response>((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () =>
            reject(
              new DOMException("The operation was aborted.", "AbortError"),
            ),
          );
        }),
    ),
  );
  const pending = expect(searchBooks("9788535902778")).rejects.toBeInstanceOf(
    BookSearchUnavailableError,
  );
  await vi.advanceTimersByTimeAsync(8000);
  await pending;
});
it("rejects when the search service answers with a server error", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "");
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("", { status: 503 })),
  );
  await expect(searchBooks("Livro")).rejects.toBeInstanceOf(
    BookSearchUnavailableError,
  );
});
it("rejects a degraded search without items and keeps degraded items", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example");
  vi.stubGlobal(
    "fetch",
    vi
      .fn()
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ items: [], degraded: true })),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            items: [
              {
                externalId: "/works/OL1W",
                title: "Livro",
                author: "Ana",
                totalPages: 100,
              },
            ],
            degraded: true,
          }),
        ),
      ),
  );
  await expect(searchBooks("Livro")).rejects.toBeInstanceOf(
    BookSearchUnavailableError,
  );
  expect(await searchBooks("Livro")).toHaveLength(1);
});
