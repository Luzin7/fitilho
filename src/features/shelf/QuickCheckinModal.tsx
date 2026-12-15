import { useEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "@components/ui/Modal";
import type { PersonalBook } from "@features/shelf/model";

export function QuickCheckinModal({
  book,
  close,
  checkIn,
  finish,
  showFinishPrompt = true,
  publicNote = false,
}: {
  book: PersonalBook;
  close: () => void;
  checkIn: (page: number, body: string) => Promise<boolean>;
  finish: () => void;
  showFinishPrompt?: boolean;
  publicNote?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const frame = requestAnimationFrame(() => input.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, []);
  const [page, setPage] = useState(String(book.currentPage));
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [error, setError] = useState("");
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const number = Number(page);
    if (
      page.trim() === "" ||
      !Number.isInteger(number) ||
      number < 0 ||
      number > book.totalPages
    ) {
      setError(`Informe uma página entre 0 e ${book.totalPages}.`);
      return;
    }
    if (body.trim() && number === 0) {
      setError("Informe pelo menos a página 1 para salvar uma nota.");
      return;
    }
    setBusy(true);
    try {
      if (await checkIn(number, body.trim())) {
        if (
          showFinishPrompt &&
          number === book.totalPages &&
          number !== book.currentPage
        ) {
          setCompleted(true);
          return;
        }
        close();
      }
    } finally {
      setBusy(false);
    }
  }
  if (completed)
    return (
      <Modal title={book.title} onClose={close}>
        <p>Você chegou à última página.</p>
        <div className="modal-actions">
          <button className="fit-secondary" onClick={close}>
            Agora não
          </button>
          <button className="fit-primary" onClick={finish}>
            Concluir livro e avaliar
          </button>
        </div>
      </Modal>
    );
  return (
    <Modal
      title={book.title}
      onClose={() => {
        if (!busy) close();
      }}
    >
      <form
        className="fit-form quick-checkin"
        onSubmit={(event) => void submit(event)}
        aria-busy={busy}
      >
        <p className="mono-meta">
          Atual: pág. {book.currentPage} de {book.totalPages}
        </p>
        <label>
          Estou na pág.
          <input
            ref={input}
            disabled={busy}
            autoFocus
            type="number"
            inputMode="numeric"
            value={page}
            min="0"
            max={book.totalPages}
            onChange={(event) => setPage(event.target.value)}
          />
        </label>
        <div className="fit-actions">
          {[5, 10, 20].map((step) => (
            <button
              key={step}
              type="button"
              disabled={busy}
              className="fit-secondary"
              onClick={() =>
                setPage(
                  String(Math.min(book.totalPages, (Number(page) || 0) + step)),
                )
              }
            >
              +{step}
            </button>
          ))}
        </div>
        <label>
          Nota curta na margem (opcional)
          <textarea
            disabled={busy}
            rows={2}
            maxLength={2000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            placeholder="Uma frase ou impressão desta página..."
          />
        </label>
        {publicNote && <p>Esta nota será compartilhada com o clube.</p>}
        {error && (
          <p className="form-alert" role="alert">
            {error}
          </p>
        )}
        <div className="modal-actions">
          <button
            type="button"
            className="fit-secondary"
            disabled={busy}
            onClick={close}
          >
            Cancelar
          </button>
          <button className="fit-primary" disabled={busy}>
            {busy ? "Guardando..." : "Guardar avanço"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
