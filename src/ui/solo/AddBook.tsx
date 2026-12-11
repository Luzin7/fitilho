import { useEffect, useState, type FormEvent } from "react";
import { searchBooks } from "@engine";
import type { BookSearchResult, CoverThemeId } from "@shared/types/club";
import { Cover } from "@ui/components/Cover";
import { Modal } from "@ui/components/Modal";
import { statusLabels, type PersonalBook, type ReadingStatus } from "./model";
const themes: { id: CoverThemeId; label: string }[] = [
  { id: "sebo_creme", label: "Sebo creme" },
  { id: "noturno_tinta", label: "Noite" },
  { id: "risografia_terracota", label: "Vinho" },
  { id: "floresta_classico", label: "Biblioteca" },
];
export function AddBook({
  close,
  add,
  heading = "Um novo livro para a estante",
  submitLabel = "Colocar na estante",
  showCurrentPage = true,
  showPitch = false,
}: {
  close: () => void;
  add: (book: PersonalBook, pitch?: string) => void;
  heading?: string;
  submitLabel?: string;
  showCurrentPage?: boolean;
  showPitch?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [manual, setManual] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [current, setCurrent] = useState("1");
  const [theme, setTheme] = useState<CoverThemeId>("risografia_terracota");
  const [error, setError] = useState("");
  const [pitch, setPitch] = useState("");
  const [status, setStatus] = useState<ReadingStatus>("reading");
  const [edition, setEdition] = useState("");
  useEffect(() => {
    let active = true;
    if (query.trim().length < 3) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      setSearchError(false);
      return;
    }
    setSearchError(false);
    setLoading(true);
    const timer = window.setTimeout(() => {
      void searchBooks(query)
        .then((items) => {
          if (active) {
            setResults(items);
            setSearched(true);
            setLoading(false);
          }
        })
        .catch(() => {
          if (active) {
            setResults([]);
            setSearched(false);
            setSearchError(true);
            setLoading(false);
          }
        });
    }, 350);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  function choose(book: BookSearchResult) {
    setTitle(book.title);
    setAuthor(book.author);
    setPages(book.totalPages ? String(book.totalPages) : "");
    setError("");
    setSearchError(false);
    setManual(true);
  }
  function submit(event: FormEvent) {
    event.preventDefault();
    const total = Number(pages);
    const progress = showCurrentPage
      ? status === "finished"
        ? total
        : status === "want_to_read"
          ? 0
          : Number(current)
      : 0;
    if (
      !title.trim() ||
      !author.trim() ||
      !Number.isSafeInteger(total) ||
      total < 1 ||
      total > 100000 ||
      !Number.isSafeInteger(progress) ||
      progress < 0 ||
      progress > total
    ) {
      setError("Confira título, autoria e páginas da edição.");
      return;
    }
    const today = new Intl.DateTimeFormat("en-CA", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      timeZone: "America/Sao_Paulo",
    }).format(new Date());
    add(
      {
        id: crypto.randomUUID(),
        title: title.trim(),
        author: author.trim(),
        editionLabel: edition.trim() || undefined,
        totalPages: total,
        currentPage: progress,
        theme,
        notes: [],
        createdAt: new Date().toISOString(),
        ...(showCurrentPage
          ? {
              status,
              ...(status !== "want_to_read" ? { startedAt: today } : {}),
              ...(status === "finished" ? { finishedAt: today } : {}),
            }
          : {}),
      },
      pitch.trim(),
    );
  }
  return (
    <Modal title={heading} onClose={close}>
      <div className="binding">
        <div className="binding-cover">
          <Cover
            key={theme}
            title={title || query || "Seu próximo livro"}
            author={author || "Autoria"}
            theme={theme}
          />
          <span>Sua capa, feita aqui</span>
        </div>
        <div className="binding-content">
          {!manual ? (
            <>
              <label>
                Qual livro você está lendo?
                <input
                  autoFocus
                  maxLength={100}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setTitle(event.target.value);
                  }}
                  placeholder="Título, autoria ou ISBN"
                />
              </label>
              <p className="fit-muted">
                Pesquise pelo título ou cadastre sua edição manualmente.
              </p>
              {loading && <p role="status">Buscando livros...</p>}
              {searchError && (
                <p role="alert">
                  Não foi possível buscar agora. Tente novamente ou cadastre
                  manualmente.
                </p>
              )}
              {searched && !results.length && <p>Nenhum livro encontrado.</p>}
              <div className="book-results">
                {results.map((item) => (
                  <button key={item.externalId} onClick={() => choose(item)}>
                    <strong>{item.title}</strong>
                    <span>
                      {item.author}
                      {item.totalPages ? ` · ${item.totalPages} páginas` : ""}
                      {item.year ? ` · ${item.year}` : ""}
                    </span>
                  </button>
                ))}
              </div>
              <button
                className="fit-link"
                onClick={() => {
                  setTitle(query);
                  setManual(true);
                }}
              >
                Cadastrar manualmente
              </button>
            </>
          ) : (
            <form className="fit-form" onSubmit={submit}>
              <label>
                Título
                <input
                  required
                  maxLength={120}
                  value={title}
                  onChange={(event) => setTitle(event.target.value)}
                />
              </label>
              <label>
                Autora ou autor
                <input
                  required
                  maxLength={120}
                  value={author}
                  onChange={(event) => setAuthor(event.target.value)}
                />
              </label>
              <label>
                Editora / edição
                <input
                  maxLength={120}
                  value={edition}
                  onChange={(event) => setEdition(event.target.value)}
                  placeholder="Ex.: Companhia das Letras (opcional)"
                />
              </label>
              {showCurrentPage && (
                <label>
                  Fase da leitura
                  <select
                    value={status}
                    onChange={(event) =>
                      setStatus(event.target.value as ReadingStatus)
                    }
                  >
                    {(
                      [
                        "reading",
                        "want_to_read",
                        "finished",
                        "abandoned",
                      ] as ReadingStatus[]
                    ).map((item) => (
                      <option key={item} value={item}>
                        {statusLabels[item]}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <div className="fit-form-pair">
                <label>
                  Total de páginas
                  <input
                    required
                    type="number"
                    min="1"
                    max="100000"
                    value={pages}
                    onChange={(event) => setPages(event.target.value)}
                  />
                </label>
                {showCurrentPage &&
                  (status === "reading" || status === "abandoned") && (
                    <label>
                      {status === "abandoned"
                        ? "Parei na pág."
                        : "Estou na pág."}
                      <input
                        required
                        type="number"
                        min="0"
                        max={pages || 100000}
                        value={current}
                        onChange={(event) => setCurrent(event.target.value)}
                      />
                    </label>
                  )}
              </div>
              {showPitch && (
                <label>
                  Por que ler?
                  <input
                    maxLength={160}
                    value={pitch}
                    onChange={(event) => setPitch(event.target.value)}
                  />
                </label>
              )}
              <fieldset>
                <legend>Escolha a encadernação</legend>
                <div className="theme-swatches">
                  {themes.map((item) => (
                    <button
                      type="button"
                      key={item.id}
                      className={`swatch ${item.id}`}
                      aria-label={item.label}
                      aria-pressed={theme === item.id}
                      onClick={() => setTheme(item.id)}
                    />
                  ))}
                </div>
              </fieldset>
              {error && (
                <p className="error" role="alert">
                  {error}
                </p>
              )}
              <button className="fit-primary">{submitLabel}</button>
              <button
                type="button"
                className="fit-link"
                onClick={() => setManual(false)}
              >
                Voltar à busca
              </button>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
}
