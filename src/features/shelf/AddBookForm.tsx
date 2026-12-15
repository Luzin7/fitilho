import type { PersonalBook } from "@features/shelf/model";
import type { useAddBook } from "@features/shelf/use-add-book";
import { PhasePicker } from "@features/shelf/PhasePicker";
import { themes } from "@features/shelf/cover-themes";

type Props = {
  state: ReturnType<typeof useAddBook>;
  showPitch: boolean;
  showCurrentPage: boolean;
  close: () => void;
  openExisting?: (id: string) => void;
  submitLabel: string;
};

export function AddBookForm({ state, showPitch, showCurrentPage, close, openExisting, submitLabel }: Props) {
  const {
    submit, title, setTitle, author, setAuthor, pagesInput, pages, setPages,
    missingPages, setMissingPages, pitch, setPitch, existing, edition, setEdition,
    status, setStatus, current, setCurrent, started, setStarted, finished, setFinished,
    theme, setTheme, error, setManual,
  } = state;
  return (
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
                      className="fit-secondary"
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
                  className="fit-secondary"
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
  );
}
