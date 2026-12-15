import { apiBaseUrl } from "@config/env";
import type { BookCandidate, NoteTone, ReactionKind } from "@shared/types/club";
import type { ClubMemberProgress } from "@shared/types/activity";
import { isLocalClubs, localClubsKey, type PersonalBook } from "@features/shelf/model";

export type Club = {
  id: string;
  name: string;
  invite_code: string;
  current_page: number;
  total_pages?: number;
  book?: Pick<PersonalBook, "title" | "author" | "totalPages" | "theme">;
  notes?: LocalNote[];
  milestone?: { targetPage: number; targetDate: string } | null;
  candidates?: BookCandidate[];
  history?: Array<{ book: PersonalBook; notes: LocalNote[] }>;
  membersProgress?: ClubMemberProgress[];
  membersCount?: number;
  lockedNotesAheadCount?: number;
};
export type LocalNote = { id: string; page: number; body: string; tone?: NoteTone };
export const apiEnabled = Boolean(apiBaseUrl());
export const toneOptions: Array<[NoteTone, string]> = [
  ["trecho", "Trecho"],
  ["reflexao", "Reflexão"],
  ["virada", "Virada"],
  ["sorriso", "Sorriso"],
  ["tocou_fundo", "Tocou fundo"],
];
export const reactions: Array<[ReactionKind, string]> = [
  ["senti_igual", "Senti igual"],
  ["boa_leitura", "Boa leitura"],
  ["marquei", "Marquei"],
];
export function readLocal(): { clubs: Club[]; error: boolean } {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(localClubsKey) || "[]",
    );
    if (!isLocalClubs(value)) return { clubs: [], error: true };
    return { clubs: value, error: false };
  } catch {
    return { clubs: [], error: true };
  }
}
function coverTheme(value: unknown): PersonalBook["theme"] {
  if (
    value === "noturno_tinta" ||
    value === "risografia_terracota" ||
    value === "floresta_classico" ||
    value === "sebo_creme"
  )
    return value;
  return "sebo_creme";
}
export function remoteClubs(rows: Record<string, unknown>[]): Club[] {
  return rows.map((row) => {
    const club = row as Club;
    if (
      typeof row.book_title !== "string" ||
      typeof row.book_author !== "string" ||
      !Number.isSafeInteger(row.total_pages) ||
      Number(row.total_pages) < 1
    )
      return club;
    return {
      ...club,
      book: {
        title: row.book_title,
        author: row.book_author,
        totalPages: Number(row.total_pages),
        theme: coverTheme(row.book_cover_theme),
      },
    };
  });
}
export function inviteCode(value: string): string {
  const match = value.trim().match(/\/join\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : value.trim();
}
export function clubBook(book: PersonalBook) {
  return {
    title: book.title,
    author: book.author,
    totalPages: book.totalPages,
    coverTheme: book.theme,
    editionLabel: "Minha edição",
  };
}
export function milestoneText(page: number, target: number): string {
  if (page >= target) return "Marco alcançado.";
  const remaining = target - page;
  return `${remaining === 1 ? "Falta" : "Faltam"} ${remaining} ${remaining === 1 ? "página" : "páginas"} para o marco.`;
}
