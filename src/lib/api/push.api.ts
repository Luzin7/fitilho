import type { PushPreferences, PushPreferencesResponse, PushResult } from "@shared/types/push";
import { HttpStatusError, httpResponse, requireSuccess } from "@lib/api/http-client";

async function pushRequest<T>(path: string, options: RequestInit = {}, recognizeMissing = false): Promise<PushResult<T>> {
  try {
    const response = await httpResponse(path, options);
    await requireSuccess(response);
    return { ok: true, data: await response.json() as T };
  } catch (error) {
    if (error instanceof HttpStatusError && error.status === 401) return { ok: false, reason: "unauthorized" };
    if (
      error instanceof HttpStatusError && recognizeMissing &&
      (error.status === 404 || error.status === 410)
    ) return { ok: false, reason: "subscription_missing" };
    return { ok: false, reason: "network_error" };
  }
}

export const pushApi = {
  sendPushTest: (endpoint: string) =>
    pushRequest<{ ok: boolean; sent: number; removed: number }>(
      "/api/push/test",
      { method: "POST", body: JSON.stringify({ endpoint }) },
      true,
    ),
  pushPublicKey: () =>
    pushRequest<{ enabled: boolean; publicKey: string | null }>(
      "/api/push/public-key",
    ),
  pushPreferences: () =>
    pushRequest<PushPreferencesResponse>("/api/push/preferences"),
  updatePushPreferences: (preferences: Partial<PushPreferences>) =>
    pushRequest<{ preferences: PushPreferences }>("/api/push/preferences", {
      method: "PATCH",
      body: JSON.stringify(preferences),
    }),
  registerPush: (subscription: PushSubscriptionJSON) =>
    pushRequest<{ ok: boolean }>("/api/push/subscriptions", {
      method: "POST",
      body: JSON.stringify(subscription),
    }),
  deletePush: (endpoint: string) =>
    pushRequest<{ ok: boolean }>("/api/push/subscriptions", {
      method: "DELETE",
      body: JSON.stringify({ endpoint }),
    })
};
