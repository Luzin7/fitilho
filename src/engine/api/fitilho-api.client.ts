import type {
  Book,
  BookSearchResult,
  NoteTone,
  ReactionKind,
} from "@shared/types/club";
import type {
  ClubPulseResult,
  ClubPulseResponse,
  SoloActivityResponse,
  SoloCheckInPayload,
  SoloCheckInResponse,
  RemoteReadingGoal,
  ClubDetailPulseResult,
  ClubDetailPulseResponse,
  ClubPulseFilter,
  ClubMemberProgress,
} from "@shared/types/activity";
type JsonObject = Record<string, unknown>;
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
type WallPayload = {
  unlocked: JsonObject[];
  lockedTeasers: Array<{ page: number; count: number }>;
} & JsonObject;
function bookMeta(row: JsonObject) {
  return {
    ...row,
    ...(row.total_pages !== undefined
      ? { totalPages: row.total_pages as number }
      : {}),
    ...(row.book_title !== undefined
      ? { bookTitle: row.book_title as string }
      : {}),
    ...(row.book_author !== undefined
      ? { bookAuthor: row.book_author as string }
      : {}),
  };
}
async function request<T>(
  path: string,
  options: RequestInit = {},
  acceptMissing = false,
): Promise<T | null> {
  const base = import.meta.env.VITE_API_BASE_URL;
  if (!base) return null;
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}${path}`, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...options.headers },
      signal: AbortSignal.timeout(4000),
    });
    if (acceptMissing && response.status === 404) return { ok: true } as T;
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
function post<T>(path: string, body: unknown): Promise<T | null> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}
async function wall(id: string): Promise<WallResponse | null> {
  const row = await request<WallPayload>(
    `/api/clubs/${encodeURIComponent(id)}/wall`,
  );
  if (!row) return null;
  return {
    ...bookMeta(row),
    unlocked: row.unlocked,
    lockedTeasers: row.lockedTeasers,
  };
}
export async function clubVotingRequest<T>(
  path: string,
  body?: unknown,
): Promise<T | null> {
  const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  try {
    const response = await fetch(`${base}${path}`, {
      method: body === undefined ? "GET" : "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}
async function clubAction(
  path: string,
  method: "PUT" | "POST",
  body: unknown,
): Promise<boolean> {
  const base = (import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  try {
    const response = await fetch(`${base}${path}`, {
      method,
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      signal: AbortSignal.timeout(4000),
      body: JSON.stringify(body),
    });
    return response.ok;
  } catch {
    return false;
  }
}
async function updateSoloWithStatus(
  id: string,
  patch: SoloPatch,
): Promise<{ ok: true } | { ok: false; status?: number; error?: string }> {
  const base = import.meta.env.VITE_API_BASE_URL;
  if (!base) return { ok: false };
  try {
    const response = await fetch(
      `${base.replace(/\/$/, "")}/api/solo/${encodeURIComponent(id)}`,
      {
        method: "PATCH",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        signal: AbortSignal.timeout(4000),
        body: JSON.stringify(patch),
      },
    );
    if (!response.ok) {
      const body: unknown = await response.json().catch(() => null);
      const error =
        body &&
        typeof body === "object" &&
        "error" in body &&
        typeof body.error === "string"
          ? body.error
          : undefined;
      return { ok: false, status: response.status, error };
    }
    return { ok: true };
  } catch {
    return { ok: false };
  }
}
async function clubPulse(): Promise<ClubPulseResult> {
  const base = import.meta.env.VITE_API_BASE_URL;
  if (!base) return { ok: false, reason: "network_error" };
  try {
    const response = await fetch(
      `${base.replace(/\/$/, "")}/api/clubs/pulse?limit=5`,
      { credentials: "include", signal: AbortSignal.timeout(4000) },
    );
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    if (!response.ok) return { ok: false, reason: "network_error" };
    const data = (await response.json()) as ClubPulseResponse;
    return { ok: true, ...data };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}
async function statusRequest<T>(
  path: string,
): Promise<
  | { ok: true; data: T }
  | { ok: false; reason: "unauthorized" | "forbidden" | "network_error" }
> {
  const base = import.meta.env.VITE_API_BASE_URL;
  if (!base) return { ok: false, reason: "network_error" };
  try {
    const response = await fetch(`${base.replace(/\/$/, "")}${path}`, {
      credentials: "include",
      signal: AbortSignal.timeout(4000),
    });
    if (response.status === 401) return { ok: false, reason: "unauthorized" };
    if (response.status === 403) return { ok: false, reason: "forbidden" };
    if (!response.ok) return { ok: false, reason: "network_error" };
    return { ok: true, data: (await response.json()) as T };
  } catch {
    return { ok: false, reason: "network_error" };
  }
}
async function clubDetailPulse(
  id: string,
  filter: ClubPulseFilter,
): Promise<ClubDetailPulseResult> {
  const result = await statusRequest<ClubDetailPulseResponse>(
    `/api/clubs/${encodeURIComponent(id)}/pulse?filter=${filter}&limit=30`,
  );
  return result.ok ? { ok: true, ...result.data } : result;
}
export const fitilhoApi = {
  guest: (displayName: string) =>
    post<JsonObject>("/api/auth/guest", { displayName }),
  me: () => request<UserSession>("/api/auth/me"),
  logout: () => post<JsonObject>("/api/auth/logout", {}),
  solo: () => request<RemoteSolo[]>("/api/solo"),
  soloActivity: (year: number) =>
    request<SoloActivityResponse>(`/api/solo/activity?year=${year}`),
  checkInSolo: (id: string, body: SoloCheckInPayload) =>
    post<SoloCheckInResponse>(
      `/api/solo/${encodeURIComponent(id)}/check-in`,
      body,
    ),
  saveGoal: (
    year: number,
    body: { targetBooks: number | null; targetPages?: number | null },
  ) =>
    request<{ goal: RemoteReadingGoal | null }>(`/api/goals/${year}`, {
      method: "PUT",
      body: JSON.stringify(body),
    }),
  clubPulse,
  clubDetailPulse,
  clubsResult: () => statusRequest<JsonObject[]>("/api/clubs"),
  leaveClub: (id: string) =>
    request<{ ok: boolean }>(
      `/api/clubs/${encodeURIComponent(id)}/members/me`,
      { method: "DELETE" },
      true,
    ),
  updateDisplayName: (displayName: string) =>
    request<UserSession>("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ displayName }),
    }),
  createSolo: (body: { book: Book } & SoloPatch) =>
    post<{ id: string; bookId: string; currentPage: number }>(
      "/api/solo",
      body,
    ),
  updateSoloWithStatus,
  updateSolo: (id: string, patch: SoloPatch) =>
    request<JsonObject>(`/api/solo/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(patch),
    }),
  deleteSolo: (id: string) =>
    request<{ ok: boolean }>(
      `/api/solo/${encodeURIComponent(id)}`,
      { method: "DELETE" },
      true,
    ),
  deleteSoloNote: (id: string, noteId: string) =>
    request<{ ok: boolean }>(
      `/api/solo/${encodeURIComponent(id)}/notes/${encodeURIComponent(noteId)}`,
      { method: "DELETE" },
      true,
    ),
  soloProgress: (id: string, currentPage: number) =>
    request<{ currentPage: number }>(
      `/api/solo/${encodeURIComponent(id)}/progress`,
      { method: "PATCH", body: JSON.stringify({ currentPage }) },
    ),
  soloNote: (
    id: string,
    body: { page: number; body: string; tone?: NoteTone; quote?: boolean },
  ) => post<RemoteSoloNote>(`/api/solo/${encodeURIComponent(id)}/notes`, body),
  clubs: () =>
    request<JsonObject[]>("/api/clubs").then(
      (rows) => rows?.map(bookMeta) ?? null,
    ),
  createClub: (body: { name: string; book: Book }) =>
    post<{ id: string; inviteCode: string }>("/api/clubs", body),
  joinClub: (code: string) =>
    post<{ id: string }>(`/api/clubs/join/${encodeURIComponent(code)}`, {}),
  wall,
  clubDetail: (id: string) =>
    request<{
      candidates: unknown[];
      membersProgress?: ClubMemberProgress[];
      membersCount?: number;
      lockedNotesAheadCount?: number;
      milestone?: { targetPage: number; targetDate: string } | null;
    }>(`/api/clubs/${encodeURIComponent(id)}`),
  saveMilestone: (
    id: string,
    body: { targetPage: number; targetDate: string } | { clear: true },
  ) =>
    clubAction(`/api/clubs/${encodeURIComponent(id)}/milestone`, "PUT", body),
  suggestCandidate: (
    id: string,
    body: {
      title: string;
      author: string;
      totalPages: number;
      pitch: string;
      coverTheme: Book["coverTheme"];
    },
  ) =>
    clubAction(`/api/clubs/${encodeURIComponent(id)}/candidates`, "POST", body),
  progress: (id: string, currentPage: number) =>
    request<WallResponse>(`/api/clubs/${encodeURIComponent(id)}/progress`, {
      method: "PATCH",
      body: JSON.stringify({ currentPage }),
    }),
  clubNote: (
    id: string,
    body: { page: number; body: string; tone?: NoteTone },
  ) => post<{ id: string }>(`/api/clubs/${encodeURIComponent(id)}/notes`, body),
  react: (clubId: string, noteId: string, kind: ReactionKind) =>
    post<{ ok: boolean }>(
      `/api/clubs/${encodeURIComponent(clubId)}/notes/${encodeURIComponent(noteId)}/react`,
      { kind },
    ),
  search: (query: string) =>
    request<{ items: BookSearchResult[] }>(
      `/api/books/search?q=${encodeURIComponent(query)}`,
    ),
};
