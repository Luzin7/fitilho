import { isProduction } from "@config/env";
import { useSyncExternalStore } from "react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type PwaState = {
  canInstall: boolean;
  isStandalone: boolean;
  isIos: boolean;
  isIosSafari: boolean;
  updateReady: boolean;
  isOffline: boolean;
};
const displayMode = window.matchMedia("(display-mode: standalone)");
const ios =
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
let installEvent: InstallEvent | null = null;
let waiting: ServiceWorker | null = null;
let state: PwaState = {
  canInstall: false,
  isStandalone:
    displayMode.matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true,
  isIos: ios,
  isIosSafari: ios && !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(navigator.userAgent),
  updateReady: false,
  isOffline: !navigator.onLine,
};
const listeners = new Set<() => void>();
function update(patch: Partial<PwaState>) {
  state = { ...state, ...patch };
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export function usePwa() {
  return useSyncExternalStore(subscribe, () => state);
}
window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installEvent = event as InstallEvent;
  update({ canInstall: true });
});
window.addEventListener("appinstalled", () => {
  installEvent = null;
  update({ canInstall: false, isStandalone: true });
});
displayMode.addEventListener("change", (event) =>
  update({ isStandalone: event.matches }),
);
window.addEventListener("online", () => update({ isOffline: false }));
window.addEventListener("offline", () => update({ isOffline: true }));
export async function installApp() {
  if (!installEvent) return;
  const event = installEvent;
  installEvent = null;
  update({ canInstall: false });
  await event.prompt();
  await event.userChoice;
}
export function registerPwa() {
  try {
    void navigator.storage?.persist?.().catch(() => undefined);
  } catch {}
  if (
    !isProduction() ||
    !("serviceWorker" in navigator) ||
    !["http:", "https:"].includes(location.protocol)
  )
    return;
  let refreshing = false;
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    if (!refreshing || !waiting) return;
    refreshing = false;
    location.reload();
  });
  void navigator.serviceWorker
    .register("/sw.js")
    .then((registration) => {
      function inspect() {
        if (!registration.waiting || !navigator.serviceWorker.controller)
          return;
        waiting = registration.waiting;
        update({ updateReady: true });
      }
      inspect();
      registration.addEventListener("updatefound", () => {
        registration.installing?.addEventListener("statechange", inspect);
      });
    })
    .catch(() => undefined);
  updateRequested = () => {
    refreshing = true;
  };
}
let updateRequested = () => {};
export function activateUpdate() {
  if (!waiting) return;
  updateRequested();
  waiting.postMessage("SKIP_WAITING");
}
