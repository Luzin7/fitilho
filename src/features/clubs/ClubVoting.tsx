import { Cover } from "@components/ui/Cover";
import { AddBook } from "@features/shelf/AddBook";
import type { PersonalBook } from "@features/shelf/model";
import { useClubVoting, type VoteClub } from "@features/clubs/use-club-voting";

export function ClubVoting({
  club,
  myRole,
  update,
  notify,
  onPromote,
  onCount,
}: {
  club: VoteClub;
  myRole?: "owner" | "member";
  update: (club: VoteClub) => boolean;
  notify: (message: string) => void;
  onPromote: (
    book: Pick<
      PersonalBook,
      "title" | "author" | "totalPages" | "theme" | "currentPage"
    >,
  ) => void;
  onCount: (count: number) => void;
}) {
  const { adding, setAdding, busy, candidates, max, exclusive, vote, promote, add } =
    useClubVoting({ club, update, notify, onPromote, onCount });
  return (
    <section>
      <div className="fit-section">
        <p>Indiquem títulos e votem na próxima leitura.</p>
        <button
          className="fit-primary"
          disabled={busy}
          onClick={() => setAdding(true)}
        >
          + Indicar livro
        </button>
      </div>
      {candidates.length === 0 ? (
        <div className="fit-empty">
          <p>
            Nenhuma indicação ainda. Sugira o primeiro título para o grupo
            votar.
          </p>
          <button
            className="fit-primary"
            disabled={busy}
            onClick={() => setAdding(true)}
          >
            + Indicar primeiro livro
          </button>
        </div>
      ) : (
        <div className="vote-list">
          {candidates.map((candidate, index) => (
            <article className="vote-card" key={candidate.id}>
              <Cover
                title={candidate.title}
                author={candidate.author}
                theme={candidate.coverTheme}
              />
              <div className="vote-body">
                <div className="vote-head">
                  <h3>{candidate.title}</h3>
                  <span
                    className={
                      index === 0 ? "vote-count is-leading" : "vote-count"
                    }
                  >
                    {candidate.votesCount}{" "}
                    {candidate.votesCount === 1 ? "voto" : "votos"}
                  </span>
                </div>
                <p className="vote-meta">
                  {candidate.author} · {candidate.totalPages} págs. · por{" "}
                  {candidate.suggestedBy}
                </p>
                {candidate.pitch && (
                  <p className="vote-pitch">{candidate.pitch}</p>
                )}
                <div className="vote-bar">
                  <i
                    style={{ width: `${(candidate.votesCount / max) * 100}%` }}
                  />
                </div>
                <div className="vote-actions">
                  <button
                    className="fit-secondary"
                    aria-pressed={candidate.votedByMe}
                    disabled={busy}
                    onClick={() => void exclusive(() => vote(candidate.id))}
                  >
                    {candidate.votedByMe ? "Votado ✓" : "Votar"}
                  </button>
                  {myRole === "owner" && <button
                    className="fit-secondary"
                    disabled={busy}
                    onClick={() => void exclusive(() => promote(candidate))}
                  >
                    Iniciar esta leitura
                  </button>}
                </div>
              </div>
            </article>
          ))}
        </div>
      )}
      {adding && (
        <AddBook
          close={() => setAdding(false)}
          add={(book, pitch) => void exclusive(() => add(book, pitch))}
          heading="Indicar próximo livro"
          submitLabel="Adicionar à votação"
          showCurrentPage={false}
          showPitch
        />
      )}
    </section>
  );
}
