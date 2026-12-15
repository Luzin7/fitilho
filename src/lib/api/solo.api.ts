import type { Book, NoteTone } from "@shared/types/club";
import type { SoloActivityResponse, SoloCheckInPayload, SoloCheckInResponse, RemoteReadingGoal } from "@shared/types/activity";
import type { JsonObject, RemoteSolo, RemoteSoloNote, SoloPatch } from "@lib/api/types";
import { HttpStatusError, httpResponse, post, request, requireSuccess } from "@lib/api/http-client";

async function updateSoloWithStatus(id: string, patch: SoloPatch): Promise<{ ok: true } | { ok: false; status?: number; error?: string }> {
  try {
    const response = await httpResponse(`/api/solo/${encodeURIComponent(id)}`, { method: "PATCH", body: JSON.stringify(patch) });
    await requireSuccess(response);
    return { ok: true };
  } catch (error) {
    if (error instanceof HttpStatusError) return { ok: false, status: error.status, error: error.serverMessage };
    return { ok: false };
  }
}

export const soloApi = {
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
  ) => post<RemoteSoloNote>(`/api/solo/${encodeURIComponent(id)}/notes`, body)
};
