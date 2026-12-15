import { describe, expect, it, vi } from "vitest";
import { fitilhoApi } from "@engine";
import {
  allPushPreferencesOff,
  pushState,
  detachCurrentDevicePush,
  nudgeFailure,
} from "@features/profile/push";

const base = {
  signedIn: true,
  ios: false,
  standalone: false,
  supported: true,
  permission: "default" as NotificationPermission,
  subscribed: false,
};
describe("estado dos avisos", () => {
  it("prioriza sessão e instalação no iOS", () => {
    expect(pushState({ ...base, signedIn: false })).toBe("signed_out");
    expect(pushState({ ...base, ios: true, supported: false })).toBe(
      "ios_install_required",
    );
    expect(pushState({ ...base, supported: false })).toBe("unsupported");
  });
  it("distingue permissão e assinatura", () => {
    expect(pushState(base)).toBe("available_off");
    expect(pushState({ ...base, permission: "denied" })).toBe("denied");
    expect(
      pushState({ ...base, permission: "granted", subscribed: true }),
    ).toBe("active");
    expect(pushState({ ...base, permission: "granted" })).toBe("available_off");
  });
  it("reconhece todas as preferências desligadas", () => {
    const preferences = {
      clubNotes: false,
      noteReactions: false,
      memberJoined: false,
      bookPromoted: false,
    };
    expect(allPushPreferencesOff(preferences)).toBe(true);
    expect(allPushPreferencesOff({ ...preferences, clubNotes: true })).toBe(
      false,
    );
  });
});

it("remove a inscrição no navegador ao sair da conta", async () => {
  const unsubscribe = vi.fn().mockResolvedValue(true);
  const subscription = { endpoint: "https://push.example/id", unsubscribe };
  vi.stubGlobal("window", {
    PushManager: function PushManager() {},
    Notification: {},
  });
  vi.stubGlobal("navigator", {
    serviceWorker: {
      getRegistration: vi
        .fn()
        .mockResolvedValue({
          pushManager: {
            getSubscription: vi.fn().mockResolvedValue(subscription),
          },
        }),
    },
  });
  const remove = vi
    .spyOn(fitilhoApi, "deletePush")
    .mockResolvedValue({ ok: true, data: { ok: true } });
  await detachCurrentDevicePush();
  expect(remove).toHaveBeenCalledWith(subscription.endpoint);
  expect(unsubscribe).toHaveBeenCalledOnce();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("distingue recusa, diálogo dispensado e sessão expirada", () => {
  expect(nudgeFailure("denied")).toMatchObject({ state: "denied" });
  expect(nudgeFailure("default").message).toContain("Permissão não concedida");
  expect(nudgeFailure("unauthorized")).toMatchObject({ expired: true });
  expect(nudgeFailure("network_error").message).toContain("conexão");
});

it("remove a inscrição local mesmo quando a rede falha", async () => {
  const unsubscribe = vi.fn().mockResolvedValue(true);
  const subscription = { endpoint: "https://push.example/id", unsubscribe };
  vi.stubGlobal("window", {
    PushManager: function PushManager() {},
    Notification: {},
  });
  vi.stubGlobal("navigator", {
    serviceWorker: {
      getRegistration: vi
        .fn()
        .mockResolvedValue({
          pushManager: {
            getSubscription: vi.fn().mockResolvedValue(subscription),
          },
        }),
    },
  });
  vi.spyOn(fitilhoApi, "deletePush").mockRejectedValue(new Error("network"));
  await detachCurrentDevicePush();
  expect(unsubscribe).toHaveBeenCalledOnce();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("pede permissão no gesto antes do service worker e da rede", async () => {
  const order: string[] = [];
  const subscription = { toJSON: () => ({ endpoint: "https://push.example/id" }) };
  vi.stubGlobal("Notification", { permission: "default", requestPermission: vi.fn(() => {
    order.push("permission");
    return Promise.resolve("granted");
  }) });
  const worker = { active: {}, pushManager: { getSubscription: vi.fn().mockResolvedValue(subscription) } };
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: vi.fn(() => {
    order.push("worker");
    return Promise.resolve(worker);
  }) } });
  vi.spyOn(fitilhoApi, "pushPublicKey").mockImplementation(async () => {
    order.push("key");
    return { ok: true, data: { enabled: true, publicKey: "AQ" } };
  });
  vi.spyOn(fitilhoApi, "registerPush").mockResolvedValue({ ok: true, data: { ok: true } });
  const { activatePush } = await import("@features/profile/push");
  expect((await activatePush()).ok).toBe(true);
  expect(order).toEqual(["permission", "worker", "key"]);
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("registra o service worker ausente e aguarda ready antes de obter a chave", async () => {
  const subscription = { toJSON: () => ({ endpoint: "https://push.example/id" }) };
  const worker = { pushManager: { getSubscription: vi.fn().mockResolvedValue(subscription) } };
  let resolveReady!: (worker: unknown) => void;
  const ready = new Promise((resolve) => { resolveReady = resolve; });
  const register = vi.fn().mockResolvedValue({ installing: {} });
  vi.stubGlobal("Notification", { permission: "granted" });
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: vi.fn().mockResolvedValue(undefined), register, ready } });
  const key = vi.spyOn(fitilhoApi, "pushPublicKey").mockResolvedValue({ ok: true, data: { enabled: true, publicKey: "AQ" } });
  vi.spyOn(fitilhoApi, "registerPush").mockResolvedValue({ ok: true, data: { ok: true } });
  const { activatePush } = await import("@features/profile/push");
  const activation = activatePush();
  await vi.waitFor(() => expect(register).toHaveBeenCalledWith("/sw.js"));
  expect(key).not.toHaveBeenCalled();
  resolveReady(worker);
  expect((await activation).ok).toBe(true);
  expect(key).toHaveBeenCalledOnce();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

it("não acessa o service worker quando a permissão está bloqueada", async () => {
  const getRegistration = vi.fn();
  vi.stubGlobal("Notification", { permission: "denied", requestPermission: vi.fn() });
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration } });
  const { activatePush } = await import("@features/profile/push");
  expect(await activatePush()).toEqual({ ok: false, reason: "denied" });
  expect(getRegistration).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
});

it("encerra com erro se o service worker não ficar pronto", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("Notification", { permission: "granted" });
  vi.stubGlobal("navigator", { serviceWorker: {
    getRegistration: vi.fn().mockResolvedValue({ installing: {} }),
    ready: new Promise(() => {}),
  } });
  const { activatePush } = await import("@features/profile/push");
  const result = activatePush();
  await vi.advanceTimersByTimeAsync(10000);
  expect(await result).toEqual({ ok: false, reason: "timeout" });
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it.each(["permission", "getSubscription", "subscribe"])("encerra quando %s não responde", async (stage) => {
  vi.useFakeTimers();
  const pending = new Promise<never>(() => {});
  const permission = stage === "permission" ? "default" : "granted";
  vi.stubGlobal("Notification", { permission, requestPermission: vi.fn(() => pending) });
  const pushManager = {
    getSubscription: vi.fn(() => stage === "getSubscription" ? pending : Promise.resolve(null)),
    subscribe: vi.fn(() => pending),
  };
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: vi.fn().mockResolvedValue({ active: {}, pushManager }) } });
  vi.spyOn(fitilhoApi, "pushPublicKey").mockResolvedValue({ ok: true, data: { enabled: true, publicKey: "AQ" } });
  const { activatePush } = await import("@features/profile/push");
  const result = activatePush();
  await vi.advanceTimersByTimeAsync(15001);
  expect(await result).toEqual({ ok: false, reason: "timeout" });
  vi.restoreAllMocks(); vi.unstubAllGlobals(); vi.useRealTimers();
});

it("distingue bloqueio do serviço de notificações no subscribe", async () => {
  vi.stubGlobal("Notification", { permission: "granted" });
  vi.stubGlobal("navigator", { serviceWorker: { getRegistration: vi.fn().mockResolvedValue({ active: {}, pushManager: {
    getSubscription: vi.fn().mockResolvedValue(null), subscribe: vi.fn().mockRejectedValue(new DOMException("bloqueado", "AbortError")),
  } }) } });
  vi.spyOn(fitilhoApi, "pushPublicKey").mockResolvedValue({ ok: true, data: { enabled: true, publicKey: "AQ" } });
  const { activatePush } = await import("@features/profile/push");
  expect(await activatePush()).toEqual({ ok: false, reason: "push_service_blocked" });
  vi.restoreAllMocks(); vi.unstubAllGlobals();
});

it("distingue erro HTTP de falha de rede na API push", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 503 })));
  expect(await fitilhoApi.pushPublicKey()).toEqual({ ok: false, reason: "api_error" });
  vi.unstubAllEnvs(); vi.unstubAllGlobals();
});
