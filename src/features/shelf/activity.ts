import type { PersonalBook } from "@features/shelf/model";

export interface ActivityLog {
  id: string;
  bookId: string | null;
  remoteSoloId?: string;
  localDate: string;
  fromPage: number;
  toPage: number;
  pagesDelta: number;
  recordedAt: string;
  syncPending?: boolean;
  syncOwner?: string;
  noteId?: string;
}
export interface ReadingGoal {
  year: number;
  targetBooks: number | null;
  targetPages?: number | null;
  updatedAt: string;
  syncPending?: boolean;
  syncOwner?: string;
}
export function ownerMatches(
  value: { syncOwner?: string },
  owner: string | null,
) {
  return (value.syncOwner || null) === owner;
}
export function goalForOwner(
  goals: Record<string, ReadingGoal>,
  year: number,
  owner: string | null,
) {
  const values = Object.values(goals).filter(
    (goal) => goal.year === year && ownerMatches(goal, owner),
  );
  return values.find((goal) => (goal.syncOwner || null) === owner);
}
export function goalKey(year: number, owner: string | null) {
  return owner ? `${owner}:${year}` : String(year);
}
export function checkInNotice(pending: boolean, pages: number) {
  if (pending) return "Avanço guardado neste aparelho; sincronização pendente.";
  if (pages > 0) return `Avanço guardado · +${pages} págs hoje`;
  return "Avanço guardado.";
}
export function isRetrospectiveSeason(today: string): boolean {
  return /^\d{4}-12-\d{2}$/.test(today);
}
export function computeMonthlyPages(
  days: Record<string, number>,
  year: number,
): number[] {
  const months = Array<number>(12).fill(0);
  for (const [date, pages] of Object.entries(days)) {
    if (!date.startsWith(`${year}-`)) continue;
    const month = Number(date.slice(5, 7));
    if (month >= 1 && month <= 12) months[month - 1] += pages;
  }
  return months;
}
export function computeProfileMemory(
  books: PersonalBook[],
  logs: ActivityLog[],
  year: number,
) {
  const finished = books.filter((book) => book.status === "finished");
  const finishedYear = finished.filter((book) =>
    book.finishedAt?.startsWith(`${year}-`),
  );
  const rated = books.filter((book) => book.rating != null);
  const candidates = finishedYear.length ? finishedYear : finished;
  const longest = [...candidates].sort(
    (a, b) =>
      b.totalPages - a.totalPages ||
      (b.finishedAt || b.createdAt).localeCompare(
        a.finishedAt || a.createdAt,
      ) ||
      a.title.localeCompare(b.title),
  )[0];
  return {
    finishedYear: finishedYear.length,
    finishedTotal: finished.length,
    pages: computeAnnualReadPages(books, logs, year),
    average: rated.length
      ? rated.reduce((sum, book) => sum + (book.rating || 0), 0) / rated.length
      : null,
    ratedCount: rated.length,
    longest: longest || null,
  };
}
export function todayLocalDate(date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone:
      Intl.DateTimeFormat().resolvedOptions().timeZone || "America/Sao_Paulo",
  }).format(date);
}
function shiftDate(date: string, days: number): string {
  const [year, month, day] = date.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days))
    .toISOString()
    .slice(0, 10);
}
export function computeDailyPages(logs: ActivityLog[]): Record<string, number> {
  const days: Record<string, number> = {};
  const ordered = [...logs].sort(
    (a, b) =>
      a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id),
  );
  for (const log of ordered)
    days[log.localDate] = Math.max(
      0,
      (days[log.localDate] || 0) + log.pagesDelta,
    );
  return days;
}
export function computeAnnualReadPages(
  books: PersonalBook[],
  logs: ActivityLog[],
  year: number,
): number {
  const grouped = new Map<string | null, ActivityLog[]>();
  for (const log of logs) {
    if (!log.localDate.startsWith(`${year}-`)) continue;
    const group = grouped.get(log.bookId) || [];
    group.push(log);
    grouped.set(log.bookId, group);
  }
  const totals = new Map<string | null, number>();
  for (const [bookId, entries] of grouped)
    totals.set(bookId, computeYearPages(computeDailyPages(entries), year));
  let pages = 0;
  for (const book of books) {
    if (book.status !== "finished" || !book.finishedAt?.startsWith(`${year}-`)) continue;
    pages += Math.max(book.totalPages || 0, totals.get(book.id) || 0);
    totals.delete(book.id);
  }
  for (const total of totals.values()) pages += total;
  return pages;
}
export function computeWeeklyHabit(
  days: Record<string, number>,
  today: string,
) {
  const [year, month, day] = today.split("-").map(Number);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return Array.from({ length: 7 }, (_, index) => {
    const date = shiftDate(today, index - weekday);
    return { date, pages: days[date] || 0, today: date === today };
  });
}
export function computeStreak(
  days: Record<string, number>,
  today: string,
): number {
  let date = days[today] ? today : shiftDate(today, -1);
  let streak = 0;
  while (days[date] > 0) {
    streak++;
    date = shiftDate(date, -1);
  }
  return streak;
}
export function computeYearPages(
  days: Record<string, number>,
  year: number,
): number {
  return Object.entries(days)
    .filter(([day]) => day.startsWith(`${year}-`))
    .reduce((sum, [, pages]) => sum + pages, 0);
}
export function computeDailyPace(
  days: Record<string, number>,
  today: string,
): number {
  return (
    Array.from(
      { length: 7 },
      (_, index) => days[shiftDate(today, -index)] || 0,
    ).reduce((a, b) => a + b, 0) / 7
  );
}
