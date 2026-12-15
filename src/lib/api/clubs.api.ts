import type { Book, NoteTone, ReactionKind } from "@shared/types/club";
import type {
  ClubPulseResult, ClubPulseResponse, ClubDetailPulseResult,
  ClubDetailPulseResponse, ClubPulseFilter, ClubMemberProgress,
} from "@shared/types/activity";
import type { JsonObject, WallPayload, WallResponse } from "@lib/api/types";
import { httpResponse, post, request, requireSuccess, statusRequest } from "@lib/api/http-client";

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
export async function clubVotingRequest<T>(path: string, body?: unknown): Promise<T | null> {
  try {
    const response = await httpResponse(
      path,
      {
        method: body === undefined ? "GET" : "POST",
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      },
      { timeout: 5000, allowRelative: true },
    );
    await requireSuccess(response);
    return await response.json() as T;
  } catch { return null; }
}
async function clubAction(path: string, method: "PUT" | "POST", body: unknown): Promise<boolean> {
  try {
    const response = await httpResponse(path, { method, body: JSON.stringify(body) }, { allowRelative: true });
    return response.ok;
  } catch { return false; }
}
async function clubPulse(): Promise<ClubPulseResult> {
  const result = await statusRequest<ClubPulseResponse>("/api/clubs/pulse?limit=5");
  if (!result.ok) return { ok: false, reason: result.reason === "unauthorized" ? "unauthorized" : "network_error" };
  return { ok: true, ...result.data };
}
async function clubDetailPulse(id: string, filter: ClubPulseFilter): Promise<ClubDetailPulseResult> {
  const result = await statusRequest<ClubDetailPulseResponse>(`/api/clubs/${encodeURIComponent(id)}/pulse?filter=${filter}&limit=30`);
  return result.ok ? { ok: true, ...result.data } : result;
}

export const clubsApi = {
  clubPulse,
  clubDetailPulse,
  clubsResult: () => statusRequest<JsonObject[]>("/api/clubs"),
  removeClubMember: async (clubId: string, memberId: string) => {
    try {
      const response = await httpResponse(`/api/clubs/${encodeURIComponent(clubId)}/members/${encodeURIComponent(memberId)}`, { method: "DELETE" });
      return { ok: response.ok, status: response.status };
    } catch {
      return { ok: false, status: 0 };
    }
  },
  leaveClub: (id: string) =>
    request<{ ok: boolean }>(
      `/api/clubs/${encodeURIComponent(id)}/members/me`,
      { method: "DELETE" },
      true,
    ),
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
      myRole: "owner" | "member";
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
    )
};
