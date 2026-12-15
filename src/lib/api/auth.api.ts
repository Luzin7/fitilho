import type { JsonObject, UserSession } from "@lib/api/types";
import { post, request } from "@lib/api/http-client";

export const authApi = {
  guest: (displayName: string) =>
    post<JsonObject>("/api/auth/guest", { displayName }),
  me: () => request<UserSession>("/api/auth/me"),
  logout: () => post<JsonObject>("/api/auth/logout", {}),
  updateDisplayName: (displayName: string) =>
    request<UserSession>("/api/me", {
      method: "PATCH",
      body: JSON.stringify({ displayName }),
    })
};
