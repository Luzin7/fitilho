import type { Book, NoteTone } from "@shared/types/club";
export type JsonObject = Record<string, unknown>;
export type SoloStatus = "want_to_read" | "reading" | "finished" | "abandoned";
export interface RemoteSoloNote {
  id: string;
  page: number;
  body: string;
  tone?: NoteTone | null;
  quote?: boolean;
  createdAt: string;
}
export interface RemoteSolo {
  id: string;
  book: Book;
  currentPage: number;
  status: SoloStatus;
  rating: number | null;
  startedAt: string;
  finishedAt?: string | null;
  updatedAt: string;
  notes: RemoteSoloNote[];
}
export interface SoloPatch {
  book?: Book;
  currentPage?: number;
  status?: SoloStatus;
  rating?: number | null;
  startedAt?: string;
  finishedAt?: string | null;
}
export interface UserSession extends Record<string, unknown> {
  id: string;
  display_name: string;
  handle: string;
  auth_provider?: "google" | "guest";
}
export interface WallResponse {
  unlocked: JsonObject[];
  lockedTeasers: Array<{ page: number; count: number }>;
  totalPages?: number;
  bookTitle?: string;
  bookAuthor?: string;
}
export type WallPayload = {
  unlocked: JsonObject[];
  lockedTeasers: Array<{ page: number; count: number }>;
} & JsonObject;
