import { useState, type FormEvent } from "react";
import { Cover } from "@ui/components/Cover";
import { Modal } from "@ui/components/Modal";
import type { CoverThemeId } from "@shared/types/club";
import type { PersonalBook } from "./model";

const themes: { id: CoverThemeId; label: string }[] = [
  { id: "sebo_creme", label: "Sebo creme" },
  { id: "noturno_tinta", label: "Noite" },
  { id: "risografia_terracota", label: "Vinho" },
  { id: "floresta_classico", label: "Biblioteca" },
];
export function EditBook({
  book,
  close,
  save,
}: {
  book: PersonalBook;
  close: () => void;
  save: (book: PersonalBook) => void;
}) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [edition, setEdition] = useState(book.editionLabel || "");
  const [pages, setPages] = useState(String(book.totalPages));
  const [theme, setTheme] = useState(book.theme);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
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
      setError(`O total precisa incluir a anotação na página ${lastNote}.`);
      return;
    }
    save({
      ...book,
      title: title.trim(),
      author: author.trim(),
      editionLabel: edition.trim() || undefined,
      totalPages: total,
      currentPage: Math.min(book.currentPage, total),
      theme,
    });
    close();
  }
  return (
    <Modal title="Editar livro" onClose={close}>
      <div className="binding">
        <div className="binding-cover">
          <Cover
            title={title || "Seu livro"}
            author={author || "Autoria"}
            theme={theme}
          />
        </div>
        <form className="fit-form binding-content" onSubmit={submit}>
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
          {error && <p role="alert">{error}</p>}
          <button className="fit-primary">Guardar alterações</button>
          <button type="button" className="fit-link" onClick={close}>
            Cancelar
          </button>
        </form>
      </div>
    </Modal>
  );
}
