import { afterEach, expect, it, vi } from "vitest";
import { IndexedDbClubRepository } from "@engine/storage/indexeddb-club-repository";
afterEach(() => vi.unstubAllGlobals());
it.each(["transaction", "operation"])(
  "closes the database after a synchronous %s error",
  async (stage) => {
    const close = vi.fn();
    const error = new Error("storage unavailable");
    const db = {
      close,
      transaction: () => {
        if (stage === "transaction") throw error;
        return {
          objectStore: () => ({
            get: () => {
              throw error;
            },
          }),
        };
      },
    };
    vi.stubGlobal("indexedDB", {
      open: () => {
        const request: { result: typeof db; onsuccess?: () => void } = {
          result: db,
        };
        queueMicrotask(() => request.onsuccess?.());
        return request;
      },
    });
    await expect(new IndexedDbClubRepository().loadWorkspace()).rejects.toBe(
      error,
    );
    expect(close).toHaveBeenCalledOnce();
  },
);
