export type CoverThemeId =
  "sebo_creme" | "noturno_tinta" | "risografia_terracota" | "floresta_classico";

export type NoteMoodId = "surto" | "riso" | "lagrima" | "teoria" | "citacao";

export type ReactionKey = "surtei" | "ri" | "chorei";

export type NoteTone =
  "trecho" | "reflexao" | "virada" | "sorriso" | "tocou_fundo";
export type ReactionKind = "senti_igual" | "boa_leitura" | "marquei";

export interface BookInfo {
  title: string;
  author: string;
  totalPages: number;
  editionLabel: string;
  coverTheme: CoverThemeId;
}
export type Book = BookInfo;
export interface BookSearchResult {
  externalId: string;
  title: string;
  author: string;
  totalPages: number | null;
  year: number | null;
  isbn: string | null;
  publisher: string | null;
  source: "open_library" | "brasil_api";
}
export interface SoloNote {
  id: string;
  page: number;
  body: string;
  tone?: NoteTone;
  createdAt: string;
}
export interface SoloReading {
  id: string;
  book: Book;
  currentPage: number;
  status: "reading" | "finished" | "paused";
  startedAt: string;
  updatedAt: string;
  finishedAt?: string;
  notes: SoloNote[];
}

export interface ReadingNote {
  id: string;
  page: number;
  authorName: string;
  authorHandle: string;
  mood: NoteMoodId;
  tone?: NoteTone;
  tropes: string[];
  body: string;
  reactions: Record<ReactionKey, number>;
  discreteReactions?: Partial<Record<ReactionKind, number>>;
  createdAtIso: string;
}

export interface BookCandidate {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  pitch: string;
  coverTheme: CoverThemeId;
  suggestedBy: string;
  voterIds: string[];
  purchaseUrl: string | null;
  isAffiliateLink: boolean;
  createdAtIso: string;
}

export interface CompletedBookRecord {
  id: string;
  title: string;
  author: string;
  totalPages: number;
  finishedAtIso: string;
  notesCount: number;
}

export interface ReadingClub {
  id: string;
  name: string;
  tagline: string;
  book: BookInfo;
  currentPage: number;
  notes: ReadingNote[];
  candidates: BookCandidate[];
  completedBooks: CompletedBookRecord[];
  createdAtIso: string;
}

export interface ReaderProfile {
  id: string;
  displayName: string;
  handle: string;
}

export interface WorkspaceState {
  schemaVersion: 1;
  activeClubId: string;
  reader: ReaderProfile;
  clubs: ReadingClub[];
  soloReadings?: SoloReading[];
  activeSoloId?: string | null;
  themeMode?: "paper" | "night";
  userProfile?: {
    displayName: string;
    handle: string;
    authMode: "local" | "guest" | "google";
  };
}
export interface Workspace extends WorkspaceState {
  soloReadings: SoloReading[];
  activeSoloId: string | null;
  themeMode: "paper" | "night";
  userProfile: {
    displayName: string;
    handle: string;
    authMode: "local" | "guest" | "google";
  };
}
