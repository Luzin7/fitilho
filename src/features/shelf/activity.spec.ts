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
    [log("1", "2026-01-02", 20), log("2", "2026-12-15", 8), log("3", "2025-12-15", 100)],
    2026,
  );
  expect(stats).toMatchObject({
    finishedYear: 1,
    finishedTotal: 1,
    pages: 128,
    average: 4,
    longest: { totalPages: 100 },
  });
});

it("inclui livros concluídos sem alterar o ritmo nem o gráfico mensal", async () => {
  const { computeAnnualReadPages, computeMonthlyPages, computeProfileMemory } = await import("@features/shelf/activity");
  const book = { id: "a", title: "A", author: "B", totalPages: 200, currentPage: 200,
    theme: "sebo_creme" as const, notes: [], createdAt: "2026-01-01", status: "finished" as const, finishedAt: "2026-06-01" };
  expect(computeAnnualReadPages([book], [], 2026)).toBe(200);
  expect(computeProfileMemory([book], [], 2026).pages).toBe(200);
  expect(computeMonthlyPages(computeDailyPages([]), 2026)).toEqual(Array(12).fill(0));
  expect(computeDailyPace(computeDailyPages([]), "2026-06-01")).toBe(0);
  expect(computeAnnualReadPages([book], [{ ...log("1", "2026-06-01", 40), bookId: "a" }], 2026)).toBe(200);
  expect(computeAnnualReadPages([book], [{ ...log("1", "2026-06-01", 240), bookId: "a" }], 2026)).toBe(240);
  const reading = { ...book, id: "b", status: "reading" as const, finishedAt: undefined };
  const old = { ...book, id: "old", finishedAt: "2025-12-01" };
  const entries = [log("1", "2026-06-01", 24), { ...log("2", "2025-12-01", 200), bookId: "old" }];
  expect(computeAnnualReadPages([book, reading, old], entries, 2026)).toBe(224);
});

it("aplica piso de zero por livro e dia, inclusive para livros removidos", async () => {
  const { computeAnnualReadPages } = await import("@features/shelf/activity");
  const entries = [
    { ...log("1", "2026-02-01", 10), bookId: "removed" },
    { ...log("2", "2026-02-01", -20), bookId: "removed" },
    { ...log("3", "2026-02-01", 3), bookId: "removed" },
    { ...log("4", "2026-02-01", 4), bookId: null },
  ];
  expect(computeAnnualReadPages([], entries, 2026)).toBe(7);
});
