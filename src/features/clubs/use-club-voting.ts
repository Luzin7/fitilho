import { apiBaseUrl } from "@config/env";
import { clubVotingRequest as api } from "@lib/api/index";
import { useEffect, useRef, useState } from "react";
import { promoteWinningBook, rankCandidates, suggestBookCandidate, toggleCandidateVote } from "@engine";
import type { BookCandidate, ReadingClub } from "@shared/types/club";
import type { LocalClubNote, PersonalBook } from "@features/shelf/model";
import { MissingClubBookError } from "@shared/errors/domain-errors";

export type VoteClub = {
  id: string;
  name: string;
  current_page: number;
  book?: Pick<PersonalBook, "title" | "author" | "totalPages" | "theme">;
  notes?: LocalClubNote[];
  candidates?: BookCandidate[];
  milestone?: { targetPage: number; targetDate: string } | null;
  history?: Array<{ book: PersonalBook; notes: LocalClubNote[] }>;
};
type OnlineCandidate = {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  pitch: string;
  coverTheme: BookCandidate["coverTheme"];
  suggestedBy: string;
  createdAt: string;
  votesCount: number;
  votedByMe: boolean;
};
type Detail = {
  currentPage: number;
  book: {
    title: string;
    author: string;
    totalPages: number;
    coverTheme: BookCandidate["coverTheme"];
  };
  candidates: OnlineCandidate[];
};
const base = (apiBaseUrl() || "").replace(/\/$/, "");
function readerId(): string {
  try {
    const existing = localStorage.getItem("fitilho.reader.id");
    if (existing) return existing;
    const id = crypto.randomUUID();
    localStorage.setItem("fitilho.reader.id", id);
    return id;
  } catch {
    return "leitor-local";
  }
}
function adapter(club: VoteClub): ReadingClub {
  const book = club.book;
  if (!book) throw new MissingClubBookError("Clube sem livro.");
  return {
    id: club.id,
    name: club.name,
    tagline: "",
    book: {
      title: book.title,
      author: book.author,
      totalPages: book.totalPages,
      coverTheme: book.theme,
      editionLabel: "Edição do clube",
    },
    currentPage: club.current_page,
    notes: [],
    candidates: club.candidates || [],
    completedBooks: [],
    createdAtIso: new Date().toISOString(),
  };
}
export function useClubVoting({
  club,
  update,
  notify,
  onPromote,
  onCount,
}: {
  club: VoteClub;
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
  const [online, setOnline] = useState<Detail | null>(null);
  const [adding, setAdding] = useState(false);
  const [reader] = useState(readerId);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const mounted = useRef(true);
  async function refresh(isActive: () => boolean = () => mounted.current) {
    const detail = await api<Detail>(
      `/api/clubs/${encodeURIComponent(club.id)}`,
    );
    if (!isActive()) return null;
    if (!detail) {
      notify("Não foi possível carregar a votação.");
      return null;
    }
    setOnline(detail);
    onCount(detail.candidates.length);
    return detail;
  }
  useEffect(() => {
    let active = true;
    mounted.current = true;
    if (base) void refresh(() => active);
    return () => {
      active = false;
      mounted.current = false;
    };
  }, [club.id]);
  useEffect(() => {
    if (base) return;
    onCount((club.candidates || []).length);
  }, [club.candidates, onCount]);
  async function exclusive(action: () => Promise<void>) {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    try {
      await action();
    } finally {
      busyRef.current = false;
      if (mounted.current) setBusy(false);
    }
  }
  const local = rankCandidates(club.candidates || []).map((candidate) => ({
    id: candidate.id,
    title: candidate.title,
    author: candidate.author,
    totalPages: candidate.totalPages,
    pitch: candidate.pitch,
    coverTheme: candidate.coverTheme,
    suggestedBy: candidate.suggestedBy,
    createdAt: candidate.createdAtIso,
    votesCount: candidate.voterIds.length,
    votedByMe: candidate.voterIds.includes(reader),
  }));
  const candidates = base ? online?.candidates || [] : local;
  async function add(book: PersonalBook, pitch = "") {
    if (base) {
      const result = await api<{ id: string }>(
        `/api/clubs/${encodeURIComponent(club.id)}/candidates`,
        {
          title: book.title,
          author: book.author,
          totalPages: book.totalPages,
          pitch,
          coverTheme: book.theme,
        },
      );
      if (!result) {
        notify("Não foi possível indicar o livro.");
        return;
      }
      await refresh();
      setAdding(false);
      return;
    }
    try {
      const candidate: BookCandidate = {
        id: crypto.randomUUID(),
        title: book.title,
        author: book.author,
        totalPages: book.totalPages,
        pitch,
        coverTheme: book.theme,
        suggestedBy: "Você",
        voterIds: [],
        purchaseUrl: null,
        isAffiliateLink: false,
        createdAtIso: new Date().toISOString(),
      };
      const next = suggestBookCandidate(adapter(club), candidate);
      if (update({ ...club, candidates: next.candidates })) setAdding(false);
    } catch {
      notify("Não foi possível indicar o livro.");
    }
  }
  async function vote(id: string) {
    if (base) {
      if (
        !(await api(
          `/api/clubs/${encodeURIComponent(club.id)}/candidates/${encodeURIComponent(id)}/vote`,
          {},
        ))
      ) {
        notify("Não foi possível registrar o voto.");
        return;
      }
      await refresh();
      return;
    }
    try {
      const next = toggleCandidateVote(adapter(club), id, reader);
      update({ ...club, candidates: next.candidates });
    } catch {
      notify("Não foi possível registrar o voto.");
    }
  }
  async function promoteOnline(candidate: OnlineCandidate) {
    if (
      !(await api(
        `/api/clubs/${encodeURIComponent(club.id)}/candidates/${encodeURIComponent(candidate.id)}/promote`,
        {},
      ))
    ) {
      notify("Não foi possível iniciar a leitura.");
      return;
    }
    const next = await refresh();
    if (!next) return;
    const book = {
      title: next.book.title,
      author: next.book.author,
      totalPages: next.book.totalPages,
      theme: next.book.coverTheme,
      currentPage: next.currentPage,
    };
    update({
      ...club,
      current_page: next.currentPage,
      book,
      milestone: null,
    });
    onPromote(book);
    notify(`Nova leitura iniciada: ${book.title}`);
    return;
  }
  async function promote(candidate: OnlineCandidate) {
    if (
      !window.confirm(
        `Iniciar ${candidate.title} como nova leitura do clube? Sua página voltará para 0 e as anotações atuais ficarão arquivadas.`,
      )
    )
      return;
    if (base) {
      await promoteOnline(candidate);
      return;
    }
    try {
      const next = promoteWinningBook(adapter(club), candidate.id);
      const book = {
        title: next.book.title,
        author: next.book.author,
        totalPages: next.book.totalPages,
        theme: next.book.coverTheme,
        currentPage: 0,
      };
      if (!club.book) throw new MissingClubBookError("Clube sem livro.");
      const oldBook = {
        ...club.book,
        id: crypto.randomUUID(),
        currentPage: club.current_page,
        notes: [],
        createdAt: new Date().toISOString(),
      };
      const promotedBook: PersonalBook = {
        ...book,
        id: crypto.randomUUID(),
        notes: [],
        createdAt: new Date().toISOString(),
      };
      if (
        !update({
          ...club,
          book: promotedBook,
          current_page: 0,
          notes: [],
          milestone: null,
          candidates: next.candidates,
          history: [
            ...(club.history || []),
            { book: oldBook, notes: club.notes || [] },
          ],
        })
      )
        return;
      onPromote(book);
      notify(`Nova leitura iniciada: ${book.title}`);
    } catch {
      notify("Não foi possível iniciar a leitura.");
    }
  }
  const max = Math.max(
    1,
    ...candidates.map((candidate) => candidate.votesCount),
  );
  return { adding, setAdding, busy, candidates, max, exclusive, vote, promote, add };
}
