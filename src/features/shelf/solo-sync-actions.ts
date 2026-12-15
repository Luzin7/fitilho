import type { RefObject } from "react";
import { fitilhoApi } from "@engine";
import type { RemoteSolo } from "@lib/api/index";
import { SoloSyncError } from "@shared/errors/domain-errors";
import type { PersonalBook, PersonalData } from "@features/shelf/model";
import { bookPayload, notePayload, patchFor } from "@features/shelf/solo-sync";

type Options = {
  owner: string;
  id: string;
  user: RefObject<string | null>;
  dataRef: RefObject<PersonalData>;
  remoteBooks: RefObject<Map<string, RemoteSolo>>;
  queueDeletion: (remoteId: string, owner: string) => void;
  setBook: (id: string, change: (book: PersonalBook) => PersonalBook) => void;
};

export function createBookSyncActions({
  owner, id, user, dataRef, remoteBooks, queueDeletion, setBook,
}: Options) {
  async function ensureRemote(book: PersonalBook): Promise<string | null> {
    if (book.remoteId) return book.remoteId;
    const result = await fitilhoApi.createSolo({
      book: bookPayload(book),
      ...patchFor(book),
    });
    if (!result) throw new SoloSyncError();
    if (user.current !== owner) return null;
    remoteBooks.current.set(result.id, {
      id: result.id,
      book: bookPayload(book),
      currentPage: book.currentPage,
      status: book.status || "reading",
      rating: book.rating ?? null,
      startedAt: book.startedAt || "",
      updatedAt: new Date().toISOString(),
      notes: [],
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
  return { ensureRemote, uploadNotes, removeNotes };
}
