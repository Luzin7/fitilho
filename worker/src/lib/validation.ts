export function page(value: unknown, max: number): value is number {
  return Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= max;
}

export function tone(value: unknown): boolean {
  return value === undefined
    || value === null
    || (typeof value === 'string' && ['trecho', 'reflexao', 'virada', 'sorriso', 'tocou_fundo'].includes(value));
}

export function halfStar(value: unknown): boolean {
  return value === null
    || (typeof value === 'number'
      && Number.isFinite(value)
      && value >= 0.5
      && value <= 5
      && Math.round(value * 2) === value * 2);
}

export function editionLabel(value: unknown): string | null {
  if (value === undefined || value === null) return '';
  return typeof value === 'string' && value.trim().length <= 120 ? value.trim() : null;
}

export function isCalendarDay(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return isCalendarDay(Number(value.slice(0, 4)), Number(value.slice(5, 7)), Number(value.slice(8, 10)));
}

export function parseDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const parts = /^(\d{4})-(\d{2})-(\d{2})(?:$|T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$)/.exec(value);
  if (!parts || !isCalendarDay(Number(parts[1]), Number(parts[2]), Number(parts[3]))) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export const COVER_THEMES = ['sebo_creme', 'noturno_tinta', 'risografia_terracota', 'floresta_classico'];

export function isCoverTheme(value: unknown): value is string {
  return typeof value === 'string' && COVER_THEMES.includes(value);
}

export function coverTheme(value: unknown): string {
  return isCoverTheme(value) ? value : 'sebo_creme';
}
