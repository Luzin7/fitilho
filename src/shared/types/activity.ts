import type { NoteTone } from "./club";

export interface RemoteProgressLog {
  id: string;
  soloReadingId: string | null;
  localDate: string;
  fromPage: number;
  toPage: number;
  pagesDelta: number;
  recordedAt: string;
}

export interface RemoteReadingGoal {
  year: number;
  targetBooks: number | null;
  targetPages: number | null;
  updatedAt: string;
}

export interface SoloActivityResponse {
  year: number;
  goal: RemoteReadingGoal | null;
  progressLogs: RemoteProgressLog[];
}

export interface SoloCheckInPayload {
  clientEventId: string;
  toPage: number;
  localDate: string;
  fromPage?: number;
  recordedAt?: string;
  syncCurrentPage?: boolean;
  note?: { id: string; body: string; tone?: NoteTone | null; quote?: boolean };
}

export interface SoloCheckInResponse {
  currentPage: number;
  log: RemoteProgressLog | null;
  note: {
    id: string;
    page: number;
    body: string;
    tone: NoteTone | null;
    quote: boolean;
    createdAt: string;
  } | null;
  duplicate?: boolean;
}

export type ClubPulseItem =
  | {
      type: "club_progress";
      id: string;
      clubId: string;
      clubName: string;
      bookTitle: string;
      memberName: string;
      page: number;
      createdAt: string;
    }
  | {
      type: "club_note";
      id: string;
      locked: false;
      clubId: string;
      clubName: string;
      bookTitle: string;
      authorName: string;
      page: number;
      body: string;
      tone: NoteTone | null;
      createdAt: string;
    }
  | {
      type: "club_note";
      id: string;
      locked: true;
      clubId: string;
      clubName: string;
      bookTitle: string;
      authorName: string;
      page: number;
      createdAt: string;
    };

export interface ClubPulseResponse {
  hasClubs: boolean;
  items: ClubPulseItem[];
}
export type ClubPulseResult =
  | ({ ok: true } & ClubPulseResponse)
  | { ok: false; reason: "unauthorized" | "network_error" };

export interface ClubMemberProgress {
  userId?: string;
  role?: "owner" | "member";
  displayName: string;
  currentPage: number;
  isMe: boolean;
}
export interface ClubCollectiveSummary {
  membersCount: number;
  minMemberPage: number;
  maxMemberPage: number;
  lockedNotesAheadCount: number;
  lastActivityAt: string | null;
  membersProgress: ClubMemberProgress[];
}
export type ClubPulseFilter = "all" | "notes" | "locked";
export type ClubDetailPulseItem = ClubPulseItem & {
  reactions?: Record<string, number>;
  myReactions?: string[];
};
export interface ClubDetailPulseResponse {
  clubId: string;
  currentPage: number;
  totalPages: number;
  counts: { unlockedNotes: number; lockedNotes: number };
  items: ClubDetailPulseItem[];
}
export type ClubDetailPulseResult =
  | ({ ok: true } & ClubDetailPulseResponse)
  | { ok: false; reason: "unauthorized" | "forbidden" | "network_error" };
