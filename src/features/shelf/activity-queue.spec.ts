import { describe, expect, it, vi } from "vitest";
import { checkInNotice } from "@features/shelf/activity";
import { drainActivity, type ActivityQueue } from "@features/shelf/activity-queue";

describe("sincronização concorrente do check-in", () => {
  it.each([true, false])("aguarda o POST e informa o resultado (sucesso: %s)", async (success) => {
    const queue: ActivityQueue = { promise: null, again: false };
    let pending = true;
    let resolvePost!: (value: boolean) => void;
    const response = new Promise<boolean>((resolve) => { resolvePost = resolve; });
    const post = vi.fn(() => response);
    const sync = async () => {
      if (!pending) return;
      if (await post()) pending = false;
    };
    const fromFlush = drainActivity(queue, sync);
    await Promise.resolve();
    let notice = "";
    const fromCheckIn = drainActivity(queue, sync).then(() => {
      notice = checkInNotice(pending, 10);
    });
    await Promise.resolve();
    expect(notice).toBe("");
    resolvePost(success);
    await Promise.all([fromFlush, fromCheckIn]);
    expect(notice).toContain(success ? "+10 págs hoje" : "sincronização pendente");
    expect(post).toHaveBeenCalledTimes(success ? 1 : 2);
  });
});
