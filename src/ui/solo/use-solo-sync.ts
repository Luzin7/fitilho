import { useCallback, useEffect, useRef, useState } from "react";
import { fitilhoApi } from "@engine";
import { bookPayload, mergeShelves, notePayload, patchFor } from "./solo-sync";
import type { PersonalBook, PersonalData } from "./model";
import { saveRemoteEdit } from "./edit-book-sync";

class SoloSyncError extends Error {}
const storageKey = "fitilho.personal.v1";
export function useSoloSync(
  initial: PersonalData,
  notify: (message: string) => void,
) {
  const [data, setData] = useState(initial);
  const dataRef = useRef(initial);
  const user = useRef<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState(0);
  const generation = useRef(0);
  const running = useRef(new Set<string>());
  const deleting = useRef(false);
  const save = useCallback(
    (next: PersonalData) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
        dataRef.current = next;
        setData(next);
      } catch {
        notify("Não foi possível salvar neste navegador.");
      }
    },
    [notify],
  );
  const setBook = useCallback(
    (id: string, change: (book: PersonalBook) => PersonalBook) => {
      const current = dataRef.current;
      save({
        ...current,
        books: current.books.map((book) =>
          book.id === id ? change(book) : book,
        ),
      });
    },
    [save],
  );
  const flushDeletions = useCallback(async () => {
    const owner = user.current;
    if (!owner || !navigator.onLine || deleting.current) return;
    deleting.current = true;
    try {
      while (user.current === owner) {
        const id = (dataRef.current.deletedSoloIds || []).find(
          (value) =>
            !dataRef.current.deletedSoloOwners?.[value] ||
            dataRef.current.deletedSoloOwners[value] === owner,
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
      async function ensureRemote(book: PersonalBook): Promise<string | null> {
        if (book.remoteId) return book.remoteId;
        const result = await fitilhoApi.createSolo({
          book: bookPayload(book),
          ...patchFor(book),
        });
        if (!result) throw new SoloSyncError();
        if (!dataRef.current.books.some((item) => item.id === id)) {
          queueDeletion(result.id, owner!);
          return null;
        }
        setBook(id, (item) => ({
          ...item,
          remoteId: result.id,
          syncOwner: owner!,
        }));
        return result.id;
      }
      async function uploadNotes(book: PersonalBook, remoteId: string) {
        for (const note of book.notes.filter((item) => !item.remoteId)) {
          if (user.current !== owner) return false;
          const result = await fitilhoApi.soloNote(remoteId, notePayload(note));
          if (!result?.id) throw new SoloSyncError();
          setBook(id, (item) => ({
            ...item,
            notes: item.notes.map((value) =>
              value.id === note.id ? { ...value, remoteId: result.id } : value,
            ),
            deletedNoteIds: item.notes.some((value) => value.id === note.id)
              ? item.deletedNoteIds
              : [...(item.deletedNoteIds || []), result.id],
          }));
        }
        return true;
      }
      async function removeNotes(book: PersonalBook, remoteId: string) {
        for (const noteId of book.deletedNoteIds || []) {
          if (user.current !== owner) return false;
          if (!(await fitilhoApi.deleteSoloNote(remoteId, noteId)))
            throw new SoloSyncError();
          setBook(id, (item) => ({
            ...item,
            deletedNoteIds: (item.deletedNoteIds || []).filter(
              (value) => value !== noteId,
            ),
          }));
        }
        return true;
      }
      async function syncBook() {
        const initial = dataRef.current.books.find((item) => item.id === id);
        if (!initial || !initial.syncPending || initial.syncOwner !== owner)
          return;
        const remoteId = await ensureRemote(initial);
        if (!remoteId || user.current !== owner) return;
        const book = dataRef.current.books.find((item) => item.id === id);
        if (!book) return;
        const snapshot = JSON.stringify(patchFor(book));
        if (!(await fitilhoApi.updateSolo(remoteId, patchFor(book))))
          throw new SoloSyncError();
        if (
          !(await uploadNotes(book, remoteId)) ||
          !(await removeNotes(book, remoteId))
        )
          return;
        setBook(id, (item) => ({
          ...item,
          syncPending:
            JSON.stringify(patchFor(item)) !== snapshot ||
            item.notes.some((note) => !note.remoteId) ||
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
  const checkSession = useCallback(
    () => setSessionVersion((value) => value + 1),
    [],
  );
  const logout = useCallback(() => {
    generation.current++;
    user.current = null;
  }, []);
  useEffect(() => {
    if (!import.meta.env.VITE_API_BASE_URL || !navigator.onLine) return;
    let live = true;
    const epoch = ++generation.current;
    void (async () => {
      const me = await fitilhoApi.me();
      if (!live || generation.current !== epoch) return;
      if (!me) {
        user.current = null;
        return;
      }
      const remote = await fitilhoApi.solo();
      if (!live || generation.current !== epoch) return;
      if (!remote) {
        notify(
          "Não foi possível atualizar a estante online. Seus dados locais foram mantidos.",
        );
        return;
      }
      user.current = me.id;
      const books = mergeShelves({
        local: dataRef.current.books,
        remote,
        owner: me.id,
        deletedSoloIds: dataRef.current.deletedSoloIds,
      });
      save({ ...dataRef.current, books });
      void flushDeletions();
      for (const book of books)
        if (book.syncPending && book.syncOwner === me.id) void flush(book.id);
    })();
    return () => {
      live = false;
    };
  }, [sessionVersion, save, flush, flushDeletions, notify]);
  useEffect(() => {
    const online = () => checkSession();
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [checkSession]);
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
  return { data, save, saveBook, editBook, deleteBook, checkSession, logout };
}
