import { ShelfAuthCard } from "@features/shelf/ShelfAuthCard";
import type { UserSession } from "@lib/api/types";
import { useEffect, useState } from "react";
import { fitilhoApi } from "@engine";
import type { ClubPulseResult } from "@shared/types/activity";
import { Cover } from "@components/ui/Cover";
import {
  ClubPulse,
  GoalModal,
  QuickCheckinModal,
  Rhythm,
} from "@features/shelf/HomeActivity";
import {
  readLocalClubs,
  statusLabels,
  type PersonalBook,
  type PersonalData,
  type ReadingStatus,
} from "@features/shelf/model";
import {
  computeDailyPages,
  computeDailyPace,
  goalForOwner,
  ownerMatches,
  todayLocalDate,
  type ReadingGoal,
} from "@features/shelf/activity";

function localPulse(): ClubPulseResult {
  try {
    const clubs = readLocalClubs();
    return {
      ok: true,
      hasClubs: clubs.length > 0,
      items: clubs
        .flatMap((club) =>
          club.notes.map((note) =>
            note.page > club.current_page
              ? {
                  type: "club_note" as const,
                  locked: true as const,
                  id: note.id,
                  clubId: club.id,
                  clubName: club.name,
                  bookTitle: club.book.title,
                  authorName: "Leitor",
                  page: note.page,
                  createdAt: "",
                }
              : {
                  type: "club_note" as const,
                  locked: false as const,
                  id: note.id,
                  clubId: club.id,
                  clubName: club.name,
                  bookTitle: club.book.title,
                  authorName: "Leitor",
                  page: note.page,
                  body: note.body,
                  tone: note.tone || null,
                  createdAt: "",
                },
          ),
        )
        .slice(0, 5),
    };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}
export function Library({
  data,
  session, sessionChecked,
  add,
  open,
  sample,
  checkIn,
  saveGoal,
  connected,
  activeOwner,
  openClubs,
  finish,
}: {
  data: PersonalData;
  session: UserSession | null;
  sessionChecked: boolean;
  add: () => void;
  open: (id: string) => void;
  sample: () => void;
  checkIn: (input: {
    id: string;
    page: number;
    body: string;
  }) => Promise<boolean>;
  saveGoal: (goal: ReadingGoal) => void;
  connected: boolean;
  activeOwner: string | null;
  openClubs: () => void;
  finish: (id: string) => void;
}) {
  const { name } = data;
  const books = data.books.filter((book) => ownerMatches(book, activeOwner));
  const [filter, setFilter] = useState<ReadingStatus | "all">("all");
  const [checking, setChecking] = useState<PersonalBook | null>(null);
  const [goalOpen, setGoalOpen] = useState(false);
  const [pulse, setPulse] = useState<ClubPulseResult | null>(null);
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    if (!connected) {
      setPulse(localPulse());
      return;
    }
    setPulse(null);
    void fitilhoApi.clubPulse().then((result) => {
      if (active) setPulse(result);
    });
    return () => {
      active = false;
    };
  }, [connected, revision]);
  const today = todayLocalDate();
  const year = Number(today.slice(0, 4));
  const goal = goalForOwner(data.goals || {}, year, activeOwner);
  const logs = (data.progressLogs || []).filter((log) =>
    ownerMatches(log, activeOwner),
  );
  const completed = books.filter(
    (book) =>
      ownerMatches(book, activeOwner) &&
      book.status === "finished" &&
      book.finishedAt?.startsWith(String(year)),
  ).length;
  const pace =
    Math.round(computeDailyPace(computeDailyPages(logs), today) * 10) / 10;
  const reading = books.filter(
    (book) => (book.status || "reading") === "reading",
  );
  const visible = books.filter(
    (book) => filter === "all" || (book.status || "reading") === filter,
  );
  return (
    <main className="fit-main">
      <div className="fit-section library-heading">
        <h1>Olá{name ? `, ${name}` : ""}.</h1>
        {books.length > 0 && <button className="fit-primary shelf-add" onClick={add}>+ Novo livro</button>}
      </div>
      <ShelfAuthCard session={session} sessionChecked={sessionChecked} />
      {books.length === 0 ? (
        <div className="fit-empty">
          <h2>Qual livro abre hoje?</h2>
          <p>Sua estante começa aqui.</p>
          <button className="fit-primary" onClick={add}>
            Adicionar primeiro livro
          </button>
          <button className="fit-secondary" onClick={sample}>
            Ver exemplo
          </button>
        </div>
      ) : (
        <>
          <Rhythm
            logs={logs}
            books={books.filter((book) => ownerMatches(book, activeOwner))}
            goal={goal}
            onGoal={() => setGoalOpen(true)}
          />
          <div className="home-grid">
            <section className="home-reading">
              <h2>Lendo agora</h2>
              {!reading.length && (
                <div>
                  <p>Nenhuma leitura em andamento agora.</p>
                  <button
                    className="fit-secondary"
                    onClick={() => {
                      const want = books.find(
                        (book) => book.status === "want_to_read",
                      );
                      if (want) {
                        open(want.id);
                        return;
                      }
                      add();
                    }}
                  >
                    {books.some((book) => book.status === "want_to_read")
                      ? "Começar um livro de Quero ler"
                      : "+ Novo livro"}
                  </button>
                </div>
              )}
              {reading.map((book) => (
                <article className="home-reading-card" key={book.id}>
                  <button
                    className="home-open"
                    onClick={() => open(book.id)}
                    aria-label={`Abrir ${book.title}`}
                  >
                    <Cover
                      title={book.title}
                      author={book.author}
                      theme={book.theme}
                    />
                    <span>
                      <strong>{book.title}</strong>
                      <span>{book.author}</span>
                      <small>
                        pág. {book.currentPage} de {book.totalPages} ·{" "}
                        {Math.round((book.currentPage / book.totalPages) * 100)}
                        %
                      </small>
                    </span>
                  </button>
                  <div
                    className="home-reading-progress"
                    role="progressbar"
                    aria-label={`Progresso de ${book.title}`}
                    aria-valuemin={0}
                    aria-valuemax={book.totalPages}
                    aria-valuenow={book.currentPage}
                  >
                    <span
                      style={{
                        width: `${Math.min(100, Math.max(0, (book.currentPage / book.totalPages) * 100))}%`,
                      }}
                    />
                  </div>
                  {book.notes.length > 0 &&
                    (() => {
                      const latest = book.notes.reduce((a, b) =>
                        a.createdAt >= b.createdAt ? a : b,
                      );
                      return (
                        <p className="home-note-preview">
                          pág. {latest.page} · {latest.body}
                        </p>
                      );
                    })()}
                  <div className="home-card-footer">
                    <button className="fit-secondary" onClick={() => open(book.id)}>
                      Abrir livro
                    </button>
                    <button
                      className="fit-primary"
                      aria-label={`${book.currentPage === book.totalPages ? "Concluir leitura de" : "Registrar página em"} ${book.title}`}
                      onClick={() =>
                        book.currentPage === book.totalPages
                          ? finish(book.id)
                          : setChecking(book)
                      }
                    >
                      {book.currentPage === book.totalPages
                        ? "Concluir leitura"
                        : "+ Página"}
                    </button>
                  </div>
                </article>
              ))}
            </section>
            <section className="home-shelf">
              <h2>Na estante</h2>
              <div
                className="shelf-tabs"
                aria-label="Filtrar estante"
                tabIndex={0}
              >
                {(
                  ["all", "want_to_read", "finished", "abandoned"] as const
                ).map((item) => (
                  <button
                    key={item}
                    aria-pressed={filter === item}
                    onClick={() => setFilter(item)}
                  >
                    {item === "all" ? "Na estante" : statusLabels[item]} (
                    {
                      books.filter(
                        (book) => item === "all" || book.status === item,
                      ).length
                    }
                    )
                  </button>
                ))}
              </div>
              <div className="home-compact-list">
                {visible.map((book) => (
                  <button
                    className="home-compact"
                    key={book.id}
                    onClick={() => open(book.id)}
                  >
                    <Cover
                      title={book.title}
                      author={book.author}
                      theme={book.theme}
                      className="cover-mini"
                    />
                    <span>
                      <strong>{book.title}</strong>
                      <span>{book.author}</span>
                      <small>
                        {statusLabels[book.status || "reading"]} ·{" "}
                        {book.totalPages} págs
                      </small>
                    </span>
                  </button>
                ))}
              </div>
            </section>
            <aside className="home-rail">
              <div className="home-goal-card aside-card">
                <h2>Meta e ritmo</h2>
                <p>
                  {goal?.targetBooks
                    ? `${completed} de ${goal.targetBooks} livros`
                    : `Sem meta para ${year} ainda.`}
                </p>
                {goal?.targetBooks && (
                  <div
                    className="home-goal-progress"
                    role="progressbar"
                    aria-label="Progresso da meta anual"
                    aria-valuemin={0}
                    aria-valuemax={goal.targetBooks}
                    aria-valuenow={Math.min(completed, goal.targetBooks)}
                  >
                    <span
                      style={{
                        width: `${Math.min(100, (completed / goal.targetBooks) * 100)}%`,
                      }}
                    />
                  </div>
                )}
                <p>
                  {pace.toLocaleString("pt-BR")} págs/dia · média dos últimos 7
                  dias
                </p>
                <button className="fit-secondary" onClick={() => setGoalOpen(true)}>
                  {goal?.targetBooks
                    ? "Editar meta"
                    : `Definir meta de ${year}`}
                </button>
              </div>
              <ClubPulse
                result={pulse}
                retry={() => setRevision((value) => value + 1)}
                open={openClubs}
              />
            </aside>
          </div>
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
      {checking && (
        <QuickCheckinModal
          book={books.find((book) => book.id === checking.id) || checking}
          close={() => setChecking(null)}
          checkIn={(page, body) => checkIn({ id: checking.id, page, body })}
          finish={() => {
            setChecking(null);
            finish(checking.id);
          }}
        />
      )}
    </main>
  );
}
