import { useState } from "react";
import { QuoteCard } from "./QuoteCard";
import { EditBook } from "./EditBook";
import { statusLabels, type ReadingStatus, type PersonalNote } from "./model";
import { MarginComposer, ReadingHero, ReadingRuler } from "./ReadingParts";
import type { PersonalBook } from "./model";
import { Rating } from "./Rating";
export function BookPage({
  book,
  save,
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
  back: () => void;
  receipt: () => void;
  friends: () => void;
  notify: (message: string) => void;
}) {
  const [quote, setQuote] = useState<PersonalNote | null>(null);
  const [editing, setEditing] = useState(false);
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
      <div className="fit-actions">
        <button className="fit-link" onClick={back}>
          ← Estante
        </button>
        <button className="fit-link" onClick={receipt}>
          Gerar ficha 9:16
        </button>
      </div>
      <ReadingHero book={book} label="Sua leitura">
        {book.editionLabel && <p>{book.editionLabel}</p>}
        <div className="fit-actions">
          <button className="fit-link" onClick={() => setEditing(true)}>
            Editar livro
          </button>
          <button
            className="fit-link"
            onClick={() => {
              if (
                window.confirm("Excluir este livro e todas as anotações dele?")
              )
                remove();
            }}
          >
            Excluir livro
          </button>
        </div>
        <label className="reading-status">
          Status{" "}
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
        <div className="reading-dates">
          <label>
            Início
            <input
              type="date"
              value={book.startedAt?.slice(0, 10) || ""}
              onChange={(event) => changeDate("startedAt", event.target.value)}
            />
          </label>
          <label>
            Término
            <input
              type="date"
              value={book.finishedAt?.slice(0, 10) || ""}
              onChange={(event) => changeDate("finishedAt", event.target.value)}
            />
          </label>
        </div>
        <Rating
          value={book.rating}
          onChange={(rating) => save({ ...book, rating })}
        />
        <button className="fit-link" onClick={friends}>
          Levar para um clube
        </button>
      </ReadingHero>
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
        <EditBook book={book} save={save} close={() => setEditing(false)} />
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
