import { useCallback, type RefObject } from "react";
import { fitilhoApi } from "@engine";
import type { PersonalData } from "@features/shelf/model";
import { drainActivity, type ActivityQueue } from "@features/shelf/activity-queue";

type ActivitySyncOptions = {
  user: RefObject<string | null>;
  dataRef: RefObject<PersonalData>;
  activityQueue: RefObject<ActivityQueue>;
  activityDrain: RefObject<() => void>;
  save: (data: PersonalData) => void;
  notify: (message: string) => void;
};

export function useActivitySync({
  user, dataRef, activityQueue, activityDrain, save, notify,
}: ActivitySyncOptions) {
  const flushActivity = useCallback(async () => {
    const owner = user.current;
    if (!owner || !navigator.onLine) return;
    async function syncLogs() {
      for (const entry of dataRef.current.progressLogs || []) {
        if (!entry.syncPending || entry.syncOwner !== owner) continue;
        const book = dataRef.current.books.find(
          (item) => item.id === entry.bookId,
        );
        if (!book?.remoteId || book.syncPending || user.current !== owner)
          continue;
        const note = book.notes.find((item) => item.id === entry.noteId);
        const result = await fitilhoApi.checkInSolo(book.remoteId, {
          clientEventId: entry.id,
          fromPage: entry.fromPage,
          toPage: entry.toPage,
          localDate: entry.localDate,
          recordedAt: entry.recordedAt,
          syncCurrentPage: false,
          ...(note
            ? { note: { id: note.id, body: note.body, quote: note.quote } }
            : {}),
        });
        if (!result || user.current !== owner) {
          notify("Avanço guardado neste aparelho; sincronização pendente.");
          return false;
        }
        const current = dataRef.current;
        save({
          ...current,
          progressLogs: (current.progressLogs || []).map((log) =>
            log.id === entry.id
              ? {
                  ...log,
                  syncPending: false,
                  syncOwner: owner!,
                  remoteSoloId: book.remoteId,
                }
              : log,
          ),
          books: current.books.map((item) =>
            item.id !== book.id
              ? item
              : {
                  ...item,
                  notes: item.notes.map((value) =>
                    value.id === entry.noteId && result.note
                      ? { ...value, remoteId: result.note.id }
                      : value,
                  ),
                },
          ),
        });
      }
      return true;
    }
    async function syncGoals() {
      for (const [key, goal] of Object.entries(dataRef.current.goals || {})) {
        if (!goal.syncPending || goal.syncOwner !== owner) continue;
        const result = await fitilhoApi.saveGoal(goal.year, {
          targetBooks: goal.targetBooks,
          targetPages: goal.targetPages,
        });
        if (!result || user.current !== owner) {
          notify("Meta guardada neste aparelho; sincronização pendente.");
          return;
        }
        const current = dataRef.current;
        const latest = current.goals?.[key];
        if (latest?.updatedAt !== goal.updatedAt) continue;
        save({
          ...current,
          goals: {
            ...current.goals,
            [key]: {
              ...goal,
              syncOwner: owner!,
              syncPending: false,
            },
          },
        });
      }
    }
    await drainActivity(activityQueue.current, async () => {
      if (!(await syncLogs())) return;
      await syncGoals();
    });
  }, [save, notify]);
  activityDrain.current = () => void flushActivity();
  return flushActivity;
}
