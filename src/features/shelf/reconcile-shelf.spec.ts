import { expect, it } from "vitest";
import { emptyData } from "@features/shelf/model";
import { goalKey } from "@features/shelf/activity";
import { reconcileShelf } from "@features/shelf/reconcile-shelf";

it("preserva meta pendente e isola as metas de outra conta", () => {
  const goalA = { year: 2026, targetBooks: 10, updatedAt: "2026-01", syncOwner: "a", syncPending: true };
  const goalB = { year: 2026, targetBooks: 4, updatedAt: "2026-01", syncOwner: "b" };
  const local = { ...emptyData, goals: { [goalKey(2026, "a")]: goalA, [goalKey(2026, "b")]: goalB } };
  const merged = reconcileShelf(local, [], { year: 2026, goal: null, progressLogs: [] }, "a");
  expect(merged.goals?.[goalKey(2026, "a")]).toEqual(goalA);
  expect(merged.goals?.[goalKey(2026, "b")]).toEqual(goalB);
});

it("remove a meta sincronizada quando o servidor informa ausência", () => {
  const goal = { year: 2026, targetBooks: 10, updatedAt: "2026-01", syncOwner: "a" };
  const local = { ...emptyData, goals: { [goalKey(2026, "a")]: goal } };
  const merged = reconcileShelf(local, [], { year: 2026, goal: null, progressLogs: [] }, "a");
  expect(merged.goals).toEqual({});
});
