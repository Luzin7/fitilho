type CursorItem = { id: string };

function cursorFor(id: string): string {
  return `book:${encodeURIComponent(id)}`;
}

export function validShelfCursor<T extends CursorItem>(items: T[], cursor: string | null): boolean {
  if (cursor === null) return true;
  const index = items.findIndex((item) => cursorFor(item.id) === cursor);
  return index >= 0 && index < items.length - 1;
}

export function resolveCursorHistory<T extends CursorItem>(items: T[], history: (string | null)[]): (string | null)[] {
  for (let index = history.length - 1; index >= 0; index--) {
    if (validShelfCursor(items, history[index])) return history.slice(0, index + 1);
  }
  return [null];
}

export function paginateShelf<T extends CursorItem>(items: T[], afterCursor: string | null, limit: number) {
  const index = afterCursor === null ? -1 : items.findIndex((item) => cursorFor(item.id) === afterCursor);
  const start = index >= 0 && index < items.length - 1 ? index + 1 : 0;
  const page = items.slice(start, start + Math.max(1, limit));
  const hasNext = start + page.length < items.length;
  const last = page.at(-1);
  return {
    items: page,
    nextCursor: hasNext && last ? cursorFor(last.id) : null,
    hasNext,
    hasPrev: start > 0,
  };
}
