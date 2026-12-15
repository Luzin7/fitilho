import { useCallback, type RefObject } from "react";
import { fitilhoApi } from "@engine";
import type { PersonalBook, PersonalData } from "@features/shelf/model";
import { saveRemoteEdit } from "@features/shelf/edit-book-sync";
import { todayLocalDate, goalKey, ownerMatches, checkInNotice, type ActivityLog, type ReadingGoal } from "@features/shelf/activity";

type Options = {
  user: RefObject<string | null>;
  dataRef: RefObject<PersonalData>;
  generation: RefObject<number>;
  save: (data: PersonalData) => void;
  setBook: (id: string, change: (book: PersonalBook) => PersonalBook) => void;
  flush: (id: string) => Promise<void>;
  flushDeletions: () => Promise<void>;
  flushActivity: () => Promise<void>;
  notify: (message: string) => void;
};

export function useShelfActions({
  user, dataRef, generation, save, setBook, flush, flushDeletions, flushActivity, notify,
}: Options) {
  const saveBook = useCallback(
    (next: PersonalBook) => {
      const current = dataRef.current;
      const old = current.books.find((book) => book.id === next.id);
      const owner = user.current || old?.syncOwner;
      const removed = (old?.notes || [])
        .filter(
          (note) =>
            note.remoteId && !next.notes.some((item) => item.id === note.id),
        )
        .map((note) => note.remoteId!);
      const updated = {
        ...next,
        syncPending: true,
        ...(owner ? { syncOwner: owner } : {}),
        deletedNoteIds: [
          ...new Set([...(next.deletedNoteIds || []), ...removed]),
        ],
      };
      save({
        ...current,
        books: old
          ? current.books.map((book) => (book.id === next.id ? updated : book))
          : [...current.books, updated],
      });
      if (owner && owner === user.current) void flush(updated.id);
    },
    [save, flush],
  );
  const checkInBook = useCallback(
    async ({ id, page, body }: { id: string; page: number; body: string }) => {
      const current = dataRef.current;
      const book = current.books.find((item) => item.id === id);
      if (
        !book ||
        !Number.isInteger(page) ||
        page < 0 ||
        page > book.totalPages ||
        (body.trim() && page < 1)
      )
        return false;
      if (page === book.currentPage && !body.trim()) return true;
      const owner = user.current || book.syncOwner;
      const noteId = body.trim() ? crypto.randomUUID() : undefined;
      const timestamp = new Date().toISOString();
      const log: ActivityLog = {
        id: crypto.randomUUID(),
        bookId: id,
        localDate: todayLocalDate(),
        fromPage: book.currentPage,
        toPage: page,
        pagesDelta: page - book.currentPage,
        recordedAt: timestamp,
        syncPending: true,
        ...(owner ? { syncOwner: owner } : {}),
        ...(noteId ? { noteId } : {}),
      };
      const next: PersonalBook = {
        ...book,
        currentPage: page,
        syncPending: true,
        ...(owner ? { syncOwner: owner } : {}),
        notes: noteId
          ? [
              ...book.notes,
              {
                id: noteId,
                body: body.trim(),
                page,
                tone: null,
                quote: false,
                createdAt: timestamp,
              },
            ]
          : book.notes,
      };
      save({
        ...current,
        books: current.books.map((item) => (item.id === id ? next : item)),
        progressLogs: [...(current.progressLogs || []), log],
      });
      if (owner && owner === user.current && navigator.onLine) {
        await flush(id);
        await flushActivity();
      }
      const pending = (dataRef.current.progressLogs || []).some(
        (entry) => entry.id === log.id && entry.syncPending,
      );
      notify(checkInNotice(pending, page - book.currentPage));
      return true;
    },
    [save, flush, flushActivity, notify],
  );
  const saveGoal = useCallback(
    (goal: ReadingGoal) => {
      const current = dataRef.current;
      const owner = user.current;
      const goals = { ...current.goals };
      for (const [key, value] of Object.entries(goals)) {
        if (value.year === goal.year && ownerMatches(value, owner))
          delete goals[key];
      }
      save({
        ...current,
        goals: {
          ...goals,
          [goalKey(goal.year, owner)]: {
            ...goal,
            syncPending: true,
            ...(owner ? { syncOwner: owner } : {}),
          },
        },
      });
      void flushActivity();
      if (!navigator.onLine || !owner)
        notify("Meta guardada neste aparelho; sincronização pendente.");
    },
    [save, flushActivity, notify],
  );
  const editBook = useCallback(
    async (
      next: PersonalBook,
    ): Promise<
      | { ok: true }
      | { ok: false; status?: number; error: string; field?: "pages" | "form" }
    > => {
      const owner = user.current;
      if (
        !next.remoteId ||
        !owner ||
        next.syncOwner !== owner ||
        !navigator.onLine
      ) {
        saveBook(next);
        return { ok: true };
      }
      return saveRemoteEdit({
        next,
        patch: fitilhoApi.updateSoloWithStatus,
        update: setBook,
      });
    },
    [saveBook, setBook],
  );
  const deleteBook = useCallback(
    (id: string) => {
      const current = dataRef.current;
      const book = current.books.find((item) => item.id === id);
      if (!book) return;
      generation.current++;
      const owner = book.syncOwner || user.current;
      const deleted = book.remoteId && owner ? book.remoteId : undefined;
      save({
        ...current,
        books: current.books.filter((item) => item.id !== id),
        ...(deleted && owner
          ? {
              deletedSoloIds: [
                ...new Set([...(current.deletedSoloIds || []), deleted]),
              ],
              deletedSoloOwners: {
                ...current.deletedSoloOwners,
                [deleted]: owner,
              },
            }
          : {}),
      });
      if (deleted) void flushDeletions();
    },
    [save, flushDeletions],
  );
  return { saveBook, checkInBook, saveGoal, editBook, deleteBook };
}
