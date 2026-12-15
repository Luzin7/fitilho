import { ClubModals } from "@features/clubs/ClubModals";
import { apiBaseUrl } from "@config/env";
import { fitilhoApi } from "@engine";
import { Cover } from "@components/ui/Cover";
import type { PersonalBook } from "@features/shelf/model";
import { ClubCompass } from "@features/clubs/ClubCompass";
import { ClubPushNudge } from "@features/clubs/ClubPushNudge";
import { ClubWall } from "@features/clubs/ClubWall";
import { apiEnabled, type Club } from "@features/clubs/club-storage";
import { useClubs } from "@features/clubs/use-clubs";

export function Clubs({
  name,
  notify,
  onSyncBookToShelf,
  requestedBook,
  clearRequestedBook,
  onLogin,
  onSyncClubProgress,
  requestedClubId,
  clearRequestedClubId,
  openPushSettings,
  onExpired,
}: {
  requestedClubId: string | null;
  clearRequestedClubId: () => void;
  openPushSettings: () => void;
  onExpired: () => void;
  onLogin: () => void;
  requestedBook: PersonalBook | null;
  clearRequestedBook: () => void;
  name: string;
  onSyncClubProgress: (book: Club["book"], page: number) => void;
  notify: (value: string) => void;
  onSyncBookToShelf: (
    book: Pick<
      PersonalBook,
      "title" | "author" | "totalPages" | "currentPage" | "theme"
    >,
  ) => void;
}) {
  const clubState = useClubs({
    name, notify, onSyncBookToShelf, requestedBook, clearRequestedBook, onLogin,
    onSyncClubProgress, requestedClubId, clearRequestedClubId, openPushSettings, onExpired,
  });
  const {
    targetTab, setTargetTab, clubs, setClubs, setActive, setModal,
    guestName, setGuestName, session, setSession, loading, loadError, refresh,
    persist, update, guest, selected,
  } = clubState;
  if (selected)
    return (
      <ClubWall
        key={selected.id}
        club={selected}
        update={update}
        notify={notify}
        back={() => {
          setActive("");
          if (apiEnabled) void refresh();
        }}
        onSyncBookToShelf={onSyncBookToShelf}
        initialTab={targetTab}
        onSyncClubProgress={onSyncClubProgress}
        onLeave={() =>
          void (async () => {
            if (apiEnabled && !(await fitilhoApi.leaveClub(selected.id))) {
              notify("Não foi possível sair do clube.");
              return;
            }
            const next = clubs.filter((club) => club.id !== selected.id);
            if (!apiEnabled && !persist(next)) return;
            setClubs(next);
            setActive("");
            notify("Você saiu do clube.");
          })()
        }
      />
    );
  return (
    <main className="fit-main">
      <h1>Clubes</h1>
      <p>Leia com amigos quando quiser.</p>
      {loading && <p role="status">Carregando…</p>}
      {apiEnabled && !loading && !session && (
        <section className="fit-empty fit-form">
          <h2>Leia no mesmo compasso, sem spoilers</h2>
          <a
            className="fit-primary"
            href={`${apiBaseUrl().replace(/\/$/, "")}/api/auth/google`}
          >
            Entrar com Google
          </a>
          <p>ou entre com apelido</p>
          <label>
            Nome ou apelido
            <input
              maxLength={120}
              value={guestName}
              onChange={(event) => setGuestName(event.target.value)}
            />
          </label>
          <button
            className="fit-secondary"
            disabled={!guestName.trim()}
            onClick={() => void guest()}
          >
            Entrar
          </button>
        </section>
      )}
      {(!apiEnabled || session) && (
        <>
          <div className="fit-actions club-hub-actions">
            <button className="fit-primary" onClick={() => setModal("create")}>
              + Novo clube
            </button>
            <button className="fit-secondary" onClick={() => setModal("join")}>
              Entrar com convite
            </button>
          </div>
          {!apiEnabled && (
            <p>
              Este clube fica neste navegador. Convites e reações compartilhadas
              precisam de conexão.
            </p>
          )}
          {loadError && (
            <div className="form-alert" role="alert">
              Não foi possível carregar os clubes.{" "}
              <button className="fit-link" onClick={() => void refresh()}>
                Tentar novamente
              </button>
            </div>
          )}
          {!loadError && clubs.length === 0 && (
            <p>Comece um clube para ler junto.</p>
          )}
          <div className="club-cards">
            {clubs.map((club) => (
              <article className="club-card-entry" key={club.id}>
                {club.book && (
                  <Cover
                    title={club.book.title}
                    author={club.book.author}
                    theme={club.book.theme}
                  />
                )}
                <div className="club-card-content">
                  <div className="club-card-heading">
                    <strong>{club.name}</strong>
                    <span>{club.book?.title}</span>
                  </div>
                  {club.book && (
                    <ClubCompass
                      page={club.current_page}
                      total={club.book.totalPages}
                      members={club.membersProgress}
                      count={club.membersCount}
                    />
                  )}
                  <div className="club-card-footer">
                    <small>
                      {club.lockedNotesAheadCount
                        ? `${club.lockedNotesAheadCount} ${club.lockedNotesAheadCount === 1 ? "nota trancada" : "notas trancadas"} à frente`
                        : "Sem novidades hoje"}
                    </small>
                    {club.milestone && (
                      <small>
                        Marco · pág. {club.milestone.targetPage} até{" "}
                        {club.milestone.targetDate
                          .split("-")
                          .reverse()
                          .slice(0, 2)
                          .join("/")}
                      </small>
                    )}
                    <button
                      className="fit-secondary"
                      onClick={() => {
                        setTargetTab("notes");
                        setActive(club.id);
                        window.scrollTo(0, 0);
                      }}
                    >
                      Abrir clube
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {apiEnabled && session && clubs.length > 0 && (
            <ClubPushNudge
              openSettings={openPushSettings}
              notify={notify}
              onExpired={() => {
                setSession(false);
                onExpired();
              }}
            />
          )}
        </>
      )}
      <ClubModals
        state={clubState}
        requestedBook={requestedBook}
        clearRequestedBook={clearRequestedBook}
      />
    </main>
  );
}
