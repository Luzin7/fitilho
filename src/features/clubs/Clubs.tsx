import { useState } from "react";
import type { UserSession } from "@lib/api/types";
import { AuthStory } from "@components/ui/AuthStory";
import { GoogleAuthButton } from "@components/ui/GoogleAuthButton";
import { ClubModals } from "@features/clubs/ClubModals";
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
  userSession, sessionChecked,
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
  userSession: UserSession | null;
  sessionChecked: boolean;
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
  const [guestBannerDismissed, setGuestBannerDismissed] = useState(() => {
    try { return localStorage.getItem("fitilho.club-guest-banner-dismissed") === "1"; } catch { return false; }
  });
  const clubState = useClubs({
    name, userSession, sessionChecked, notify, onSyncBookToShelf, requestedBook, clearRequestedBook, onLogin,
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
      {loading && <p role="status">Carregando…</p>}
      {apiEnabled && !loading && !session && (
        <section className="fit-empty fit-form">
          <h2>Leia junto, sem spoilers</h2>
          {location.pathname.startsWith("/join/") && <p>Entre para aceitar o convite do clube. Depois de entrar com Google, cole o link em Entrar com convite.</p>}
          <AuthStory />
          <GoogleAuthButton />
          <details className="auth-guest-fold"><summary>Entrar só com apelido <span>Fica só neste navegador</span></summary>
            <p>Acesso temporário. Não acompanha em outro aparelho.</p>
            <label>Seu nome<input maxLength={120} value={guestName} onChange={(event) => setGuestName(event.target.value)} /></label>
            <button className="fit-secondary" disabled={!guestName.trim()} onClick={() => void guest()}>Continuar só neste navegador</button>
          </details>
        </section>
      )}
      {(!apiEnabled || session) && (
        <>
          <ClubPushNudge eligible={Boolean(apiEnabled && session && clubs.length > 0)} openSettings={openPushSettings} notify={notify} onExpired={() => { setSession(false); onExpired(); }}>
            <button className="fit-primary" onClick={() => setModal("create")}>
              + Novo clube
            </button>
            <button className="fit-secondary" onClick={() => setModal("join")}>
              Entrar com convite
            </button>
          </ClubPushNudge>
          {apiEnabled && session && userSession?.auth_provider === "guest" && !guestBannerDismissed && <aside className="shelf-auth-card">
            <p>Acesso só neste navegador.</p>
            <div className="shelf-auth-actions"><GoogleAuthButton guest /><button className="icon-button" aria-label="Dispensar aviso de acesso temporário" onClick={() => {
              try { localStorage.setItem("fitilho.club-guest-banner-dismissed", "1"); } catch {}
              setGuestBannerDismissed(true);
            }}>×</button></div>
          </aside>}
          {!apiEnabled && (
            <p>
              Este clube fica neste navegador. Convites e reações compartilhadas
              precisam de conexão.
            </p>
          )}
          {loadError && (
            <div className="form-alert" role="alert">
              Não foi possível carregar os clubes.{" "}
              <button className="fit-secondary" onClick={() => void refresh()}>
                Tentar novamente
              </button>
            </div>
          )}
          {!loadError && clubs.length === 0 && (
            <p>Comece um clube ou entre com um convite.</p>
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
