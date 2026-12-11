import { useCallback, useEffect, useRef, useState } from "react";
import { fitilhoApi } from "@engine";
import { bookPayload, mergeShelves, notePayload, patchFor, syncRemotePatch } from "./solo-sync";
import type { PersonalBook, PersonalData } from "./model";
import { saveRemoteEdit } from "./edit-book-sync";
import { todayLocalDate, goalForOwner, goalKey, ownerMatches, checkInNotice, type ActivityLog, type ReadingGoal } from "./activity";
import type { RemoteSolo } from "@engine/api/fitilho-api.client";
import { drainActivity, type ActivityQueue } from "./activity-queue";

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
  const [connected, setConnected] = useState(false);
  const [activeOwner, setActiveOwner] = useState<string | null>(null);
  const remoteBooks = useRef(new Map<string, RemoteSolo>());
  const generation = useRef(0);
  const running = useRef(new Set<string>());
  const deleting = useRef(false);
  const activityQueue = useRef<ActivityQueue>({ promise: null, again: false });
  const activityDrain = useRef<() => void>(() => {});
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
        remoteBooks.current.set(result.id, {
          id: result.id, book: bookPayload(book), currentPage: book.currentPage,
          status: book.status || "reading", rating: book.rating ?? null,
          startedAt: book.startedAt || "", updatedAt: new Date().toISOString(), notes: [],
        });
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
        for (const note of book.notes.filter(
          (item) =>
            !item.remoteId &&
            !(dataRef.current.progressLogs || []).some(
              (log) => log.syncPending && log.noteId === item.id,
            ),
        )) {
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
        if (!(await syncRemotePatch({ book, remoteId, remote: remoteBooks.current.get(remoteId), api: fitilhoApi })))
          throw new SoloSyncError();
        if (user.current !== owner) return;
        const cached = remoteBooks.current.get(remoteId);
        if (cached) remoteBooks.current.set(remoteId, { ...cached, book: bookPayload(book) });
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
  const flushActivity = useCallback(async () => {
    const owner = user.current;
    if (!owner || !navigator.onLine) return;
    async function syncLogs() {
      for (const entry of dataRef.current.progressLogs || []) {
        if (
          !entry.syncPending ||
          (entry.syncOwner && entry.syncOwner !== owner)
        )
          continue;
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
        if (!goal.syncPending || (goal.syncOwner && goal.syncOwner !== owner))
          continue;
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
  const checkSession = useCallback(
    () => setSessionVersion((value) => value + 1),
    [],
  );
  const logout = useCallback(() => {
    generation.current++;
    user.current = null;
    setConnected(false);
    setActiveOwner(null);
    remoteBooks.current.clear();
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
        setConnected(false);
        setActiveOwner(null);
        remoteBooks.current.clear();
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
      setConnected(true);
      setActiveOwner(me.id);
      remoteBooks.current = new Map(remote.map((row) => [row.id, row]));
      const activity = await fitilhoApi.soloActivity(
        Number(todayLocalDate().slice(0, 4)),
      );
      if (!live || generation.current !== epoch) return;
      const local = dataRef.current;
      const books = mergeShelves({
        local: local.books,
        remote,
        owner: me.id,
        deletedSoloIds: local.deletedSoloIds,
      });
      const ids = new Set((local.progressLogs || []).filter((log) => ownerMatches(log, me.id)).map((log) => log.id));
      const remoteLogs: ActivityLog[] = (activity?.progressLogs || [])
        .filter((log) => !ids.has(log.id))
        .map((log) => ({
          ...log,
          bookId:
            books.find((book) => book.remoteId === log.soloReadingId)?.id ||
            null,
          remoteSoloId: log.soloReadingId || undefined,
          syncOwner: me.id,
        }));
      const localGoal = activity ? goalForOwner(local.goals || {}, activity.year, me.id) : undefined;
      const remoteGoal = activity?.goal;
      const goal = localGoal?.syncPending
        ? localGoal
        : remoteGoal && localGoal && localGoal.updatedAt >= remoteGoal.updatedAt
          ? localGoal
          : remoteGoal
            ? { ...remoteGoal, syncOwner: me.id }
            : undefined;
      const goals = { ...local.goals };
      if (localGoal) {
        for (const [key, value] of Object.entries(goals)) {
          if (value === localGoal) delete goals[key];
        }
      }
      save({
        ...local,
        books,
        progressLogs: [...(local.progressLogs || []).map((log) => log.syncOwner ? log : { ...log, syncOwner: me.id }), ...remoteLogs],
        goals: goal ? { ...goals, [goalKey(goal.year, me.id)]: { ...goal, syncOwner: me.id } } : goals,
      });
      void flushDeletions();
      for (const book of books.filter(
        (item) => item.syncPending && item.syncOwner === me.id,
      ))
        await flush(book.id);
      await flushActivity();
    })();
    return () => {
      live = false;
    };
  }, [sessionVersion, save, flush, flushDeletions, flushActivity, notify]);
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
      const pending = (dataRef.current.progressLogs || []).some((entry) => entry.id === log.id && entry.syncPending);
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
        if (value.year === goal.year && ownerMatches(value, owner)) delete goals[key];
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
      if (!navigator.onLine || !owner) notify("Meta guardada neste aparelho; sincronização pendente.");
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
  return {
    data,
    save,
    saveBook,
    editBook,
    deleteBook,
    checkSession,
    logout,
    connected,
    activeOwner,
    checkInBook,
    saveGoal,
  };
}
