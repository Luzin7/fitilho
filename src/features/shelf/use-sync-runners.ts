import { createBookSyncActions } from "@features/shelf/solo-sync-actions";
import { useActivitySync } from "@features/shelf/use-activity-sync";
import { useCallback, type RefObject, type Dispatch, type SetStateAction } from "react";
import { fitilhoApi } from "@engine";
import type { RemoteSolo } from "@lib/api/index";
import { SoloSyncError } from "@shared/errors/domain-errors";
import type { PersonalBook, PersonalData } from "@features/shelf/model";
import { bookPayload, patchFor, syncRemotePatch } from "@features/shelf/solo-sync";
import { type ActivityQueue } from "@features/shelf/activity-queue";

type SyncRunnersOptions = {
  user: RefObject<string | null>;
  dataRef: RefObject<PersonalData>;
  remoteBooks: RefObject<Map<string, RemoteSolo>>;
  generation: RefObject<number>;
  running: RefObject<Set<string>>;
  deleting: RefObject<boolean>;
  activityQueue: RefObject<ActivityQueue>;
  activityDrain: RefObject<() => void>;
  setSessionVersion: Dispatch<SetStateAction<number>>;
  save: (data: PersonalData) => void;
  setBook: (id: string, change: (book: PersonalBook) => PersonalBook) => void;
  notify: (message: string) => void;
};

export function useSyncRunners({
  user, dataRef, remoteBooks, generation, running, deleting,
  activityQueue, activityDrain, setSessionVersion, save, setBook, notify,
}: SyncRunnersOptions) {
  const flushDeletions = useCallback(async () => {
    const owner = user.current;
    if (!owner || !navigator.onLine || deleting.current) return;
    deleting.current = true;
    try {
      while (user.current === owner) {
        const id = (dataRef.current.deletedSoloIds || []).find(
          (value) => dataRef.current.deletedSoloOwners?.[value] === owner,
        );
        if (!id) return;
        if (!(await fitilhoApi.deleteSolo(id))) {
          notify(
            "Exclusão guardada neste navegador; será sincronizada quando possível.",
          );
          return;
        }
        generation.current++;
        setSessionVersion((value) => value + 1);
        const current = dataRef.current;
        const owners = { ...current.deletedSoloOwners };
        delete owners[id];
        save({
          ...current,
          deletedSoloIds: (current.deletedSoloIds || []).filter(
            (value) => value !== id,
          ),
          deletedSoloOwners: owners,
        });
      }
    } finally {
      deleting.current = false;
    }
  }, [notify, save]);
  const queueDeletion = useCallback(
    (remoteId: string, owner: string) => {
      const current = dataRef.current;
      save({
        ...current,
        deletedSoloIds: [
          ...new Set([...(current.deletedSoloIds || []), remoteId]),
        ],
        deletedSoloOwners: { ...current.deletedSoloOwners, [remoteId]: owner },
      });
      void flushDeletions();
    },
    [save, flushDeletions],
  );
  const flush = useCallback(
    async (id: string) => {
      const owner = user.current;
      if (!owner || !navigator.onLine || running.current.has(id)) return;
      running.current.add(id);
      let completed = false;
      const { ensureRemote, uploadNotes, removeNotes } = createBookSyncActions({
        owner, id, user, dataRef, remoteBooks, queueDeletion, setBook,
      });
      async function syncBook() {
        const initial = dataRef.current.books.find((item) => item.id === id);
        if (!initial || !initial.syncPending || initial.syncOwner !== owner)
          return;
        const remoteId = await ensureRemote(initial);
        if (!remoteId || user.current !== owner) return;
        const book = dataRef.current.books.find((item) => item.id === id);
        if (!book) return;
        const snapshot = JSON.stringify(patchFor(book));
        if (
          !(await syncRemotePatch({
            book,
            remoteId,
            remote: remoteBooks.current.get(remoteId),
            api: fitilhoApi,
          }))
        )
          throw new SoloSyncError();
        if (user.current !== owner) return;
        const cached = remoteBooks.current.get(remoteId);
        if (cached)
          remoteBooks.current.set(remoteId, {
            ...cached,
            book: bookPayload(book),
          });
        if (
          !(await uploadNotes(book, remoteId)) ||
          !(await removeNotes(book, remoteId))
        )
          return;
        setBook(id, (item) => ({
          ...item,
          syncPending:
            JSON.stringify(patchFor(item)) !== snapshot ||
            item.notes.some(
              (note) =>
                !note.remoteId &&
                !(dataRef.current.progressLogs || []).some(
                  (log) => log.syncPending && log.noteId === note.id,
                ),
            ) ||
            Boolean(item.deletedNoteIds?.length),
        }));
        completed = true;
      }
      try {
        await syncBook();
      } catch {
        notify(
          "Alterações salvas neste navegador; a sincronização será retomada quando possível.",
        );
      } finally {
        running.current.delete(id);
        if (completed) queueMicrotask(() => activityDrain.current());
        if (
          completed &&
          dataRef.current.books.some(
            (book) =>
              book.id === id &&
              book.syncPending &&
              book.syncOwner === user.current,
          )
        )
          queueMicrotask(() => void flush(id));
      }
    },
    [notify, setBook, queueDeletion],
  );
  const flushActivity = useActivitySync({
    user, dataRef, activityQueue, activityDrain, save, notify,
  });
  return { flushDeletions, flush, flushActivity };
}
