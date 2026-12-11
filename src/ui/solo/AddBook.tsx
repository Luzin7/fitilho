import { useEffect, useRef, useState, type FormEvent } from "react";
import { todayLocalDate } from "./activity";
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
export function PhasePicker({
  status,
  onChange,
}: {
  status: ReadingStatus;
  onChange: (status: ReadingStatus) => void;
}) {
  return (
    <fieldset>
      <legend>Fase da leitura</legend>
      <div
        className="phase-picker"
        role="radiogroup"
        aria-label="Fase da leitura"
      >
        {(
          [
            "reading",
            "want_to_read",
            "finished",
            "abandoned",
          ] as ReadingStatus[]
        ).map((item) => (
          <button
            type="button"
            role="radio"
            aria-checked={status === item}
            key={item}
            onClick={() => onChange(item)}
          >
            {statusLabels[item]}
          </button>
        ))}
      </div>
      {status === "want_to_read" && (
        <p className="field-hint">
          Entra na estante pronto para começar (pág. 0).
        </p>
      )}
      {status === "finished" && (
        <p className="field-hint">Entra como concluído na última página.</p>
      )}
    </fieldset>
  );
}
export function AddBook({
  close,
  add,
  heading = "Um novo livro para a estante",
  submitLabel = "Colocar na estante",
  showCurrentPage = true,
  showPitch = false,
  existingBooks = [],
  openExisting,
  initialManual = false,
}: {
  close: () => void;
  add: (book: PersonalBook, pitch?: string) => void;
  heading?: string;
  submitLabel?: string;
  showCurrentPage?: boolean;
  showPitch?: boolean;
  existingBooks?: PersonalBook[];
  openExisting?: (id: string) => void;
  initialManual?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<BookSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [manual, setManual] = useState(initialManual);
  const pagesInput = useRef<HTMLInputElement>(null);
  const [missingPages, setMissingPages] = useState(false);
  useEffect(() => {
    if (manual && missingPages) pagesInput.current?.focus();
  }, [manual, missingPages]);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [current, setCurrent] = useState("0");
  const [theme, setTheme] = useState<CoverThemeId>("risografia_terracota");
  const [error, setError] = useState("");
  const [pitch, setPitch] = useState("");
  const [status, setStatus] = useState<ReadingStatus>("reading");
  const [edition, setEdition] = useState("");
  const [started, setStarted] = useState("");
  const [finished, setFinished] = useState("");
  const existing = existingBooks.find(
    (book) =>
      book.title.trim().toLocaleLowerCase("pt-BR") ===
        title.trim().toLocaleLowerCase("pt-BR") &&
      book.author.trim().toLocaleLowerCase("pt-BR") ===
        author.trim().toLocaleLowerCase("pt-BR"),
  );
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
    setEdition(book.publisher || "");
    setMissingPages(!book.totalPages);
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
    const today = todayLocalDate();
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
              ...(status !== "want_to_read"
                ? { startedAt: started || today }
                : {}),
              ...(status === "finished"
                ? { finishedAt: finished || today }
                : {}),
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
          <div>
            <strong>{title || query || "Sua capa, feita aqui"}</strong>
            <span>
              Encadernação {themes.find((item) => item.id === theme)?.label}
            </span>
          </div>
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
                Total de páginas
                <input
                  ref={pagesInput}
                  required
                  type="number"
                  min="1"
                  max="100000"
                  value={pages}
                  onChange={(event) => {
                    setPages(event.target.value);
                    if (event.target.value) setMissingPages(false);
                  }}
                />
                {missingPages && <span className="field-hint">Informe o total de páginas desta edição.</span>}
              </label>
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
              {existing && (
                <div className="form-alert">
                  Este livro já está na sua estante.{" "}
                  {openExisting && (
                    <button
                      type="button"
                      className="fit-link"
                      onClick={() => {
                        close();
                        openExisting(existing.id);
                      }}
                    >
                      Abrir livro existente
                    </button>
                  )}
                </div>
              )}
              <details className="custom-fold">
                <summary>
                  Personalizar{" "}
                  <span className="mono-meta">capa, editora, fase e datas</span>
                </summary>
                <div className="fit-form">
                  <label>
                    Editora ou edição{" "}
                    <input
                      maxLength={120}
                      value={edition}
                      onChange={(event) => setEdition(event.target.value)}
                      placeholder="Ex.: Companhia das Letras"
                    />
                  </label>
                  {showCurrentPage && (
                    <PhasePicker status={status} onChange={setStatus} />
                  )}
                  {showCurrentPage &&
                    (status === "reading" || status === "abandoned") && (
                      <label>
                        {status === "abandoned"
                          ? "Parei na pág."
                          : "Estou na pág."}
                        <input
                          type="number"
                          min="0"
                          max={pages || 100000}
                          value={current}
                          onChange={(event) => setCurrent(event.target.value)}
                        />
                      </label>
                    )}
                  {showCurrentPage && (
                    <label>
                      Início
                      <input
                        type="date"
                        value={started}
                        onChange={(event) => setStarted(event.target.value)}
                      />
                    </label>
                  )}
                  {showCurrentPage && status === "finished" && (
                    <label>
                      Término
                      <input
                        type="date"
                        value={finished}
                        onChange={(event) => setFinished(event.target.value)}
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
                </div>
              </details>
              {error && (
                <p className="form-alert" role="alert">
                  {error}
                </p>
              )}
              <div className="modal-actions add-actions">
                <button
                  type="button"
                  className="fit-link"
                  onClick={() => {
                    setMissingPages(false);
                    setManual(false);
                  }}
                >
                  Voltar à busca
                </button>
                <button className="fit-primary">
                  {existing ? "Adicionar mesmo assim" : submitLabel}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </Modal>
  );
}
