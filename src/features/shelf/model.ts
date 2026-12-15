import type { ActivityLog, ReadingGoal } from "@features/shelf/activity";
import type { CoverThemeId } from "@shared/types/club";
import type { BookRating } from "@shared/types/receipt";
export type Tone = "Trecho" | "Reflexão" | "Virada" | "Sorriso" | "Tocou fundo";
export interface PersonalNote {
  id: string;
  page: number;
  body: string;
  tone: Tone | null;
  quote: boolean;
  createdAt: string;
  remoteId?: string;
}
export type ReadingStatus =
  "want_to_read" | "reading" | "finished" | "abandoned";
export const statusLabels: Record<ReadingStatus, string> = {
  want_to_read: "Quero ler",
  reading: "Lendo",
  finished: "Lido",
  abandoned: "Abandonei",
};
export interface PersonalBook {
  id: string;
  title: string;
  author: string;
  editionLabel?: string;
  totalPages: number;
  currentPage: number;
  theme: CoverThemeId;
  notes: PersonalNote[];
  createdAt: string;
  rating?: BookRating | null;
  remoteId?: string;
  syncOwner?: string;
  syncPending?: boolean;
  deletedNoteIds?: string[];
  status?: ReadingStatus;
  startedAt?: string;
  finishedAt?: string | null;
}
export interface PersonalData {
  version: 1;
  name: string;
  theme: "day" | "night";
  books: PersonalBook[];
  progressLogs?: ActivityLog[];
  goals?: Record<string, ReadingGoal>;
  deletedSoloIds?: string[];
  deletedSoloOwners?: Record<string, string>;
}
export const emptyData: PersonalData = {
  version: 1,
  name: "",
  theme: "day",
  books: [],
};
export const tones: Tone[] = [
  "Trecho",
  "Reflexão",
  "Virada",
  "Sorriso",
  "Tocou fundo",
];
function isActivityLog(value: ActivityLog): boolean {
  return (
    Boolean(value) &&
    typeof value.id === "string" &&
    (value.bookId === null || typeof value.bookId === "string") &&
    /^\d{4}-\d{2}-\d{2}$/.test(value.localDate) &&
    Number.isSafeInteger(value.fromPage) &&
    Number.isSafeInteger(value.toPage) &&
    Number.isSafeInteger(value.pagesDelta) &&
    typeof value.recordedAt === "string" &&
    (value.noteId === undefined || typeof value.noteId === "string")
  );
}
function isGoal(goal: ReadingGoal): boolean {
  return (
    Boolean(goal) &&
    Number.isInteger(goal.year) &&
    (goal.targetBooks === null ||
      (Number.isInteger(goal.targetBooks) &&
        goal.targetBooks >= 1 &&
        goal.targetBooks <= 1000)) &&
    (goal.targetPages == null ||
      (Number.isInteger(goal.targetPages) &&
        goal.targetPages >= 1 &&
        goal.targetPages <= 500000)) &&
    typeof goal.updatedAt === "string"
  );
}
export function isPersonalData(value: unknown): value is PersonalData {
  if (!value || typeof value !== "object") return false;
  const data = value as PersonalData;
  if (
    data.version !== 1 ||
    typeof data.name !== "string" ||
    !["day", "night"].includes(data.theme) ||
    !Array.isArray(data.books) ||
    (data.deletedSoloIds !== undefined &&
      (!Array.isArray(data.deletedSoloIds) ||
        !data.deletedSoloIds.every((id) => typeof id === "string")))
  )
    return false;
  if (
    data.progressLogs !== undefined &&
    (!Array.isArray(data.progressLogs) ||
      !data.progressLogs.every(isActivityLog))
  )
    return false;
  if (
    data.goals !== undefined &&
    (!data.goals ||
      typeof data.goals !== "object" ||
      Array.isArray(data.goals) ||
      !Object.values(data.goals).every(isGoal))
  )
    return false;
  if (
    data.deletedSoloOwners !== undefined &&
    (!data.deletedSoloOwners ||
      typeof data.deletedSoloOwners !== "object" ||
      Array.isArray(data.deletedSoloOwners) ||
      !Object.values(data.deletedSoloOwners).every(
        (owner) => typeof owner === "string",
      ))
  )
    return false;
  return data.books.every(
    (book) =>
      typeof book.id === "string" &&
      typeof book.title === "string" &&
      typeof book.author === "string" &&
      (book.editionLabel === undefined ||
        (typeof book.editionLabel === "string" &&
          book.editionLabel.length <= 120)) &&
      (book.rating == null ||
        (typeof book.rating === "number" &&
          book.rating >= 0.5 &&
          book.rating <= 5 &&
          Math.round(book.rating * 2) === book.rating * 2)) &&
      (book.remoteId === undefined || typeof book.remoteId === "string") &&
      (book.status === undefined ||
        ["want_to_read", "reading", "finished", "abandoned"].includes(
          book.status,
        )) &&
      (book.startedAt === undefined ||
        (typeof book.startedAt === "string" &&
          !Number.isNaN(Date.parse(book.startedAt)))) &&
      (book.finishedAt == null ||
        (typeof book.finishedAt === "string" &&
          !Number.isNaN(Date.parse(book.finishedAt)))) &&
      Number.isSafeInteger(book.totalPages) &&
      book.totalPages > 0 &&
      Number.isSafeInteger(book.currentPage) &&
      book.currentPage >= 0 &&
      book.currentPage <= book.totalPages &&
      [
        "sebo_creme",
        "noturno_tinta",
        "risografia_terracota",
        "floresta_classico",
      ].includes(book.theme) &&
      Array.isArray(book.notes) &&
      book.notes.every(
        (note) =>
          typeof note.id === "string" &&
          typeof note.body === "string" &&
          Number.isInteger(note.page) &&
          note.page >= 0 &&
          note.page <= book.totalPages &&
          typeof note.createdAt === "string" &&
          (note.tone === null || tones.includes(note.tone)) &&
          typeof note.quote === "boolean",
      ),
  );
}

export const localClubsKey = "fitilho.clubs.v1";
export interface LocalClubNote {
  id: string;
  page: number;
  body: string;
  tone?: import("@shared/types/club").NoteTone;
}
export type ClubCandidate = import("@shared/types/club").BookCandidate;
export interface LocalClub {
  id: string;
  name: string;
  invite_code: string;
  current_page: number;
  book: PersonalBook;
  notes: LocalClubNote[];
  milestone?: { targetPage: number; targetDate: string } | null;
  candidates?: ClubCandidate[];
  history?: Array<{ book: PersonalBook; notes: LocalClubNote[] }>;
}
export interface PersonalBackup {
  format: "fitilho-backup";
  version: 1;
  personal: PersonalData;
  localClubs: LocalClub[];
}
function isSafePurchaseUrl(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value !== "string") return false;
  try {
    const url = new URL(value);
    return (
      (url.protocol === "https:" || url.protocol === "http:") &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export function isBackupSizeAllowed(size: number): boolean {
  return Number.isFinite(size) && size >= 0 && size <= 2 * 1024 * 1024;
}
export function isLocalClubs(value: unknown): value is LocalClub[] {
  if (!Array.isArray(value)) return false;
  return value.every(
    (club: LocalClub) =>
      Boolean(club) &&
      typeof club.id === "string" &&
      typeof club.name === "string" &&
      typeof club.invite_code === "string" &&
      Number.isSafeInteger(club.current_page) &&
      club.current_page >= 0 &&
      Boolean(club.book) &&
      isPersonalData({ ...emptyData, books: [club.book] }) &&
      club.current_page <= club.book.totalPages &&
      (club.milestone == null ||
        (Number.isSafeInteger(club.milestone.targetPage) &&
          club.milestone.targetPage >= 1 &&
          club.milestone.targetPage <= club.book.totalPages &&
          typeof club.milestone.targetDate === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(club.milestone.targetDate))) &&
      (club.candidates === undefined ||
        (Array.isArray(club.candidates) &&
          club.candidates.every(
            (candidate) =>
              Boolean(candidate) &&
              typeof candidate.id === "string" &&
              typeof candidate.title === "string" &&
              typeof candidate.author === "string" &&
              Number.isSafeInteger(candidate.totalPages) &&
              candidate.totalPages > 0 &&
              candidate.totalPages <= 100000 &&
              typeof candidate.pitch === "string" &&
              isSafePurchaseUrl(candidate.purchaseUrl) &&
              typeof candidate.suggestedBy === "string" &&
              typeof candidate.createdAtIso === "string" &&
              Array.isArray(candidate.voterIds) &&
              candidate.voterIds.every((id) => typeof id === "string") &&
              [
                "sebo_creme",
                "noturno_tinta",
                "risografia_terracota",
                "floresta_classico",
              ].includes(candidate.coverTheme),
          ))) &&
      (club.history === undefined ||
        (Array.isArray(club.history) &&
          club.history.every(
            (item) =>
              Boolean(item) &&
              isPersonalData({ ...emptyData, books: [item.book] }) &&
              Array.isArray(item.notes),
          ))) &&
      Array.isArray(club.notes) &&
      club.notes.every(
        (note) =>
          Boolean(note) &&
          typeof note.id === "string" &&
          typeof note.body === "string" &&
          Number.isSafeInteger(note.page) &&
          note.page >= 0 &&
          note.page <= club.book.totalPages &&
          (note.tone === undefined ||
            ["trecho", "reflexao", "virada", "sorriso", "tocou_fundo"].includes(
              note.tone,
            )),
      ),
  );
}
export function readLocalClubs(): LocalClub[] {
  const raw = localStorage.getItem(localClubsKey);
  if (!raw) return [];
  const parsed: unknown = JSON.parse(raw);
  if (!isLocalClubs(parsed)) throw new TypeError("Invalid local clubs");
  return parsed;
}
export function isPersonalBackup(value: unknown): value is PersonalBackup {
  if (!value || typeof value !== "object") return false;
  const backup = value as PersonalBackup;
  return (
    backup.format === "fitilho-backup" &&
    backup.version === 1 &&
    isPersonalData(backup.personal) &&
    isLocalClubs(backup.localClubs)
  );
}
