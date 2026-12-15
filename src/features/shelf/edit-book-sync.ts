import type { SoloPatch } from "@lib/api/index";
import { bookPayload } from "@features/shelf/solo-sync";
import type { PersonalBook } from "@features/shelf/model";

type PatchResult =
  { ok: true } | { ok: false; status?: number; error?: string };
export type EditResult =
  | { ok: true }
  | { ok: false; status?: number; field: "pages" | "form"; error: string };

type EditErrorInput = { status?: number; error?: string; book: PersonalBook };
export function editError({ status, error, book }: EditErrorInput): EditResult {
  if (status === 409)
    return {
      ok: false,
      status,
      field: "form",
      error:
        "Este livro faz parte de um clube ativo, então título, autoria, edição e páginas não podem ser alterados aqui.",
    };
  const highest = Math.max(0, ...book.notes.map((note) => note.page));
  if (status === 400 && highest > book.totalPages)
    return {
      ok: false,
      status,
      field: "pages",
      error: `O total de páginas precisa incluir a anotação na página ${highest}.`,
    };
  if (
    status === 400 &&
    error &&
    /total de páginas.*anota[çc][ãa]o/i.test(error)
  )
    return { ok: false, status, field: "pages", error };
  return {
    ok: false,
    status,
    field: "form",
    error: error || "Não foi possível guardar as alterações. Tente novamente.",
  };
}
export async function saveRemoteEdit({
  next,
  patch,
  update,
}: {
  next: PersonalBook;
  patch: (id: string, payload: SoloPatch) => Promise<PatchResult>;
  update: (id: string, transform: (book: PersonalBook) => PersonalBook) => void;
}): Promise<EditResult> {
  if (!next.remoteId) return editError({ book: next });
  const result = await patch(next.remoteId, { book: bookPayload(next) });
  if (!result.ok)
    return editError({
      status: result.status,
      error: result.error,
      book: next,
    });
  update(next.id, (current) => ({
    ...current,
    title: next.title,
    author: next.author,
    totalPages: next.totalPages,
    editionLabel: next.editionLabel,
    theme: next.theme,
    currentPage: Math.min(current.currentPage, next.totalPages),
  }));
  return { ok: true };
}
