import type { ReadingClub, WorkspaceState } from "@shared/types/club";
import { COVER_THEMES, MOOD_PRESETS } from "@shared/constants/presets";
import { validateHttpsUrl } from "@shared/utils/url";
type RecordValue = Record<string, unknown>;
function object(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function str(value: unknown, max = 500): value is string {
  return typeof value === "string" && value.length <= max;
}
function id(value: unknown): value is string {
  return str(value, 120) && value.trim().length > 0;
}
function num(value: unknown, max = 100000): value is number {
  return (
    Number.isSafeInteger(value) &&
    (value as number) >= 0 &&
    (value as number) <= max
  );
}
function array(value: unknown, max: number): value is unknown[] {
  return Array.isArray(value) && value.length <= max;
}
function date(value: unknown): boolean {
  return (
    str(value, 40) &&
    /^\d{4}-\d\d-\d\dT/.test(value) &&
    !Number.isNaN(Date.parse(value))
  );
}
function cover(value: unknown): boolean {
  return COVER_THEMES.some((theme) => theme === value);
}
export function isValidBookDetails(value: unknown): boolean {
  return (
    object(value) &&
    id(value.title) &&
    id(value.author) &&
    num(value.totalPages) &&
    value.totalPages > 0
  );
}
function book(value: unknown): boolean {
  return (
    isValidBookDetails(value) &&
    object(value) &&
    str(value.editionLabel, 200) &&
    cover(value.coverTheme)
  );
}
function optionalReactionCounts(value: unknown): boolean {
  if (value === undefined) return true;
  if (!object(value)) return false;
  return Object.entries(value).every(
    ([key, count]) =>
      ["senti_igual", "boa_leitura", "marquei"].includes(key) && num(count),
  );
}
function note(value: unknown, maxPage: number): boolean {
  if (
    !object(value) ||
    !id(value.id) ||
    !num(value.page, maxPage) ||
    !id(value.authorName) ||
    !str(value.authorHandle, 120)
  )
    return false;
  if (
    !MOOD_PRESETS.some((mood) => mood === value.mood) ||
    !array(value.tropes, 20) ||
    !value.tropes.every((item) => str(item, 120)) ||
    !str(value.body, 2000) ||
    !value.body.trim()
  )
    return false;
  if (
    !object(value.reactions) ||
    !num(value.reactions.surtei) ||
    !num(value.reactions.ri) ||
    !num(value.reactions.chorei)
  )
    return false;
  if (
    value.tone !== undefined &&
    !["trecho", "reflexao", "virada", "sorriso", "tocou_fundo"].includes(
      String(value.tone),
    )
  )
    return false;
  if (!optionalReactionCounts(value.discreteReactions)) return false;
  return date(value.createdAtIso);
}
function safeUrl(value: unknown): boolean {
  if (value === null) return true;
  if (!str(value, 2048)) return false;
  try {
    validateHttpsUrl(value);
    return true;
  } catch {
    return false;
  }
}
function candidate(value: unknown): boolean {
  if (!object(value) || !id(value.id) || !isValidBookDetails(value))
    return false;
  if (
    !str(value.pitch, 2000) ||
    !cover(value.coverTheme) ||
    !id(value.suggestedBy) ||
    !array(value.voterIds, 1000) ||
    !value.voterIds.every(id)
  )
    return false;
  if (
    !safeUrl(value.purchaseUrl) ||
    typeof value.isAffiliateLink !== "boolean" ||
    !date(value.createdAtIso)
  )
    return false;
  return new Set(value.voterIds).size === value.voterIds.length;
}
function completed(value: unknown): boolean {
  return (
    object(value) &&
    id(value.id) &&
    id(value.title) &&
    id(value.author) &&
    num(value.totalPages) &&
    value.totalPages > 0 &&
    date(value.finishedAtIso) &&
    num(value.notesCount)
  );
}
function uniqueIds(values: unknown[]): boolean {
  return (
    new Set(values.map((value) => (value as RecordValue).id)).size ===
    values.length
  );
}
function soloNote(value: unknown, totalPages: number): boolean {
  if (
    !object(value) ||
    !id(value.id) ||
    !num(value.page, totalPages) ||
    !str(value.body, 2000) ||
    !value.body.trim() ||
    !date(value.createdAt)
  )
    return false;
  return (
    value.tone === undefined ||
    ["trecho", "reflexao", "virada", "sorriso", "tocou_fundo"].includes(
      String(value.tone),
    )
  );
}
function soloReading(value: unknown): boolean {
  if (
    !object(value) ||
    !id(value.id) ||
    !book(value.book) ||
    !object(value.book)
  )
    return false;
  if (
    !num(value.currentPage, value.book.totalPages as number) ||
    !["reading", "finished", "paused"].includes(String(value.status))
  )
    return false;
  if (
    !date(value.startedAt) ||
    !date(value.updatedAt) ||
    (value.finishedAt !== undefined && !date(value.finishedAt))
  )
    return false;
  const totalPages = (value.book as RecordValue).totalPages as number;
  return (
    array(value.notes, 1000) &&
    value.notes.every((item) => soloNote(item, totalPages)) &&
    uniqueIds(value.notes)
  );
}
function soloWorkspace(value: RecordValue): boolean {
  if (
    value.soloReadings === undefined &&
    value.activeSoloId === undefined &&
    value.themeMode === undefined &&
    value.userProfile === undefined
  )
    return true;
  if (
    !array(value.soloReadings, 1000) ||
    !value.soloReadings.every(soloReading) ||
    !uniqueIds(value.soloReadings)
  )
    return false;
  if (
    value.activeSoloId !== null &&
    (!id(value.activeSoloId) ||
      !value.soloReadings.some(
        (item) => (item as RecordValue).id === value.activeSoloId,
      ))
  )
    return false;
  if (value.themeMode !== "paper" && value.themeMode !== "night") return false;
  if (
    !object(value.userProfile) ||
    !id(value.userProfile.displayName) ||
    !str(value.userProfile.handle, 120)
  )
    return false;
  return ["local", "guest", "google"].includes(
    String(value.userProfile.authMode),
  );
}
export function isValidClub(value: unknown): value is ReadingClub {
  if (
    !object(value) ||
    !id(value.id) ||
    !id(value.name) ||
    !str(value.tagline, 500) ||
    !book(value.book)
  )
    return false;
  const bookValue = value.book as RecordValue;
  if (
    !num(value.currentPage, bookValue.totalPages as number) ||
    !date(value.createdAtIso)
  )
    return false;
  if (
    !array(value.notes, 1000) ||
    !value.notes.every((item) => note(item, bookValue.totalPages as number)) ||
    !uniqueIds(value.notes)
  )
    return false;
  if (
    !array(value.candidates, 100) ||
    !value.candidates.every(candidate) ||
    !uniqueIds(value.candidates)
  )
    return false;
  return (
    array(value.completedBooks, 1000) &&
    value.completedBooks.every(completed) &&
    uniqueIds(value.completedBooks)
  );
}
export function isValidWorkspace(value: unknown): value is WorkspaceState {
  if (
    !object(value) ||
    value.schemaVersion !== 1 ||
    !(id(value.activeClubId) || value.activeClubId === "") ||
    !object(value.reader)
  )
    return false;
  if (
    !id(value.reader.id) ||
    !id(value.reader.displayName) ||
    !str(value.reader.handle, 120)
  )
    return false;
  if (
    !array(value.clubs, 100) ||
    !value.clubs.every(isValidClub) ||
    !uniqueIds(value.clubs)
  )
    return false;
  if (!soloWorkspace(value)) return false;
  if (value.activeClubId === "")
    return value.clubs.length === 0 && value.soloReadings !== undefined;
  return value.clubs.some(
    (club) => (club as ReadingClub).id === value.activeClubId,
  );
}
