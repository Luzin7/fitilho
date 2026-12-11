import { afterEach, expect, it, vi } from "vitest";
import { fitilhoApi } from "./fitilho-api.client";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("preserves a validation message returned by the server", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const request = vi.fn().mockResolvedValue(
    new Response(JSON.stringify({ error: "Título inválido." }), {
      status: 400,
    }),
  );
  vi.stubGlobal("fetch", request);
  await expect(fitilhoApi.updateSoloWithStatus("id", {})).resolves.toEqual({
    ok: false,
    status: 400,
    error: "Título inválido.",
  });
  expect(request).toHaveBeenCalledTimes(1);
  expect(request.mock.calls[0][1].method).toBe("PATCH");
});

it("distinguishes an expired session from a network error in the club pulse", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockRejectedValueOnce(new TypeError("network"));
  vi.stubGlobal("fetch", request);
  await expect(fitilhoApi.clubPulse()).resolves.toEqual({
    ok: false,
    reason: "unauthorized",
  });
  await expect(fitilhoApi.clubPulse()).resolves.toEqual({
    ok: false,
    reason: "network_error",
  });
});
