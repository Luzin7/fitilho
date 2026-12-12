import { useEffect, useRef, useState, type FormEvent } from "react";
import { Modal } from "@ui/components/Modal";
import type { ClubPulseResult } from "@shared/types/activity";
import {
  computeDailyPages,
  computeDailyPace,
  computeStreak,
  computeWeeklyHabit,
  computeYearPages,
  todayLocalDate,
  type ActivityLog,
  type ReadingGoal,
} from "./activity";
import type { PersonalBook } from "./model";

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
export function GoalModal({
  year,
  goal,
  close,
  save,
}: {
  year: number;
  goal?: ReadingGoal;
  close: () => void;
  save: (goal: ReadingGoal) => void;
}) {
  const [target, setTarget] = useState(goal?.targetBooks?.toString() || "");
  const [error, setError] = useState(false);
  function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(target);
    if (!Number.isInteger(value) || value < 1 || value > 1000) {
      setError(true);
      return;
    }
    save({ year, targetBooks: value, updatedAt: new Date().toISOString() });
    close();
  }
  return (
    <Modal title={`Meta de ${year}`} onClose={close}>
      <form className="fit-form" onSubmit={submit}>
        <label>
          Livros no ano
          <input
            autoFocus
            type="number"
            min="1"
            max="1000"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="form-alert">
            Informe uma meta entre 1 e 1.000 livros.
          </p>
        )}
        <div className="modal-actions">
          {goal?.targetBooks != null && (
            <button
              type="button"
              className="fit-link"
              onClick={() => {
                save({
                  year,
                  targetBooks: null,
                  targetPages: null,
                  updatedAt: new Date().toISOString(),
                });
                close();
              }}
            >
              Remover meta
            </button>
          )}
          <button type="button" className="fit-secondary" onClick={close}>
            Cancelar
          </button>
          <button className="fit-primary">Guardar meta</button>
        </div>
      </form>
    </Modal>
  );
}
export function Rhythm({
  logs,
  books,
  goal,
  onGoal,
}: {
  logs: ActivityLog[];
  books: PersonalBook[];
  goal?: ReadingGoal;
  onGoal: () => void;
}) {
  const today = todayLocalDate();
  const year = Number(today.slice(0, 4));
  const days = computeDailyPages(logs);
  const week = computeWeeklyHabit(days, today);
  const pages = computeYearPages(days, year);
  const pace = Math.round(computeDailyPace(days, today) * 10) / 10;
  const streak = computeStreak(days, today);
  const read = books.filter(
    (book) =>
      book.status === "finished" && book.finishedAt?.startsWith(String(year)),
  ).length;
  const labels = [
    "Domingo",
    "Segunda-feira",
    "Terça-feira",
    "Quarta-feira",
    "Quinta-feira",
    "Sexta-feira",
    "Sábado",
  ];
  const markers = (
    <div className="home-week">
      {week.map((day, index) => (
        <span
          key={day.date}
          className={`${day.pages ? "active" : ""} ${day.today ? "today" : ""}`}
          aria-label={`${labels[index]}${day.today ? " (hoje)" : ""}: ${day.pages ? `leu ${day.pages} páginas` : "sem registro"}`}
        >
          {"DSTQQSS"[index]}
        </span>
      ))}
    </div>
  );
  const detail = (
    <>
      <span>
        {streak} {streak === 1 ? "dia seguido" : "dias seguidos"}
      </span>{" "}
      ·{" "}
      <span>
        {goal?.targetBooks
          ? `${read} de ${goal.targetBooks} livros`
          : `Sem meta para ${year} ainda.`}
      </span>{" "}
      <button className="fit-link" onClick={onGoal}>
        {goal?.targetBooks ? "Editar meta" : `Definir meta de ${year}`}
      </button>
    </>
  );
  return (
    <>
      <div className="home-top-rhythm">
        <div>
          <strong>{pages.toLocaleString("pt-BR")} págs</strong>
          <p>
            em {year} · {pace.toLocaleString("pt-BR")} págs/dia · média dos
            últimos 7 dias
          </p>
          <span>
            {streak} {streak === 1 ? "dia seguido" : "dias seguidos"}
          </span>
        </div>
        <div>
          <strong>Hábito semanal</strong>
          {markers}
        </div>
      </div>
      <details className="home-mobile-rhythm">
        <summary>
          <span>
            {pages.toLocaleString("pt-BR")} págs ·{" "}
            {pace.toLocaleString("pt-BR")}/dia
          </span>
          {markers}
          <svg
            className="home-mobile-chevron"
            width="14"
            height="14"
            viewBox="0 0 14 14"
            aria-hidden="true"
          >
            <path
              d="m3 5 4 4 4-4"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.5"
            />
          </svg>
        </summary>
        <div>{detail}</div>
      </details>
    </>
  );
}
export function ClubPulse({
  result,
  retry,
  open,
}: {
  result: ClubPulseResult | null;
  retry: () => void;
  open: () => void;
}) {
  if (!result)
    return (
      <div className="home-pulse" role="status">
        Carregando novidades dos clubes...
      </div>
    );
  if (!result.ok)
    return (
      <div className="home-pulse aside-card">
        <p>
          {result.reason === "unauthorized"
            ? "Sua sessão nos clubes expirou."
            : "Não foi possível carregar as novidades dos clubes."}
        </p>
        <button
          className="fit-secondary"
          onClick={result.reason === "unauthorized" ? open : retry}
        >
          {result.reason === "unauthorized" ? "Reconectar" : "Tentar novamente"}
        </button>
      </div>
    );
  if (!result.items.length)
    return (
      <div className="home-pulse pulse-empty-line">
        {result.hasClubs
          ? "Sem novidades nos seus clubes por enquanto."
          : "Leia com amigos quando quiser."}{" "}
        <button className="fit-link" onClick={open}>
          Abrir clubes
        </button>
      </div>
    );
  return (
    <section className="home-pulse aside-card">
      <h2>Pulso dos clubes</h2>
      {result.items.slice(0, 5).map((item) => (
        <article key={item.id}>
          {item.type === "club_progress" ? (
            <p>
              {item.memberName} chegou à pág. {item.page}
            </p>
          ) : item.locked ? (
            <>
              <p>{item.authorName} anotou à frente</p>
              <div className="pulse-redaction" aria-hidden="true">
                <i />
                <i />
              </div>
              <span>Destrava na pág. {item.page} · </span>
            </>
          ) : (
            <>
              <p>
                {item.authorName} · pág. {item.page}
              </p>
              <blockquote>{item.body}</blockquote>
            </>
          )}
          <small>{item.clubName}</small>
        </article>
      ))}
      <button className="fit-link" onClick={open}>
        Ver clubes
      </button>
    </section>
  );
}
