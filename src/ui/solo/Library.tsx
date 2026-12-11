import { useState } from "react";
import { statusLabels, type ReadingStatus, type PersonalBook } from "./model";
import { Cover } from "@ui/components/Cover";
import { formatRating, StarIcon } from "./Rating";
export function Library({
  name,
  books,
  add,
  open,
  sample,
}: {
  name: string;
  books: PersonalBook[];
  add: () => void;
  open: (id: string) => void;
  sample: () => void;
}) {
  const [filter, setFilter] = useState<ReadingStatus | "all">("all");
  const visible = books.filter(
    (book) => filter === "all" || (book.status || "reading") === filter,
  );
  return (
    <main className="fit-main">
      <div className="intro">
        <span className="fit-kicker">Seu espaço de leitura</span>
        <h1>Que bom ter você aqui{name ? `, ${name}` : ""}.</h1>
        {books.length === 0 && (
          <p>
            Um lugar tranquilo para acompanhar histórias e guardar o que fica.
          </p>
        )}
      </div>
      <div className="fit-section">
        <div>
          <h2>Minha estante</h2>
          <p className="fit-muted">Seus livros, no seu ritmo.</p>
        </div>
        <button className="fit-primary shelf-add" onClick={add}>
          + Novo livro
        </button>
      </div>
      {books.length > 0 && (
        <div className="status-filters" aria-label="Filtrar estante">
          {(
            ["all", "reading", "want_to_read", "finished", "abandoned"] as const
          ).map((item) => (
            <button
              className="fit-secondary"
              aria-pressed={filter === item}
              key={item}
              onClick={() => setFilter(item)}
            >
              {item === "all" ? "Todos" : statusLabels[item]} (
              {
                books.filter(
                  (book) =>
                    item === "all" || (book.status || "reading") === item,
                ).length
              }
              )
            </button>
          ))}
        </div>
      )}
      {books.length === 0 ? (
        <div className="fit-empty">
          <div className="fit-empty-book" aria-hidden="true" />
          <h2>Qual livro está com você agora?</h2>
          <p>Comece uma estante sua e anote o que encontrar pelo caminho.</p>
          <button className="fit-primary" onClick={add}>
            Adicionar primeiro livro
          </button>
          <button className="fit-link" onClick={sample}>
            Explorar um livro de exemplo
          </button>
        </div>
      ) : (
        <div className="shelf">
          {visible.map((book) => (
            <button
              className="shelf-book"
              key={book.id}
              onClick={() => open(book.id)}
            >
              <Cover
                title={book.title}
                author={book.author}
                theme={book.theme}
              />
              <span className="shelf-info">
                <strong>{book.title}</strong>
                <span>{book.author}</span>
                <small>{statusLabels[book.status || "reading"]}</small>
                <span>
                  pág. {book.currentPage} de {book.totalPages} ·{" "}
                  {Math.round((book.currentPage / book.totalPages) * 100)}%
                </span>
                <span className="shelf-track">
                  <i
                    style={{
                      width: `${(book.currentPage / book.totalPages) * 100}%`,
                    }}
                  />
                </span>
                <span className="shelf-foot">
                  <small>
                    {book.notes.length
                      ? `Última nota · pág. ${book.notes[book.notes.length - 1].page}`
                      : "Nenhuma anotação ainda"}
                  </small>
                  {book.rating != null && (
                    <span
                      className="shelf-rating"
                      aria-label={`Nota ${formatRating(book.rating)} de 5`}
                    >
                      <StarIcon filled /> {formatRating(book.rating)}/5
                    </span>
                  )}
                </span>
              </span>
            </button>
          ))}
        </div>
      )}
    </main>
  );
}
