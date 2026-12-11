import { useEffect, useRef, useState } from "react";
import { Modal } from "@ui/components/Modal";
import { QuoteCard } from "./QuoteCard";
import { EditBook } from "./EditBook";
import { statusLabels, type ReadingStatus, type PersonalNote } from "./model";
import { MarginComposer, ReadingHero, ReadingRuler } from "./ReadingParts";
import type { PersonalBook } from "./model";
import { Rating } from "./Rating";
export function DeleteBookDialog({
  book,
  close,
  remove,
}: {
  book: PersonalBook;
  close: () => void;
  remove: () => void;
}) {
  return (
    <Modal title="Excluir livro" onClose={close}>
      <p>Remover "{book.title}" da sua estante?</p>
      <p className="fit-muted">
        {book.notes.length
          ? `Isso também apagará ${book.notes.length} ${book.notes.length === 1 ? "anotação ligada" : "anotações ligadas"} a este livro. A ação não pode ser desfeita.`
          : "Essa ação não pode ser desfeita."}
      </p>
      <div className="modal-actions">
        <button className="fit-secondary" onClick={close}>
          Cancelar
        </button>
        <button className="fit-danger-primary" onClick={remove}>
          Excluir livro
        </button>
      </div>
    </Modal>
  );
}
export function BookPage({
  book,
  save,
  edit,
  back,
  receipt,
  friends,
  notify,
  readerName,
  remove,
}: {
  remove: () => void;
  readerName: string;
  book: PersonalBook;
  save: (book: PersonalBook) => void;
  edit: (
    book: PersonalBook,
  ) => Promise<
    | { ok: true }
    | { ok: false; status?: number; field?: "pages" | "form"; error: string }
  >;
  back: () => void;
  receipt: () => void;
  friends: () => void;
  notify: (message: string) => void;
}) {
  const [quote, setQuote] = useState<PersonalNote | null>(null);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    function outside(event: MouseEvent) {
      if (!menu.current?.contains(event.target as Node)) setMenuOpen(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setMenuOpen(false);
        menu.current?.querySelector<HTMLButtonElement>("button")?.focus();
      }
    }
    document.addEventListener("mousedown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("mousedown", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [menuOpen]);
  function changeStatus(status: ReadingStatus) {
    const today = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date());
    const next = {
      ...book,
      status,
      startedAt:
        book.startedAt ||
        (status === "reading" || status === "finished" ? today : undefined),
      finishedAt: status === "finished" ? book.finishedAt || today : null,
      currentPage: status === "finished" ? book.totalPages : book.currentPage,
    };
    save(next);
  }
  function changeDate(field: "startedAt" | "finishedAt", value: string) {
    if (field === "startedAt" && !value && book.remoteId) {
      notify(
        "A data de início não pode ser apagada em uma leitura sincronizada.",
      );
      return;
    }
    save({
      ...book,
      [field]: value || null,
      ...(field === "startedAt" ? { startedAt: value || undefined } : {}),
    });
  }
  return (
    <main className="fit-main book-page">
      <div className="book-topbar">
        <button className="fit-link" onClick={back}>
          ← Estante
        </button>
        <div className="book-topbar-actions">
          <button className="fit-link" onClick={receipt}>
            Gerar ficha 9:16
          </button>
          <div className="book-menu" ref={menu}>
            <button
              className="book-menu-trigger"
              aria-label="Opções do livro"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(!menuOpen)}
            >
              ⋯
            </button>
            {menuOpen && (
              <div className="book-menu-panel" role="menu">
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    setEditing(true);
                  }}
                >
                  Editar livro
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false);
                    friends();
                  }}
                >
                  Levar para um clube
                </button>
                <button
                  role="menuitem"
                  className="book-delete"
                  onClick={() => {
                    setMenuOpen(false);
                    setDeleting(true);
                  }}
                >
                  Excluir livro
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
      <ReadingHero book={book} label="Sua leitura">
        {book.editionLabel && (
          <span className="book-edition">{book.editionLabel}</span>
        )}
        <Rating
          value={book.rating}
          onChange={(rating) => save({ ...book, rating })}
        />
      </ReadingHero>
      <div className="reading-meta-bar">
        <label className="reading-meta-field phase-field">
          <span>Fase</span>
          <select
            value={book.status || "reading"}
            onChange={(event) =>
              changeStatus(event.target.value as ReadingStatus)
            }
          >
            {(Object.keys(statusLabels) as ReadingStatus[]).map((status) => (
              <option key={status} value={status}>
                {statusLabels[status]}
              </option>
            ))}
          </select>
        </label>
        {(book.status !== "want_to_read" || book.startedAt) && (
          <label className="reading-meta-field">
            <span>Início</span>
            <input
              type="date"
              value={book.startedAt?.slice(0, 10) || ""}
              onChange={(event) => changeDate("startedAt", event.target.value)}
            />
          </label>
        )}
        {(book.status === "finished" || book.finishedAt) && (
          <label className="reading-meta-field">
            <span>Término</span>
            <input
              type="date"
              value={book.finishedAt?.slice(0, 10) || ""}
              onChange={(event) => changeDate("finishedAt", event.target.value)}
            />
          </label>
        )}
      </div>
      <ReadingRuler
        page={book.currentPage}
        total={book.totalPages}
        pins={book.notes.map((note) => ({ page: note.page, locked: false }))}
        onChange={(currentPage) => save({ ...book, currentPage })}
      />
      <MarginComposer
        page={book.currentPage}
        onSave={(body, tone, quote) => {
          save({
            ...book,
            notes: [
              ...book.notes,
              {
                id: crypto.randomUUID(),
                page: book.currentPage,
                body,
                tone,
                quote,
                createdAt: new Date().toISOString(),
              },
            ],
          });
          return true;
        }}
      />
      <section className="timeline">
        <div className="fit-section">
          <h2>Suas anotações</h2>
          <span>
            {book.notes.length} {book.notes.length === 1 ? "nota" : "notas"}
          </span>
        </div>
        {book.notes.length === 0 ? (
          <p className="fit-muted">
            Nenhuma anotação ainda. Escreva o que chamou sua atenção na pág.{" "}
            {book.currentPage}.
          </p>
        ) : (
          [...book.notes]
            .sort(
              (a, b) =>
                b.page - a.page || b.createdAt.localeCompare(a.createdAt),
            )
            .map((note) => (
              <article key={note.id}>
                <small>
                  pág. {note.page}
                  {note.tone ? ` · ${note.tone}` : ""}
                </small>
                <p className={note.quote ? "quotation" : ""}>{note.body}</p>
                <button className="fit-link" onClick={() => setQuote(note)}>
                  Card 9:16
                </button>
                <button
                  className="fit-link"
                  onClick={() => {
                    if (window.confirm("Excluir esta nota?"))
                      save({
                        ...book,
                        notes: book.notes.filter((item) => item.id !== note.id),
                      });
                  }}
                >
                  Excluir nota
                </button>
              </article>
            ))
        )}
      </section>
      {editing && (
        <EditBook book={book} save={edit} close={() => setEditing(false)} />
      )}
      {deleting && (
        <DeleteBookDialog
          book={book}
          close={() => setDeleting(false)}
          remove={remove}
        />
      )}
      {quote && (
        <QuoteCard
          book={book}
          note={quote}
          reader={readerName}
          close={() => setQuote(null)}
          notify={notify}
        />
      )}
    </main>
  );
}
