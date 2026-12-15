import { useEffect, useState } from "react";
import { Modal } from "@components/ui/Modal";
import { renderRetrospectivePng } from "@engine/receipt/retrospective-canvas.service";
import type { ReceiptStyleId } from "@shared/types/receipt";
import type { PersonalData } from "@features/shelf/model";
import {
  computeDailyPages,
  computeMonthlyPages,
  computeProfileMemory,
  computeDailyPace,
  computeStreak,
  goalForOwner,
  isRetrospectiveSeason,
  ownerMatches,
  todayLocalDate,
  type ReadingGoal,
} from "@features/shelf/activity";
import { GoalModal } from "@features/shelf/HomeActivity";

export function ProfileMemory({
  data,
  owner,
  saveGoal,
  openLibrary,
  notify,
  today = todayLocalDate(),
}: {
  data: PersonalData;
  owner: string | null;
  saveGoal: (goal: ReadingGoal) => void;
  openLibrary: () => void;
  notify: (message: string) => void;
  today?: string;
}) {
  const [goalOpen, setGoalOpen] = useState(false);
  const [retroOpen, setRetroOpen] = useState(false);
  const [style, setStyle] = useState<ReceiptStyleId>("ficha_biblioteca");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState("");
  const year = Number(today.slice(0, 4));
  const books = data.books.filter((book) => ownerMatches(book, owner));
  const logs = (data.progressLogs || []).filter((log) => ownerMatches(log, owner));
  const days = computeDailyPages(logs);
  const months = computeMonthlyPages(days, year);
  const memory = computeProfileMemory(books, logs, year);
  const goal = goalForOwner(data.goals || {}, year, owner);
  const monthNames = [
    "Janeiro",
    "Fevereiro",
    "Março",
    "Abril",
    "Maio",
    "Junho",
    "Julho",
    "Agosto",
    "Setembro",
    "Outubro",
    "Novembro",
    "Dezembro",
  ];
  useEffect(() => {
    if (!retroOpen) return;
    let active = true;
    let url = "";
    setPreview("");
    void renderRetrospectivePng({
      year,
      pages: memory.pages,
      books: memory.finishedYear,
      longest: memory.longest?.title || "",
      reader: data.name,
      style,
    }).then((blob) => {
      if (!active) return;
      url = URL.createObjectURL(blob);
      setPreview(url);
    }).catch(() => {
      if (active) notify("Não foi possível gerar o cartão.");
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [retroOpen, year, memory.pages, memory.finishedYear, memory.longest?.title, data.name, style, notify]);
  async function download() {
    setBusy(true);
    try {
      const blob = await renderRetrospectivePng({
        year,
        pages: memory.pages,
        books: memory.finishedYear,
        longest: memory.longest?.title || "",
        reader: data.name,
        style,
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `fitilho-retrospectiva-${year}.png`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      notify("Não foi possível gerar o cartão.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="profile-memory">
      {!books.length ? (
        <section className="aside-card">
          <p>
            Sua memória de leitura ganha forma conforme você registra páginas e
            livros concluídos.
          </p>
          <button className="fit-secondary" onClick={openLibrary}>
            Ir para a estante
          </button>
        </section>
      ) : (
        <>
          <section className="aside-card profile-year-card">
            <div className="fit-section">
              <h2>Seu ano em páginas · {year}</h2>
              <button className="fit-secondary" onClick={() => setGoalOpen(true)}>
                {goal?.targetBooks ? "Editar meta" : "Definir meta"}
              </button>
            </div>
            <strong className="profile-pages">
              {memory.pages.toLocaleString("pt-BR")}
            </strong>
            <p>
              páginas lidas ·{" "}
              {computeDailyPace(days, today).toFixed(1).replace(".", ",")}{" "}
              págs/dia · {computeStreak(days, today)}{" "}
              {computeStreak(days, today) === 1
                ? "dia seguido"
                : "dias seguidos"}
            </p>
            {goal?.targetBooks && (
              <p>
                {memory.finishedYear} de {goal.targetBooks} livros
              </p>
            )}
            <div className="monthly-chart" aria-label="Ritmo de leitura mensal">
              {months.map((value, index) => (
                <div
                  key={monthNames[index]}
                  aria-label={`${monthNames[index]}: ${value} páginas`}
                >
                  <span
                    className={
                      value === 0 ? "empty" : index === Number(today.slice(5, 7)) - 1 ? "current" : ""
                    }
                    style={{
                      height: `${Math.max(2, Math.round((value / Math.max(1, ...months)) * 100))}%`,
                    }}
                  />
                  <small>{monthNames[index][0]}</small>
                </div>
              ))}
            </div>
          </section>
          <section className="stats-grid" aria-label="Estatísticas da estante">
            <div>
              <strong>{memory.finishedYear}</strong>
              <span>
                Livros lidos em {year} · {memory.finishedTotal} no total
              </span>
            </div>
            <div>
              <strong>{memory.pages.toLocaleString("pt-BR")}</strong>
              <span>Páginas no ano</span>
            </div>
            <div>
              <strong>
                {memory.average === null
                  ? "Sem notas"
                  : `${memory.average.toFixed(1).replace(".", ",")} / 5`}
              </strong>
              <span>
                {memory.ratedCount === 0
                  ? "Avalie seus livros lidos"
                  : `${memory.ratedCount} ${memory.ratedCount === 1 ? "livro avaliado" : "livros avaliados"}`}
              </span>
            </div>
            <div>
              <strong>{memory.longest?.title || "Sem livro ainda"}</strong>
              <span>
                {memory.longest
                  ? `${memory.longest.totalPages} páginas`
                  : "Conclua sua primeira leitura"}
              </span>
            </div>
          </section>
          {isRetrospectiveSeason(today) && (
            <section className="aside-card retro-teaser">
              <h2>Retrospectiva {year}</h2>
              <p>Um cartão editorial com suas páginas e livros lidos.</p>
              <button
                className="fit-secondary"
                onClick={() => setRetroOpen(true)}
              >
                Ver prévia 9:16
              </button>
            </section>
          )}
        </>
      )}
      {goalOpen && (
        <GoalModal
          year={year}
          goal={goal}
          close={() => setGoalOpen(false)}
          save={saveGoal}
        />
      )}
      {retroOpen && (
        <Modal
          title={`Retrospectiva ${year}`}
          onClose={() => setRetroOpen(false)}
        >
          {preview && (
            <img className="retro-preview" src={preview} alt={`Prévia da retrospectiva ${year}`} />
          )}
          <div className="tone-row">
            {(
              [
                ["ficha_biblioteca", "Ficha de Biblioteca"],
                ["recibo_termico", "Cupom de Livraria"],
                ["zine_risografia", "Zine Risografia"],
              ] as const
            ).map(([id, label]) => (
              <button
                className="tone"
                key={id}
                aria-pressed={style === id}
                onClick={() => setStyle(id)}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            className="fit-primary"
            disabled={busy}
            onClick={() => void download()}
          >
            {busy ? "Gerando..." : "Baixar PNG"}
          </button>
        </Modal>
      )}
    </div>
  );
}
