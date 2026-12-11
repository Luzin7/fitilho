import type { BookCandidate, ReadingClub } from "@shared/types/club";
import {
  CandidateNotFoundError,
  OrelhaDomainError,
} from "@shared/errors/domain-errors";
import { validateHttpsUrl } from "@shared/utils/url";
import { isValidBookDetails } from "@engine/storage/validate-workspace";
export function suggestBookCandidate(
  club: ReadingClub,
  candidate: BookCandidate,
): ReadingClub {
  if (
    !isValidBookDetails(candidate) ||
    club.candidates.some((item) => item.id === candidate.id)
  )
    throw new OrelhaDomainError("Livro inválido.");
  const purchaseUrl = candidate.purchaseUrl
    ? validateHttpsUrl(candidate.purchaseUrl)
    : null;
  return {
    ...club,
    candidates: [...club.candidates, { ...candidate, purchaseUrl }],
  };
}
export function toggleCandidateVote(
  club: ReadingClub,
  candidateId: string,
  readerId: string,
): ReadingClub {
  if (!readerId.trim()) throw new OrelhaDomainError("Leitor inválido.");
  const target = club.candidates.find(
    (candidate) => candidate.id === candidateId,
  );
  if (!target) throw new CandidateNotFoundError("Livro não encontrado.");
  const alreadyVoted = target.voterIds.includes(readerId);
  return {
    ...club,
    candidates: club.candidates.map((candidate) => ({
      ...candidate,
      voterIds: [
        ...candidate.voterIds.filter((id) => id !== readerId),
        ...(candidate.id === candidateId && !alreadyVoted ? [readerId] : []),
      ],
    })),
  };
}
export function rankCandidates(candidates: BookCandidate[]): BookCandidate[] {
  return [...candidates].sort(
    (a, b) =>
      b.voterIds.length - a.voterIds.length ||
      a.createdAtIso.localeCompare(b.createdAtIso) ||
      a.id.localeCompare(b.id),
  );
}
export function promoteWinningBook(
  club: ReadingClub,
  candidateId: string,
  finishedAtIso = new Date().toISOString(),
): ReadingClub {
  const candidate = club.candidates.find((item) => item.id === candidateId);
  if (!candidate) throw new CandidateNotFoundError("Livro não encontrado.");
  return {
    ...club,
    book: {
      title: candidate.title,
      author: candidate.author,
      totalPages: candidate.totalPages,
      editionLabel: "Edição do clube",
      coverTheme: candidate.coverTheme,
    },
    currentPage: 0,
    notes: [],
    candidates: [],
    completedBooks: [
      ...club.completedBooks,
      {
        id: crypto.randomUUID(),
        title: club.book.title,
        author: club.book.author,
        totalPages: club.book.totalPages,
        finishedAtIso,
        notesCount: club.notes.length,
      },
    ],
  };
}
