import { fitilhoApi } from "@engine";
import type { PushPreferences } from "@shared/types/push";

export type PushState =
  | "signed_out"
  | "ios_install_required"
  | "unsupported"
  | "denied"
  | "available_off"
  | "active";
export function pushState(input: {
  signedIn: boolean;
  ios: boolean;
  standalone: boolean;
  supported: boolean;
  permission: NotificationPermission;
  subscribed: boolean;
}): PushState {
  if (!input.signedIn) return "signed_out";
  if (input.ios && !input.standalone) return "ios_install_required";
  if (!input.supported) return "unsupported";
  if (input.permission === "denied") return "denied";
  if (input.permission === "granted" && input.subscribed) return "active";
  return "available_off";
}
export function isPushSupported() {
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}
export async function currentPushSubscription() {
  if (!isPushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration();
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}
function decodeKey(key: string): Uint8Array<ArrayBuffer> {
  const value = atob(
    key.replace(/-/g, "+").replace(/_/g, "/") +
      "=".repeat((4 - (key.length % 4)) % 4),
  );
  return Uint8Array.from(value, (character) => character.charCodeAt(0));
}
async function findPushWorker(): Promise<ServiceWorkerRegistration> {
  const workers = navigator.serviceWorker;
  const registration = await workers.getRegistration();
  if (registration?.active) return registration;
  if (!registration) await workers.register("/sw.js");
  return workers.ready;
}
async function readyPushWorker(): Promise<ServiceWorkerRegistration> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      findPushWorker(),
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new TypeError("Service worker timeout")), 10000);
      }),
    ]);
  } finally {
    clearTimeout(timer);
  }
}
export async function activatePush() {
  if (Notification.permission === "denied")
    return { ok: false as const, reason: "denied" as const };
  const permission = Notification.permission === "default"
    ? await Notification.requestPermission()
    : Notification.permission;
  if (permission !== "granted") return { ok: false as const, reason: permission };
  try {
    const registration = await readyPushWorker();
    const key = await fitilhoApi.pushPublicKey();
    if (!key.ok) return key;
    if (!key.data.enabled || !key.data.publicKey)
      return { ok: false as const, reason: "network_error" as const };
    const subscription =
      (await registration.pushManager.getSubscription()) ||
      (await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeKey(key.data.publicKey),
      }));
    const result = await fitilhoApi.registerPush(subscription.toJSON());
    return result.ok ? { ok: true as const, subscription } : result;
  } catch {
    return { ok: false as const, reason: "network_error" as const };
  }
}
export async function deactivatePush() {
  const subscription = await currentPushSubscription();
  if (!subscription) return { ok: true as const };
  const result = await fitilhoApi.deletePush(subscription.endpoint);
  if (!result.ok) return result;
  if (!(await subscription.unsubscribe()))
    return { ok: false as const, reason: "network_error" as const };
  return { ok: true as const };
}
export async function detachCurrentDevicePush() {
  try {
    const subscription = await currentPushSubscription();
    if (!subscription) return;
    try {
      await fitilhoApi.deletePush(subscription.endpoint);
    } finally {
      await subscription.unsubscribe();
    }
  } catch {}
}
export function allPushPreferencesOff(preferences: PushPreferences) {
  return !Object.values(preferences).some(Boolean);
}

export function nudgeFailure(reason: string): {
  state?: PushState;
  expired?: boolean;
  message: string;
} {
  if (reason === "denied")
    return {
      state: "denied",
      message: "A permissão está bloqueada neste aparelho.",
    };
  if (reason === "default")
    return {
      message: "Permissão não concedida. Você pode ativar quando quiser.",
    };
  if (reason === "unauthorized")
    return {
      expired: true,
      message: "Sua sessão expirou. Entre novamente para gerenciar avisos.",
    };
  return {
    message:
      "Não foi possível ativar os avisos agora. Confira sua conexão e tente novamente.",
  };
}
