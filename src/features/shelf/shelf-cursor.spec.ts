import { describe, expect, it } from "vitest";
import { paginateShelf, resolveCursorHistory } from "@features/shelf/shelf-cursor";

const books = Array.from({ length: 26 }, (_, index) => ({ id: `livro-${index}` }));

describe("paginação por cursor", () => {
  it.each([8, 12])("navega em lotes de %i e recupera o cursor anterior", (limit) => {
    const first = paginateShelf(books, null, limit);
    expect(first.items).toEqual(books.slice(0, limit));
    expect(first.hasPrev).toBe(false);
    expect(first.hasNext).toBe(true);
    expect(first.nextCursor).not.toBeNull();
    const second = paginateShelf(books, first.nextCursor, limit);
    expect(second.items).toEqual(books.slice(limit, limit * 2));
    expect(second.hasPrev).toBe(true);
    expect(paginateShelf(books, null, limit).items).toEqual(first.items);
  });
  it("recua ao cursor válido anterior quando a âncora é removida", () => {
    const first = paginateShelf(books, null, 8);
    const second = paginateShelf(books, first.nextCursor, 8);
    const remaining = books.filter((book) => book.id !== "livro-15");
    const history = resolveCursorHistory(remaining, [null, first.nextCursor, second.nextCursor]);
    expect(history).toEqual([null, first.nextCursor]);
    const recovered = paginateShelf(remaining, history.at(-1)!, 8);
    expect(recovered.items).toEqual(remaining.slice(8, 16));
    expect(new Set(recovered.items.map((book) => book.id)).size).toBe(recovered.items.length);
    expect(recovered.items.length).toBeGreaterThan(0);
  });
  it("retorna à primeira página se a única âncora desaparecer", () => {
    const first = paginateShelf(books, null, 8);
    const remaining = books.filter((book) => book.id !== "livro-7");
    expect(resolveCursorHistory(remaining, [null, first.nextCursor])).toEqual([null]);
    expect(paginateShelf(remaining, first.nextCursor, 8).items).toEqual(remaining.slice(0, 8));
  });
});
