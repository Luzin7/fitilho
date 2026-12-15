import { describe, expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { AddBook, PhasePicker } from "@features/shelf/AddBook";
import { DeleteBookDialog } from "@features/shelf/BookPage";
import { EditActions } from "@features/shelf/EditBook";
import { editError } from "@features/shelf/edit-book-sync";
import type { PersonalBook } from "@features/shelf/model";

const book: PersonalBook = {
  id: "1",
  title: "Livro",
  author: "Autora",
  totalPages: 100,
  currentPage: 10,
  theme: "sebo_creme",
  notes: [
    {
      id: "n",
      page: 25,
      body: "Nota",
      tone: null,
      quote: false,
      createdAt: "2026-01-01",
    },
  ],
  createdAt: "2026-01-01",
};

describe("book controls", () => {
  it("mantém a personalização fechada e os três campos essenciais fora dela", () => {
    const html = renderToStaticMarkup(
      <AddBook initialManual close={() => {}} add={() => {}} />,
    );
    const [essential, rest] = html.split('<details class="custom-fold">');
    expect(rest).toBeDefined();
    expect(essential).toContain("Título");
    expect(essential).toContain("Autora ou autor");
    expect(essential).toContain("Total de páginas");
    expect(rest).toContain("Editora ou edição");
    expect(rest).toContain("Fase da leitura");
    expect(rest).toContain("Início");
    expect(rest).not.toContain("Término");
    expect(rest).toContain("Escolha a encadernação");
  });
  it("marks Lendo as the selected phase", () => {
    const html = renderToStaticMarkup(
      <PhasePicker status="reading" onChange={() => {}} />,
    );
    expect(html).toContain('role="radiogroup"');
    expect(html).toMatch(/role="radio" aria-checked="true">Lendo/);
    expect((html.match(/role="radio"/g) || []).length).toBe(4);
  });
  it("renders the delete modal with the note count", () => {
    const html = renderToStaticMarkup(
      <DeleteBookDialog book={book} close={() => {}} remove={() => {}} />,
    );
    expect(html).toContain("Excluir livro");
    expect(html).toContain("1 anotação ligada");
    expect(html).toContain("A ação não pode ser desfeita.");
  });
  it("disables both actions while saving", () => {
    const html = renderToStaticMarkup(
      <EditActions busy dirty close={() => {}} />,
    );
    expect(html).toContain("Guardando...");
    expect((html.match(/disabled=""/g) || []).length).toBe(2);
  });
  it("keeps the server message for other validation failures", () => {
    expect(editError({ status: 400, error: "Título inválido.", book })).toEqual(
      { ok: false, status: 400, field: "form", error: "Título inválido." },
    );
  });
  it("identifies a local note beyond the new total", () => {
    expect(
      editError({ status: 400, book: { ...book, totalPages: 20 } }),
    ).toMatchObject({ field: "pages", error: expect.stringContaining("25") });
  });
  it("maps page and club conflicts to their fields", () => {
    expect(
      editError({
        status: 400,
        error: "Total de páginas menor que a página de uma anotação existente.",
        book,
      }),
    ).toMatchObject({
      status: 400,
      field: "pages",
      error: expect.stringContaining("anotação"),
    });
    expect(editError({ status: 409, book })).toMatchObject({
      status: 409,
      field: "form",
      error: expect.stringContaining("clube ativo"),
    });
  });
});

it("sends one patch and keeps newer note synchronization data", async () => {
  const { saveRemoteEdit } = await import("@features/shelf/edit-book-sync");
  const { vi } = await import("vitest");
  const patch = vi.fn().mockResolvedValue({ ok: true });
  const current: PersonalBook = {
    ...book,
    remoteId: "remote",
    syncPending: true,
    deletedNoteIds: ["deleted"],
    notes: [{ ...book.notes[0], remoteId: "note-remote" }],
    currentPage: 90,
  };
  let stored = current;
  const result = await saveRemoteEdit({
    next: { ...book, remoteId: "remote", title: "Outro", totalPages: 80 },
    patch,
    update: (_id, transform) => {
      stored = transform(stored);
    },
  });
  expect(result).toEqual({ ok: true });
  expect(patch).toHaveBeenCalledTimes(1);
  expect(patch).toHaveBeenCalledWith("remote", {
    book: expect.objectContaining({ title: "Outro", totalPages: 80 }),
  });
  expect(stored.notes[0].remoteId).toBe("note-remote");
  expect(stored.deletedNoteIds).toEqual(["deleted"]);
  expect(stored.syncPending).toBe(true);
  expect(stored.currentPage).toBe(80);
});
