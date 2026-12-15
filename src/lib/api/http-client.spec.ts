import { afterEach, expect, it, vi } from "vitest";
import { HttpNetworkError, HttpStatusError, httpResponse, requireSuccess } from "@lib/api/http-client";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("centraliza credenciais, timeout e caminho da API", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test/");
  const fetchMock = vi.fn().mockResolvedValue(new Response("{}"));
  vi.stubGlobal("fetch", fetchMock);
  await httpResponse("/api/solo", { method: "POST", body: "{}" });
  expect(fetchMock).toHaveBeenCalledWith("https://example.test/api/solo", expect.objectContaining({
    method: "POST",
    credentials: "include",
    headers: { "Content-Type": "application/json" },
    signal: expect.any(AbortSignal),
  }));
});

it("classifica falha de rede e preserva o sinal do chamador", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const fetchMock = vi.fn().mockRejectedValue(new DOMException("Timeout", "TimeoutError"));
  vi.stubGlobal("fetch", fetchMock);
  const signal = new AbortController().signal;
  await expect(httpResponse("/api/solo", { signal })).rejects.toBeInstanceOf(HttpNetworkError);
  expect(fetchMock.mock.calls[0][1].signal).toBe(signal);
});

it("preserva status e mensagem de validação do servidor", async () => {
  const response = new Response(JSON.stringify({ error: "Página inválida" }), { status: 400 });
  await expect(requireSuccess(response)).rejects.toMatchObject({
    name: "HttpStatusError",
    status: 400,
    serverMessage: "Página inválida",
  } satisfies Partial<HttpStatusError>);
});
