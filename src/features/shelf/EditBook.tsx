import { useEffect, useRef, useState, type FormEvent } from "react";
import { Cover } from "@components/ui/Cover";
import { Modal } from "@components/ui/Modal";
import type { CoverThemeId } from "@shared/types/club";
import type { PersonalBook } from "@features/shelf/model";

const themes: { id: CoverThemeId; label: string }[] = [
  { id: "sebo_creme", label: "Sebo creme" },
  { id: "noturno_tinta", label: "Noite" },
  { id: "risografia_terracota", label: "Vinho" },
  { id: "floresta_classico", label: "Biblioteca" },
];
export function EditActions({
  busy,
  dirty,
  close,
}: {
  busy: boolean;
  dirty: boolean;
  close: () => void;
}) {
  return (
    <div className="modal-actions">
      <button
        type="button"
        className="fit-secondary"
        disabled={busy}
        onClick={close}
      >
        Cancelar
      </button>
      <button className="fit-primary" disabled={busy || !dirty}>
        {busy ? "Guardando..." : "Guardar alterações"}
      </button>
    </div>
  );
}
export function EditBook({
  book,
  close,
  save,
}: {
  book: PersonalBook;
  close: () => void;
  save: (
    book: PersonalBook,
  ) => Promise<
    | { ok: true }
    | { ok: false; status?: number; field?: "pages" | "form"; error: string }
  >;
}) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [edition, setEdition] = useState(book.editionLabel || "");
  const [pages, setPages] = useState(String(book.totalPages));
  const [theme, setTheme] = useState(book.theme);
  const [error, setError] = useState("");
  const [pageError, setPageError] = useState(false);
  const [busy, setBusy] = useState(false);
  const pagesRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (pageError && !busy) pagesRef.current?.focus();
  }, [pageError, busy]);
  const dirty =
    title !== book.title ||
    author !== book.author ||
    edition !== (book.editionLabel || "") ||
    pages !== String(book.totalPages) ||
    theme !== book.theme;
  function showPageError(message: string) {
    setError(message);
    setPageError(true);
    pagesRef.current?.focus();
  }
  function dismiss() {
    if (!busy) close();
  }
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setPageError(false);
    setError("");
    const total = Number(pages);
    const lastNote = Math.max(0, ...book.notes.map((note) => note.page));
    if (
      !title.trim() ||
      !author.trim() ||
      !Number.isSafeInteger(total) ||
      total < 1 ||
      total > 100000
    ) {
      setError("Confira título, autoria e total de páginas.");
      return;
    }
    if (total < lastNote) {
      showPageError(
        `O total de páginas precisa incluir a anotação na página ${lastNote}.`,
      );
      return;
    }
    setBusy(true);
    try {
      const result = await save({
        ...book,
        title: title.trim(),
        author: author.trim(),
        editionLabel: edition.trim() || undefined,
        totalPages: total,
        currentPage: Math.min(book.currentPage, total),
        theme,
      });
      if (!result.ok) {
        if (result.field === "pages") {
          showPageError(result.error);
          return;
        }
        setError(result.error);
        return;
      }
    } catch {
      setError("Não foi possível guardar as alterações. Tente novamente.");
      return;
    } finally {
      setBusy(false);
    }
    close();
  }
  return (
    <Modal title="Editar livro" onClose={dismiss}>
      <div className="binding">
        <div className="binding-cover">
          <Cover
            title={title || "Seu livro"}
            author={author || "Autoria"}
            theme={theme}
          />
          <div>
            <strong>{title || "Seu livro"}</strong>
            <span>
              {edition.trim() ||
                `Encadernação ${themes.find((item) => item.id === theme)?.label}`}
            </span>
          </div>
        </div>
        <form
          className="fit-form binding-content"
          onSubmit={(event) => void submit(event)}
          aria-busy={busy}
        >
          <fieldset disabled={busy} className="edit-fields">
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
              <span>
                Editora ou edição{" "}
                <span className="field-optional">(opcional)</span>
              </span>
              <input
                maxLength={120}
                value={edition}
                onChange={(event) => setEdition(event.target.value)}
                placeholder="Ex.: Companhia das Letras"
              />
            </label>
            <label>
              Total de páginas
              <input
                ref={pagesRef}
                aria-invalid={pageError || undefined}
                required
                type="number"
                min="1"
                max="100000"
                value={pages}
                onChange={(event) => setPages(event.target.value)}
              />
            </label>
            <fieldset>
              <legend>Encadernação</legend>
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
          </fieldset>
          {error && (
            <p className="form-alert" role="alert">
              {error}
            </p>
          )}
          <EditActions busy={busy} dirty={dirty} close={dismiss} />
        </form>
      </div>
    </Modal>
  );
}
