import { useEffect, useRef, useState } from "react";
import { fitilhoApi, getPublicAppUrl, type WallResponse } from "@engine";
import type { ReactionKind } from "@shared/types/club";
import type { PersonalBook, Tone } from "@features/shelf/model";
import { apiEnabled, toneOptions, type Club } from "@features/clubs/club-storage";

export function useClubWall({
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
  const [role, setRole] = useState<{ clubId: string; value: "owner" | "member" } | null>(null);
  const myRole = apiEnabled ? (role?.clubId === club.id ? role.value : undefined) : "owner";
  const [targetPage, setTargetPage] = useState("");
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [checkInOpen, setCheckInOpen] = useState(false);
  const [pulseVersion, setPulseVersion] = useState(0);
  const [detailVersion, setDetailVersion] = useState(0);
  const [summary, setSummary] = useState({
    membersProgress: club.membersProgress,
    membersCount: club.membersCount,
    lockedNotesAheadCount: club.lockedNotesAheadCount,
  });
  const [localFilter, setLocalFilter] = useState<"all" | "notes" | "locked">(
    "all",
  );
  const [targetDate, setTargetDate] = useState("");
  const [milestone, setMilestone] = useState(club.milestone || null);
  const [tab, setTab] = useState<"notes" | "vote">(initialTab);
  const [candidateCount, setCandidateCount] = useState(
    club.candidates?.length || 0,
  );
  const [wall, setWall] = useState<WallResponse | null>(null);
  const [revealed, setRevealed] = useState<{ from: number; to: number } | null>(
    null,
  );
  const previousPage = useRef(club.current_page);
  useEffect(() => {
    if (club.current_page <= previousPage.current) {
      setRevealed(null);
      previousPage.current = club.current_page;
      return;
    }
    setRevealed({ from: previousPage.current, to: club.current_page });
    previousPage.current = club.current_page;
  }, [club.current_page]);
  useEffect(() => {
    if (!apiEnabled) return;
    let active = true;
    void fitilhoApi.clubDetail(club.id).then((detail) => {
      if (!active) return;
      if (!detail) {
        setRole(null);
        notify("Não foi possível carregar as indicações.");
        return;
      }
      setRole({ clubId: club.id, value: detail.myRole });
      if (Array.isArray(detail.candidates))
        setCandidateCount(detail.candidates.length);
      setMilestone(detail.milestone || null);
      setSummary({
        membersProgress: detail.membersProgress,
        membersCount: detail.membersCount,
        lockedNotesAheadCount: detail.lockedNotesAheadCount,
      });
    });
    return () => {
      active = false;
    };
  }, [club.id, notify, detailVersion]);
  useEffect(() => {
    let active = true;
    if (apiEnabled)
      void fitilhoApi.wall(club.id).then((result) => {
        if (!active) return;
        if (!result) notify("Não foi possível carregar o mural.");
        setWall(result);
      });
    return () => {
      active = false;
    };
  }, [club.id, notify]);
  const notes = club.notes || [];
  const unlocked = apiEnabled
    ? wall?.unlocked || []
    : notes.filter((note) => note.page <= club.current_page);
  const locked = apiEnabled
    ? wall?.lockedTeasers || []
    : notes
        .filter((note) => note.page > club.current_page)
        .map((note) => ({ page: note.page, count: 1 }));
  async function progress(page: number) {
    if (apiEnabled) {
      const result = await fitilhoApi.progress(club.id, page);
      if (!result) {
        notify("Não foi possível atualizar a página.");
        return false;
      }
      setWall(result);
    }
    if (!update({ ...club, current_page: page })) return false;
    if (apiEnabled) setDetailVersion((value) => value + 1);
    if (page > club.current_page) onSyncClubProgress(club.book, page);
    return true;
  }
  async function save(
    body: string,
    tone: Tone | null,
    page = club.current_page,
  ): Promise<boolean> {
    const mapped = toneOptions.find(([, label]) => label === tone)?.[0];
    if (apiEnabled) {
      const result = await fitilhoApi.clubNote(club.id, {
        page,
        body,
        ...(mapped ? { tone: mapped } : {}),
      });
      if (!result) {
        notify("Não foi possível guardar a nota.");
        return false;
      }
      const next = await fitilhoApi.wall(club.id);
      if (next) setWall(next);
      if (!next) notify("Nota guardada; não foi possível atualizar o mural.");
      setPulseVersion((value) => value + 1);
      return true;
    }
    return update({
      ...club,
      current_page: page,
      notes: [
        ...notes,
        {
          id: crypto.randomUUID(),
          page,
          body,
          ...(mapped ? { tone: mapped } : {}),
        },
      ],
    });
  }
  async function react(id: string, kind: ReactionKind) {
    if (!apiEnabled) {
      notify("Reações compartilhadas precisam de conexão.");
      return;
    }
    if (!(await fitilhoApi.react(club.id, id, kind))) {
      notify("Não foi possível registrar a reação.");
      return;
    }
    notify("Reação registrada.");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${getPublicAppUrl()}/join/${club.invite_code}`,
      );
      notify("Link de convite copiado.");
    } catch {
      notify("Não foi possível copiar o convite.");
    }
  }
  async function saveMilestone(clear = false) {
    const target = Number(targetPage);
    if (
      !clear &&
      (!Number.isInteger(target) ||
        target < 1 ||
        !club.book ||
        target > club.book.totalPages ||
        !/^\d{4}-\d{2}-\d{2}$/.test(targetDate) ||
        Number.isNaN(Date.parse(`${targetDate}T12:00:00`)))
    ) {
      notify("Confira a página e a data do marco.");
      return;
    }
    const next = clear ? null : { targetPage: target, targetDate };
    if (apiEnabled) {
      const saved = await fitilhoApi.saveMilestone(
        club.id,
        clear ? { clear: true } : next!,
      );
      if (!saved) {
        notify("Não foi possível atualizar o marco.");
        return;
      }
    }
    if (!update({ ...club, milestone: next })) return;
    setMilestone(next);
    notify(clear ? "Marco removido." : "Marco de leitura guardado.");
  }
  const pins = [
    ...unlocked.map((note) => ({ page: Number(note.page), locked: false })),
    ...locked.map((note) => ({
      page: note.page,
      locked: true,
      count: note.count,
    })),
  ];
  return {
    targetPage, setTargetPage, leaveOpen, setLeaveOpen, checkInOpen, setCheckInOpen,
    pulseVersion, setPulseVersion, setDetailVersion, summary, setSummary, localFilter,
    setLocalFilter, targetDate, setTargetDate, milestone, setMilestone, tab, setTab,
    candidateCount, setCandidateCount, setWall, revealed, unlocked, locked,
    progress, save, react, copy, saveMilestone, pins, myRole,
  };
}
