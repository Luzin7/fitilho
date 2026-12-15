import { expect, it } from "vitest";
import {
  computeDailyPages,
  computeDailyPace,
  computeStreak,
  computeWeeklyHabit,
  computeYearPages,
  type ActivityLog,
} from "@features/shelf/activity";
function log(id: string, localDate: string, pagesDelta: number): ActivityLog {
  return {
    id,
    bookId: "b",
    localDate,
    pagesDelta,
    fromPage: 0,
    toPage: 0,
    recordedAt: `${localDate}T12:00:0${id}Z`,
  };
}
it("floors each day's regressions without subtracting earlier days", () => {
  const days = computeDailyPages([
    log("1", "2026-12-10", 12),
    log("2", "2026-12-11", 8),
    log("3", "2026-12-11", -10),
    log("4", "2026-12-11", 3),
  ]);
  expect(days).toEqual({ "2026-12-10": 12, "2026-12-11": 3 });
  expect(computeYearPages(days, 2026)).toBe(15);
  expect(computeStreak(days, "2026-12-11")).toBe(2);
  expect(computeDailyPace(days, "2026-12-11")).toBe(15 / 7);
  expect(computeWeeklyHabit(days, "2026-12-11")[5]).toMatchObject({
    date: "2026-12-11",
    pages: 3,
    today: true,
  });
});

it("distribui páginas por mês e limita a retrospectiva a dezembro", async () => {
  const { computeMonthlyPages, isRetrospectiveSeason, computeProfileMemory } =
    await import("@features/shelf/activity");
  const days = { "2026-01-02": 20, "2026-12-15": 8, "2025-12-15": 100 };
  const months = computeMonthlyPages(days, 2026);
  expect(months).toHaveLength(12);
  expect(months.reduce((a, b) => a + b, 0)).toBe(28);
  expect(isRetrospectiveSeason("2026-12-01")).toBe(true);
  expect(isRetrospectiveSeason("2026-12-31")).toBe(true);
  expect(isRetrospectiveSeason("2027-01-01")).toBe(false);
  expect(isRetrospectiveSeason("2026-11-30")).toBe(false);
  const base = {
    id: "a",
    title: "A",
    author: "B",
    totalPages: 100,
    currentPage: 100,
    theme: "sebo_creme" as const,
    notes: [],
    createdAt: "2026-01-01",
  };
  const stats = computeProfileMemory(
    [
      { ...base, status: "finished", finishedAt: "2026-01-02", rating: 4 },
      { ...base, id: "b", status: "want_to_read", totalPages: 1000 },
    ],
    days,
    2026,
  );
  expect(stats).toMatchObject({
    finishedYear: 1,
    finishedTotal: 1,
    pages: 28,
    average: 4,
    longest: { totalPages: 100 },
  });
});
