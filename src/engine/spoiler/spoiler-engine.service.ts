import type { ReadingClub, ReadingNote, ReactionKey } from "@shared/types/club";
import type { SpoilerPartition } from "@shared/types/spoiler";
import {
  InvalidNoteBodyError,
  InvalidPageNumberError,
} from "@shared/errors/domain-errors";
export function isNextBookVoteOpen(
  currentPage: number,
  totalPages: number,
): boolean {
  return totalPages > 0 && currentPage * 5 >= totalPages * 4;
}
export function validatePage(page: number, totalPages: number): void {
  if (
    !Number.isSafeInteger(page) ||
    !Number.isSafeInteger(totalPages) ||
    totalPages < 1 ||
    page < 0 ||
    page > totalPages
  )
    throw new InvalidPageNumberError("Página fora do livro.");
}
export function partitionByPage(
  club: ReadingClub,
  windowPages = 10,
): SpoilerPartition {
  validatePage(club.currentPage, club.book.totalPages);
  if (!Number.isSafeInteger(windowPages) || windowPages < 0)
    throw new InvalidPageNumberError("Janela inválida.");
  const unlockedNotes = club.notes.filter(
    (note) => note.page <= club.currentPage,
  );
  const lockedNotes = club.notes.filter((note) => note.page > club.currentPage);
  const nextPage = lockedNotes.reduce(
    (min, note) => Math.min(min, note.page),
    Infinity,
  );
  const nextCluster = Number.isFinite(nextPage)
    ? {
        nextPage,
        pagesUntilNext: nextPage - club.currentPage,
        notesAtNextPage: lockedNotes.filter((note) => note.page === nextPage)
          .length,
        notesWithinWindow: lockedNotes.filter(
          (note) => note.page <= nextPage + windowPages,
        ).length,
        windowPages,
      }
    : null;
  return {
    currentPage: club.currentPage,
    totalPages: club.book.totalPages,
    progressPercent: Math.floor(
      (club.currentPage * 100) / club.book.totalPages,
    ),
    pagesRemaining: club.book.totalPages - club.currentPage,
    isNextBookVoteOpen: isNextBookVoteOpen(
      club.currentPage,
      club.book.totalPages,
    ),
    unlockedNotes,
    lockedNotes,
    nextCluster,
  };
}
export function findNewlyUnlockedNoteIds(
  club: ReadingClub,
  previousPage: number,
  nextPage: number,
): string[] {
  validatePage(previousPage, club.book.totalPages);
  validatePage(nextPage, club.book.totalPages);
  if (nextPage <= previousPage) return [];
  return club.notes
    .filter((note) => note.page > previousPage && note.page <= nextPage)
    .map((note) => note.id);
}
export function updateCurrentPage(
  club: ReadingClub,
  currentPage: number,
): ReadingClub {
  validatePage(currentPage, club.book.totalPages);
  return { ...club, currentPage };
}
export function addReadingNote(
  club: ReadingClub,
  note: ReadingNote,
): ReadingClub {
  validatePage(note.page, club.book.totalPages);
  if (
    !note.body.trim() ||
    note.body.length > 2000 ||
    club.notes.some((existing) => existing.id === note.id)
  )
    throw new InvalidNoteBodyError("Nota inválida.");
  return {
    ...club,
    notes: [...club.notes, { ...note, body: note.body.trim() }],
  };
}
export function incrementNoteReaction(
  club: ReadingClub,
  noteId: string,
  reaction: ReactionKey,
): ReadingClub {
  return {
    ...club,
    notes: club.notes.map((note) =>
      note.id === noteId && note.page <= club.currentPage
        ? {
            ...note,
            reactions: {
              ...note.reactions,
              [reaction]: note.reactions[reaction] + 1,
            },
          }
        : note,
    ),
  };
}
