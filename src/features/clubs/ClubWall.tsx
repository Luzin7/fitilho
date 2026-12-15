import { RemoveMemberDialog } from "@features/clubs/RemoveMemberDialog";
import { useState } from "react";
import type { ClubMemberProgress } from "@shared/types/activity";
import { ClubMembers } from "@features/clubs/ClubMembers";
import { LocalClubTimeline } from "@features/clubs/LocalClubTimeline";
import { fitilhoApi } from "@engine";
import { Modal } from "@components/ui/Modal";
import { QuickCheckinModal } from "@features/shelf/QuickCheckinModal";
import { MarginComposer, ReadingHero, ReadingRuler } from "@features/shelf/ReadingParts";
import type { PersonalBook } from "@features/shelf/model";
import { ClubCompass } from "@features/clubs/ClubCompass";
import { ClubMilestone } from "@features/clubs/ClubMilestone";
import { ClubPulseFeed } from "@features/clubs/ClubPulseFeed";
import { ClubVoting } from "@features/clubs/ClubVoting";
import { apiEnabled, type Club } from "@features/clubs/club-storage";
import { useClubWall } from "@features/clubs/use-club-wall";

export function ClubWall({
  club,
  update,
  notify,
  back,
  onSyncBookToShelf,
  initialTab,
  onLeave,
  onSyncClubProgress,
}: {
  initialTab: "notes" | "vote";
  club: Club;
  update: (club: Club) => boolean;
  notify: (text: string) => void;
  back: () => void;
  onLeave: () => void;
  onSyncClubProgress: (book: Club["book"], page: number) => void;
  onSyncBookToShelf: (
    book: Pick<
      PersonalBook,
      "title" | "author" | "totalPages" | "currentPage" | "theme"
    >,
  ) => void;
}) {
  const {
    targetPage, setTargetPage, leaveOpen, setLeaveOpen, checkInOpen, setCheckInOpen,
    pulseVersion, setPulseVersion, setDetailVersion, summary, setSummary, localFilter,
    setLocalFilter, targetDate, setTargetDate, milestone, setMilestone, tab, setTab,
    candidateCount, setCandidateCount, setWall, revealed, unlocked, locked,
    progress, save, react, copy, saveMilestone, pins, myRole,
  } = useClubWall({
    club, update, notify, back, onSyncBookToShelf, initialTab, onLeave, onSyncClubProgress,
  });
  const [memberToRemove, setMemberToRemove] = useState<ClubMemberProgress | null>(null);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState("");
  async function confirmRemove() {
    if (!memberToRemove?.userId || removing || myRole !== "owner") return;
    setRemoving(true);
    setRemoveError("");
    const result = await fitilhoApi.removeClubMember(club.id, memberToRemove.userId);
    setRemoving(false);
    if (result.ok) {
      setSummary((current) => ({
        ...current,
        membersProgress: current.membersProgress?.filter((member) => member.userId !== memberToRemove.userId),
        membersCount: Math.max(0, (current.membersCount || 1) - 1),
      }));
      setMemberToRemove(null);
      setDetailVersion((value) => value + 1);
      setPulseVersion((value) => value + 1);
      notify(`${memberToRemove.displayName} foi removido do clube.`);
      return;
    }
    if (result.status === 404) {
      setMemberToRemove(null);
      setDetailVersion((value) => value + 1);
      notify("Este participante já não está no clube.");
      return;
    }
    setRemoveError("Não foi possível remover este participante. Tente novamente.");
  }
  return (
    <main className="fit-main book-page">
      <div className="fit-actions">
        <button className="fit-link" onClick={back}>
          ← Voltar aos clubes
        </button>
        <div className="club-header-actions">
          {apiEnabled && club.invite_code && (
            <button className="fit-secondary" onClick={() => void copy()}>
              Copiar convite
            </button>
          )}
          <button className="fit-secondary is-danger" onClick={() => setLeaveOpen(true)}>
            Sair do clube
          </button>
        </div>
      </div>
      {club.book && (
        <>
          <ReadingHero book={club.book} label={club.name} />
          <button className="fit-primary" onClick={() => setCheckInOpen(true)}>
            + Página
          </button>
          <ClubCompass
            page={club.current_page}
            total={club.book.totalPages}
            members={summary.membersProgress}
            count={summary.membersCount}
          />
          <ClubMembers members={summary.membersProgress || []} manageable={myRole === "owner"} onRemove={(member) => { setRemoveError(""); setMemberToRemove(member); }} />
          <ClubMilestone
            myRole={myRole}
            milestone={milestone}
            targetPage={targetPage}
            setTargetPage={setTargetPage}
            targetDate={targetDate}
            setTargetDate={setTargetDate}
            saveMilestone={saveMilestone}
            page={club.current_page}
            totalPages={club.book.totalPages}
          />
        </>
      )}
      <div className="club-tabs" role="tablist" aria-label="Conteúdo do clube">
        <button
          role="tab"
          aria-selected={tab === "notes"}
          onClick={() => setTab("notes")}
        >
          Anotações
        </button>
        <button
          role="tab"
          aria-selected={tab === "vote"}
          onClick={() => setTab("vote")}
        >
          Próximo livro{candidateCount > 0 ? ` (${candidateCount})` : ""}
        </button>
      </div>
      {tab === "vote" ? (
        <ClubVoting
          myRole={myRole}
          club={club}
          update={(next) => update({ ...club, ...next })}
          notify={notify}
          onCount={setCandidateCount}
          onPromote={(book) => {
            onSyncBookToShelf(book);
            setMilestone(null);
            setDetailVersion((value) => value + 1);
            setPulseVersion((value) => value + 1);
            setWall(null);
            setTab("notes");
            if (apiEnabled) void fitilhoApi.wall(club.id).then(setWall);
          }}
        />
      ) : (
        <>
          {club.book &&
            candidateCount > 0 &&
            club.current_page / club.book.totalPages >= 0.8 && (
              <div className="club-vote-nudge">
                <span>
                  Você já passou de 80% do livro. Escolha a próxima leitura.
                </span>
                <button className="fit-secondary" onClick={() => setTab("vote")}>
                  Ver votação
                </button>
              </div>
            )}
          {club.book && (
            <>
              <ReadingRuler
                page={club.current_page}
                total={club.book.totalPages}
                pins={pins}
                milestone={milestone?.targetPage}
                onChange={(page) => void progress(page)}
              />
            </>
          )}
          <MarginComposer
            page={club.current_page}
            allowQuote={false}
            onSave={(body, tone) => save(body, tone)}
          />
          {apiEnabled ? (
            <ClubPulseFeed
              id={club.id}
              page={club.current_page}
              version={pulseVersion}
            />
          ) : (
            <LocalClubTimeline
              localFilter={localFilter}
              setLocalFilter={setLocalFilter}
              unlocked={unlocked}
              locked={locked}
              revealed={revealed}
              react={react}
            />
          )}
        </>
      )}
      {memberToRemove && <RemoveMemberDialog member={memberToRemove} clubName={club.name} removing={removing}
        error={removeError} close={() => setMemberToRemove(null)} confirm={() => void confirmRemove()} />}
      {leaveOpen && (
        <Modal title="Sair do clube" onClose={() => setLeaveOpen(false)}>
          <p>
            Você deixará de participar deste clube. As anotações compartilhadas
            permanecem no clube.
          </p>
          <div className="modal-actions">
            <button
              className="fit-secondary"
              onClick={() => setLeaveOpen(false)}
            >
              Cancelar
            </button>
            <button className="fit-primary is-danger" onClick={onLeave}>
              Sair do clube
            </button>
          </div>
        </Modal>
      )}
      {checkInOpen && club.book && (
        <QuickCheckinModal
          showFinishPrompt={false}
          publicNote
          book={{
            ...club.book,
            id: club.id,
            currentPage: club.current_page,
            notes: [],
            createdAt: "",
          }}
          close={() => setCheckInOpen(false)}
          finish={() => setCheckInOpen(false)}
          checkIn={async (page, body) => {
            if (!(await progress(page))) return false;
            if (!body) return true;
            return save(body, null, page);
          }}
        />
      )}
    </main>
  );
}
