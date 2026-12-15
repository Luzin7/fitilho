import type { NoteTone } from "@shared/types/club";
import type { RemoteSolo, SoloPatch } from "@lib/api/index";
import type { PersonalBook, PersonalNote, PersonalData, Tone } from "@features/shelf/model";

const tonePairs: Array<[Tone, NoteTone]> = [
  ["Trecho", "trecho"],
  ["Reflexão", "reflexao"],
  ["Virada", "virada"],
  ["Sorriso", "sorriso"],
  ["Tocou fundo", "tocou_fundo"],
];
export function remoteTone(tone: Tone | null): NoteTone | undefined {
  return tonePairs.find((item) => item[0] === tone)?.[1];
}
export function notePayload(note: PersonalNote) {
  const tone = remoteTone(note.tone);
  return {
    page: note.page,
    body: note.body,
    ...(tone ? { tone } : {}),
    quote: note.quote,
  };
}
export function bookKey(book: Pick<PersonalBook, "title" | "author">): string {
  return JSON.stringify(
    [book.title, book.author].map((value) =>
      value.trim().normalize("NFKC").toLocaleLowerCase("pt-BR"),
    ),
  );
}
export function mapRemote(row: RemoteSolo): PersonalBook {
  return {
    id: row.id,
    remoteId: row.id,
    title: row.book.title,
    author: row.book.author,
    editionLabel: row.book.editionLabel || undefined,
    totalPages: row.book.totalPages,
    theme: row.book.coverTheme,
    currentPage: row.currentPage,
    status: row.status,
    rating: row.rating as PersonalBook["rating"],
    startedAt: row.startedAt,
    finishedAt: row.finishedAt ?? null,
    createdAt: row.startedAt || row.updatedAt,
    notes: row.notes.map((note) => ({
      id: note.id,
      remoteId: note.id,
      page: note.page,
      body: note.body,
      tone: tonePairs.find((item) => item[1] === note.tone)?.[0] || null,
      quote: Boolean(note.quote),
      createdAt: note.createdAt,
    })),
  };
}
export function missingLocalBooks(
  local: PersonalBook[],
  remote: RemoteSolo[],
): PersonalBook[] {
  const keys = new Set(remote.map((row) => bookKey(row.book)));
  return local.filter((book) => {
    const key = bookKey(book);
    if (keys.has(key)) return false;
    keys.add(key);
    return true;
  });
}
export function patchFor(book: PersonalBook): SoloPatch {
  return {
    book: bookPayload(book),
    currentPage: book.currentPage,
    status: book.status || "reading",
    rating: book.rating ?? null,
    ...(book.startedAt ? { startedAt: book.startedAt } : {}),
    finishedAt: book.finishedAt ?? null,
  };
}
export function bookPayload(book: PersonalBook) {
  return {
    title: book.title,
    author: book.author,
    totalPages: book.totalPages,
    editionLabel: book.editionLabel || "",
    coverTheme: book.theme,
  };
}
export function patchForRemote(
  book: PersonalBook,
  remote: RemoteSolo,
): SoloPatch {
  const patch = patchFor(book);
  const localBook = bookPayload(book);
  const remoteBook = remote.book;
  if (
    localBook.title !== remoteBook.title ||
    localBook.author !== remoteBook.author ||
    localBook.totalPages !== remoteBook.totalPages ||
    localBook.coverTheme !== remoteBook.coverTheme ||
    localBook.editionLabel !== (remoteBook.editionLabel || "")
  )
    return patch;
  const { book: _book, ...progress } = patch;
  return progress;
}
export async function syncRemotePatch({
  book,
  remoteId,
  api,
  remote,
}: {
  book: PersonalBook;
  remoteId: string;
  remote?: RemoteSolo;
  api: {
    updateSolo: (id: string, patch: SoloPatch) => Promise<unknown>;
  };
}): Promise<boolean> {
  return Boolean(
    await api.updateSolo(
      remoteId,
      remote ? patchForRemote(book, remote) : patchFor(book),
    ),
  );
}
function sameNote({ a, b }: { a: PersonalNote; b: PersonalNote }) {
  return (
    a.page === b.page &&
    a.body === b.body &&
    a.tone === b.tone &&
    a.quote === b.quote
  );
}
function hasNote({
  notes,
  note,
}: {
  notes: PersonalNote[];
  note: PersonalNote;
}) {
  return notes.some(
    (item) =>
      item.id === note.id ||
      Boolean(note.remoteId && item.remoteId === note.remoteId) ||
      sameNote({ a: item, b: note }),
  );
}
function reconcileNotes({
  current,
  fresh,
  candidates,
}: {
  current: PersonalBook;
  fresh: PersonalBook;
  candidates: PersonalBook[];
}): PersonalBook {
  const deleted = new Set(current.deletedNoteIds || []);
  const notes = current.notes
    .filter(
      (note) =>
        !deleted.has(note.id) &&
        (!note.remoteId ||
          (!deleted.has(note.remoteId) &&
            fresh.notes.some((item) => item.id === note.remoteId))),
    )
    .map((note) => {
      const found = fresh.notes.find(
        (item) => item.id === note.remoteId || sameNote({ a: item, b: note }),
      );
      return found ? { ...note, remoteId: found.id } : note;
    });
  if (current.syncPending)
    for (const note of fresh.notes)
      if (!deleted.has(note.id) && !hasNote({ notes, note })) notes.push(note);
  for (const candidate of candidates)
    for (const note of candidate.notes) {
      if (
        note.remoteId ||
        candidate.deletedNoteIds?.includes(note.id) ||
        deleted.has(note.id) ||
        hasNote({ notes, note })
      )
        continue;
      notes.push(note);
    }
  const addedPending = notes.some(
    (note) =>
      !note.remoteId &&
      !current.notes.some((existing) => existing.id === note.id),
  );
  return { ...current, notes, ...(addedPending ? { syncPending: true } : {}) };
}
function eligibleLocal({
  book,
  owner,
  deleted,
}: {
  book: PersonalBook;
  owner: string;
  deleted: Set<string>;
}): boolean {
  return (
    book.syncOwner === owner && (!book.remoteId || !deleted.has(book.remoteId))
  );
}
function matchesForRemote({
  row,
  local,
  owner,
  deleted,
  consumed,
}: {
  row: RemoteSolo;
  local: PersonalBook[];
  owner: string;
  deleted: Set<string>;
  consumed: Set<string>;
}): PersonalBook[] {
  const available = local.filter(
    (book) => !consumed.has(book.id) && eligibleLocal({ book, owner, deleted }),
  );
  const exact = available.find((book) => book.remoteId === row.id);
  if (exact) return [exact];
  return available.filter(
    (book) => !book.remoteId && bookKey(book) === bookKey(row.book),
  );
}
function reconcileRemote({
  row,
  candidates,
  owner,
}: {
  row: RemoteSolo;
  candidates: PersonalBook[];
  owner: string;
}): PersonalBook {
  const previous = candidates[0];
  const fresh = mapRemote(row);
  const current: PersonalBook = previous?.syncPending
    ? { ...previous, remoteId: row.id, syncOwner: owner }
    : { ...fresh, id: previous?.id || fresh.id, syncOwner: owner };
  return reconcileNotes({ current, fresh, candidates });
}
function mergeUnmatched({
  local,
  remoteIds,
  owner,
  deleted,
  consumed,
}: {
  local: PersonalBook[];
  remoteIds: Set<string>;
  owner: string;
  deleted: Set<string>;
  consumed: Set<string>;
}): PersonalBook[] {
  const output: PersonalBook[] = [];
  const byKey = new Map<string, PersonalBook>();
  for (const book of local) {
    if (consumed.has(book.id) || (book.remoteId && deleted.has(book.remoteId)))
      continue;
    if (book.syncOwner !== owner) {
      output.push(book);
      continue;
    }
    if (book.remoteId && !remoteIds.has(book.remoteId)) continue;
    const key = bookKey(book);
    const first = byKey.get(key);
    if (!first) {
      const pending = { ...book, syncOwner: owner, syncPending: true };
      byKey.set(key, pending);
      output.push(pending);
      continue;
    }
    for (const note of book.notes)
      if (!note.remoteId && !hasNote({ notes: first.notes, note }))
        first.notes = [...first.notes, note];
  }
  return output;
}
export function mergeShelves({
  local,
  remote,
  owner,
  deletedSoloIds = [],
}: {
  local: PersonalBook[];
  remote: RemoteSolo[];
  owner: string;
  deletedSoloIds?: string[];
}): PersonalBook[] {
  const output: PersonalBook[] = [];
  const consumed = new Set<string>();
  const remoteIds = new Set<string>();
  const deleted = new Set(deletedSoloIds);
  for (const row of remote) {
    if (remoteIds.has(row.id) || deleted.has(row.id)) continue;
    remoteIds.add(row.id);
    const candidates = matchesForRemote({
      row,
      local,
      owner,
      deleted,
      consumed,
    });
    for (const book of candidates) consumed.add(book.id);
    output.push(reconcileRemote({ row, candidates, owner }));
  }
  return [
    ...output,
    ...mergeUnmatched({ local, remoteIds, owner, deleted, consumed }),
  ];
}

export function clearOwnerData(
  data: PersonalData,
  owner: string,
): PersonalData {
  const deletedSoloOwners = Object.fromEntries(
    Object.entries(data.deletedSoloOwners || {}).filter(
      ([, value]) => value !== owner,
    ),
  );
  return {
    ...data,
    name: "",
    books: data.books.filter((book) => book.syncOwner !== owner),
    progressLogs: (data.progressLogs || []).filter(
      (log) => log.syncOwner !== owner,
    ),
    goals: Object.fromEntries(
      Object.entries(data.goals || {}).filter(
        ([, goal]) => goal.syncOwner !== owner,
      ),
    ),
    deletedSoloIds: (data.deletedSoloIds || []).filter(
      (id) => data.deletedSoloOwners?.[id] !== owner,
    ),
    deletedSoloOwners,
  };
}

export function persistLogoutData(
  data: PersonalData,
  owner: string,
  storage: Pick<Storage, "setItem">,
): PersonalData {
  const cleaned = clearOwnerData(data, owner);
  storage.setItem("fitilho.personal.v1", JSON.stringify(cleaned));
  return cleaned;
}
