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
export function ownerMatches(value: { syncOwner?: string }, owner: string | null) {
  return !value.syncOwner || value.syncOwner === owner;
}
export function goalForOwner(goals: Record<string, ReadingGoal>, year: number, owner: string | null) {
  const values = Object.values(goals).filter((goal) => goal.year === year && ownerMatches(goal, owner));
  return values.find((goal) => goal.syncOwner === owner) || values.find((goal) => !goal.syncOwner);
}
export function goalKey(year: number, owner: string | null) {
  return owner ? `${owner}:${year}` : String(year);
}
export function checkInNotice(pending: boolean, pages: number) {
  if (pending) return "Avanço guardado neste aparelho; sincronização pendente.";
  if (pages > 0) return `Avanço guardado · +${pages} págs hoje`;
  return "Avanço guardado.";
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
