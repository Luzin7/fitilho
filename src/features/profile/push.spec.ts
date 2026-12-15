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
