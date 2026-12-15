import { computeDailyPages, computeDailyPace, computeStreak, computeWeeklyHabit, computeAnnualReadPages, todayLocalDate, type ActivityLog, type ReadingGoal } from "@features/shelf/activity";
import type { PersonalBook } from "@features/shelf/model";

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
  const pages = computeAnnualReadPages(books, logs, year);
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
      <button className="fit-secondary" onClick={onGoal}>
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
