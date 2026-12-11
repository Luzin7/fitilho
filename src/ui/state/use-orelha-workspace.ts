import { useEffect, useRef, useState } from "react";
import {
  decodeClubShare,
  findNewlyUnlockedNoteIds,
  IndexedDbClubRepository,
  InMemoryClubRepository,
  mergeSharedClub,
  seedDemoWorkspace,
  updateCurrentPage,
} from "@engine";
import { isValidWorkspace } from "@engine/storage/validate-workspace";
import type { ReadingClub, WorkspaceState } from "@shared/types/club";
import type { ClubRepository } from "@shared/types/repository";

export function useOrelhaWorkspace() {
  const [workspace, setWorkspace] = useState<WorkspaceState | null>(null);
  const [notice, setNotice] = useState("");
  const [newlyUnlocked, setNewlyUnlocked] = useState<string[]>([]);
  const repository = useRef<ClubRepository>(new IndexedDbClubRepository());
  const writes = useRef<Promise<void>>(Promise.resolve());
  useEffect(() => {
    let active = true;
    function applySharedClub(state: WorkspaceState): WorkspaceState {
      if (!location.hash.startsWith("#clube=")) return state;
      {
        try {
          const merged = mergeSharedClub(
            state,
            decodeClubShare(location.hash).club,
          );
          state = merged.workspace;
          if (active)
            setNotice(
              (previous) =>
                `${previous ? `${previous} ` : ""}Clube recebido. Sua página foi preservada em ${merged.preservedLocalPage}.`,
            );
        } catch {
          if (active)
            setNotice(
              (previous) =>
                `${previous ? `${previous} ` : ""}Este link de clube chegou incompleto. Peça o link novamente no WhatsApp.`,
            );
        }
        history.replaceState(null, "", location.pathname + location.search);
      }
      return state;
    }
    async function hydrate() {
      let state: WorkspaceState;
      try {
        const saved = await repository.current.loadWorkspace();
        state = saved && isValidWorkspace(saved) ? saved : seedDemoWorkspace();
        if (saved != null && !isValidWorkspace(saved) && active)
          setNotice(
            "Os dados salvos estão corrompidos. A demonstração foi carregada.",
          );
      } catch {
        repository.current = new InMemoryClubRepository();
        state = seedDemoWorkspace();
        if (active)
          setNotice(
            "Não foi possível acessar o armazenamento. Alterações ficam apenas nesta sessão.",
          );
      }
      state = applySharedClub(state);
      if (active) setWorkspace(state);
    }
    void hydrate();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!workspace) return;
    writes.current = writes.current
      .catch(() => {})
      .then(() => repository.current.saveWorkspace(workspace))
      .catch(() => {
        setNotice("Não foi possível salvar as alterações neste navegador.");
      });
  }, [workspace]);
  const club = workspace?.clubs.find(
    (item) => item.id === workspace.activeClubId,
  );
  function changeClub(next: ReadingClub) {
    setWorkspace((current) =>
      current
        ? {
            ...current,
            clubs: current.clubs.map((item) =>
              item.id === next.id ? next : item,
            ),
          }
        : current,
    );
  }
  function changePage(page: number) {
    if (!club || !Number.isFinite(page)) return;
    const next = Math.max(0, Math.min(club.book.totalPages, page));
    const ids = findNewlyUnlockedNoteIds(club, club.currentPage, next);
    setNewlyUnlocked(ids);
    if (ids.length)
      setNotice(
        `${ids.length} ${ids.length === 1 ? "novo surto destravado" : "novos surtos destravados"}.`,
      );
    changeClub(updateCurrentPage(club, next));
  }
  return {
    workspace,
    setWorkspace,
    club,
    changeClub,
    changePage,
    notice,
    setNotice,
    newlyUnlocked,
  };
}
