import { todayLocalDate } from "@features/shelf/activity";
import type { PersonalBook, ReadingStatus } from "@features/shelf/model";

export function bookWithStatus(book: PersonalBook, status: ReadingStatus): PersonalBook {
  const today = todayLocalDate();
  return {
    ...book,
    status,
    startedAt:
      book.startedAt ||
      (status === "reading" || status === "finished" ? today : undefined),
    finishedAt: status === "finished" ? book.finishedAt || today : null,
    currentPage: status === "finished" ? book.totalPages : book.currentPage,
  };
}
