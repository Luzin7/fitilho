import { apiBaseUrl } from "@config/env";

export class HttpNetworkError extends Error {
  constructor(cause?: unknown) {
    super("Falha de rede ou tempo esgotado.", { cause });
    this.name = "HttpNetworkError";
  }
}

export class HttpStatusError extends Error {
  constructor(readonly status: number, readonly serverMessage?: string) {
    super(serverMessage || `HTTP ${status}`);
    this.name = "HttpStatusError";
  }
}

export async function httpResponse(
  path: string,
  options: RequestInit = {},
  settings: { timeout?: number; allowRelative?: boolean } = {},
): Promise<Response> {
  const base = apiBaseUrl();
  if (!base && !settings.allowRelative) throw new HttpNetworkError();
  const signal = options.signal || AbortSignal.timeout(settings.timeout ?? 4000);
  try {
    return await fetch(`${base}${path}`, {
      ...options,
      credentials: "include",
      headers: { "Content-Type": "application/json", ...options.headers },
      signal,
    });
  } catch (cause) {
    throw new HttpNetworkError(cause);
  }
}

export async function requireSuccess(response: Response): Promise<Response> {
  if (response.ok) return response;
  const body: unknown = await response.json().catch(() => null);
  const message = body && typeof body === "object" && "error" in body && typeof body.error === "string"
    ? body.error : undefined;
  throw new HttpStatusError(response.status, message);
}

export async function request<T>(path: string, options: RequestInit = {}, acceptMissing = false): Promise<T | null> {
  try {
    const response = await httpResponse(path, options);
    if (acceptMissing && response.status === 404) return { ok: true } as T;
    await requireSuccess(response);
    return await response.json() as T;
  } catch {
    return null;
  }
}

export function post<T>(path: string, body: unknown): Promise<T | null> {
  return request<T>(path, { method: "POST", body: JSON.stringify(body) });
}

export async function statusRequest<T>(path: string): Promise<
  { ok: true; data: T } | { ok: false; reason: "unauthorized" | "forbidden" | "network_error" }
> {
  try {
    const response = await httpResponse(path);
    await requireSuccess(response);
    return { ok: true, data: await response.json() as T };
  } catch (error) {
    if (error instanceof HttpStatusError && error.status === 401) return { ok: false, reason: "unauthorized" };
    if (error instanceof HttpStatusError && error.status === 403) return { ok: false, reason: "forbidden" };
    return { ok: false, reason: "network_error" };
  }
}
