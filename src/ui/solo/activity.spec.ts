import { expect, it } from "vitest";
import {
  computeDailyPages,
  computeDailyPace,
  computeStreak,
  computeWeeklyHabit,
  computeYearPages,
  type ActivityLog,
} from "./activity";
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
