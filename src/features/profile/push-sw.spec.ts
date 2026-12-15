import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { expect, it, vi } from "vitest";

function serviceWorker() {
  type Event = {
    data?: { json: () => never };
    notification?: { close: () => void; data: { url: string; clubId: string | null } };
    waitUntil: (promise: Promise<void>) => void;
  };
  const handlers: Record<string, (event: Event) => void> = {};
  const showNotification = vi.fn().mockResolvedValue(undefined);
  const openWindow = vi.fn().mockResolvedValue(undefined);
  const matchAll = vi.fn<() => Promise<Array<{
    url: string; focus: () => void; postMessage: (message: unknown) => void;
  }>>>().mockResolvedValue([]);
  const self = {
    location: { origin: "https://fitilho.app" },
    registration: { showNotification },
    clients: { matchAll, openWindow },
    addEventListener: (name: string, handler: (event: Event) => void) => {
      handlers[name] = handler;
    },
  };
  runInNewContext(readFileSync("public/sw.js", "utf8"), { self, URL });
  return { handlers, showNotification, openWindow, matchAll };
}
it("usa fallback seguro quando o payload falha", async () => {
  const sw = serviceWorker();
  let pending = Promise.resolve();
  sw.handlers.push({
    data: {
      json: () => {
        throw new Error();
      },
    },
    waitUntil: (promise) => {
      pending = promise;
    },
  });
  await pending;
  expect(sw.showNotification).toHaveBeenCalledWith(
    "Fitilho",
    expect.objectContaining({
      body: "Nova atividade no seu clube.",
      data: { url: "/?tab=clubes", clubId: null },
    }),
  );
});
it("rejeita destino externo ao abrir notificação", async () => {
  const sw = serviceWorker();
  let pending = Promise.resolve();
  sw.handlers.notificationclick({
    notification: {
      close: vi.fn(),
      data: { url: "//evil.test", clubId: null },
    },
    waitUntil: (promise) => {
      pending = promise;
    },
  });
  await pending;
  expect(sw.openWindow).toHaveBeenCalledWith("/?tab=clubes");
});
it("encaminha o clube para uma aba existente", async () => {
  const sw = serviceWorker();
  const client = {
    url: "https://fitilho.app/",
    focus: vi.fn(),
    postMessage: vi.fn(),
  };
  sw.matchAll.mockResolvedValue([client]);
  let pending = Promise.resolve();
  sw.handlers.notificationclick({
    notification: {
      close: vi.fn(),
      data: { url: "/?tab=clubes&club=abc", clubId: "abc" },
    },
    waitUntil: (promise) => {
      pending = promise;
    },
  });
  await pending;
  expect(client.postMessage).toHaveBeenCalledWith({
    type: "FITILHO_OPEN_CLUB",
    clubId: "abc",
    url: "/?tab=clubes&club=abc",
  });
  expect(client.focus).toHaveBeenCalled();
});
