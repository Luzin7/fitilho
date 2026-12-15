import { detailPulseRows, pulseRows } from './pulse.repository';
export { recordClubProgressStatements } from './pulse.repository';

export type Context = { db: D1Database; userId: string };
type PulseRow = { id: string; clubId: string; clubName: string; bookTitle: string; page: number; createdAt: string; authorName?: string; memberName?: string; body?: string; tone?: string | null };
export function pulseLimit(value: string | undefined): number {
  if (value === undefined || !/^-?\d+$/.test(value)) return 10;
  return Math.max(1, Math.min(20, Number(value)));
}
export async function getClubPulse({ db, userId, limit }: Context & { limit: number }) {
  const results = await pulseRows({ db, userId, limit });
  const count = results[0].results[0] as { count: number } | undefined;
  const open = (results[1].results as PulseRow[]).map(row => ({ ...row, type: 'club_note' as const, locked: false as const }));
  const locked = (results[2].results as PulseRow[]).map(row => ({ ...row, type: 'club_note' as const, locked: true as const }));
  const progress = (results[3].results as PulseRow[]).map(row => ({ ...row, type: 'club_progress' as const }));
  const items = [...open, ...locked, ...progress].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, limit);
  return { hasClubs: Boolean(count?.count), items };
}

export type DetailContext = Context & { clubId: string; limit: number; filter: 'all' | 'notes' | 'locked' };
type ReactionRow = { noteId: string; reactionKey: string; userId: string };

export function pulseFilter(value: string | undefined): 'all' | 'notes' | 'locked' | null {
  if (value === undefined || value === 'all') return 'all';
  if (value === 'notes' || value === 'locked') return value;
  return null;
}

export function clubPulseLimit(value: string | undefined): number {
  if (value === undefined || !/^-?\d+$/.test(value)) return 30;
  return Math.max(1, Math.min(50, Number(value)));
}

function reactionSummary(rows: ReactionRow[], noteId: string, userId: string) {
  const reactions = { senti_igual: 0, boa_leitura: 0, marquei: 0 };
  const myReactions: string[] = [];
  for (const row of rows) {
    if (row.noteId !== noteId || !(row.reactionKey in reactions)) continue;
    reactions[row.reactionKey as keyof typeof reactions]++;
    if (row.userId === userId) myReactions.push(row.reactionKey);
  }
  return { reactions, myReactions };
}

export async function getSingleClubPulse({ db, userId, clubId, limit, filter }: DetailContext) {
  const result = await detailPulseRows({ db, userId, clubId, limit, filter });
  const counts = result[0].results[0] as { unlockedNotes: number | null; lockedNotes: number | null };
  const locked = (result[1].results as PulseRow[]).map(row => ({ ...row, type: 'club_note' as const, locked: true as const }));
  const reactions = (result[3]?.results ?? []) as ReactionRow[];
  const open = ((result[2]?.results ?? []) as PulseRow[]).map(row => ({ ...row, type: 'club_note' as const, locked: false as const, ...reactionSummary(reactions, row.id, userId) }));
  const progress = ((result[4]?.results ?? []) as PulseRow[]).map(row => ({ ...row, type: 'club_progress' as const }));
  return { counts: { unlockedNotes: counts.unlockedNotes ?? 0, lockedNotes: counts.lockedNotes ?? 0 }, items: [...locked, ...open, ...progress].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id)).slice(0, limit) };
}
