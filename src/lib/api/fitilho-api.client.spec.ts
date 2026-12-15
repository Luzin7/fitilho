import { afterEach, expect, it, vi } from "vitest";
import { fitilhoApi } from "@lib/api/index";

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

it("preserva estados dos novos endpoints e exclusão idempotente", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const request = vi
    .fn()
    .mockResolvedValueOnce(new Response(null, { status: 401 }))
    .mockResolvedValueOnce(new Response(null, { status: 403 }))
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(
      new Response(
        JSON.stringify({ id: "1", display_name: "Ana", handle: "ana" }),
        { status: 200 },
      ),
    );
  vi.stubGlobal("fetch", request);
  expect(await fitilhoApi.clubsResult()).toEqual({
    ok: false,
    reason: "unauthorized",
  });
  expect(await fitilhoApi.clubDetailPulse("c", "locked")).toEqual({
    ok: false,
    reason: "forbidden",
  });
  expect(await fitilhoApi.leaveClub("c")).toEqual({ ok: true });
  expect(await fitilhoApi.updateDisplayName("Ana")).toMatchObject({
    display_name: "Ana",
  });
});

it("envia a preferência alterada e distingue sessão expirada", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const preferences = {
    clubNotes: false,
    noteReactions: true,
    memberJoined: true,
    bookPromoted: true,
  };
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ preferences }), { status: 200 }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 401 }));
  vi.stubGlobal("fetch", request);
  expect(await fitilhoApi.updatePushPreferences({ clubNotes: false })).toEqual({
    ok: true,
    data: { preferences },
  });
  expect(request.mock.calls[0][0]).toBe(
    "https://example.test/api/push/preferences",
  );
  expect(request.mock.calls[0][1]).toMatchObject({
    method: "PATCH",
    credentials: "include",
    body: JSON.stringify({ clubNotes: false }),
  });
  expect(await fitilhoApi.pushPreferences()).toEqual({
    ok: false,
    reason: "unauthorized",
  });
});

it("envia teste para o aparelho e distingue vínculo perdido e falhas", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const request = vi
    .fn()
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ ok: true, sent: 1, removed: 0 }), {
        status: 200,
      }),
    )
    .mockResolvedValueOnce(new Response(null, { status: 404 }))
    .mockResolvedValueOnce(new Response(null, { status: 410 }))
    .mockResolvedValueOnce(new Response(null, { status: 502 }))
    .mockRejectedValueOnce(new TypeError("network"));
  vi.stubGlobal("fetch", request);
  expect(await fitilhoApi.sendPushTest("endpoint")).toEqual({
    ok: true,
    data: { ok: true, sent: 1, removed: 0 },
  });
  expect(request.mock.calls[0][0]).toBe("https://example.test/api/push/test");
  expect(request.mock.calls[0][1]).toMatchObject({
    method: "POST",
    credentials: "include",
    body: JSON.stringify({ endpoint: "endpoint" }),
  });
  expect(await fitilhoApi.sendPushTest("endpoint")).toEqual({
    ok: false,
    reason: "subscription_missing",
  });
  expect(await fitilhoApi.sendPushTest("endpoint")).toEqual({
    ok: false,
    reason: "subscription_missing",
  });
  expect(await fitilhoApi.sendPushTest("endpoint")).toEqual({
    ok: false,
    reason: "network_error",
  });
  expect(await fitilhoApi.sendPushTest("endpoint")).toEqual({
    ok: false,
    reason: "network_error",
  });
});

it("preserva o papel do usuário no detalhe do clube", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(
    JSON.stringify({ candidates: [], myRole: "member" }), { status: 200 },
  )));
  expect(await fitilhoApi.clubDetail("clube")).toMatchObject({ myRole: "member" });
});
