export { member, wall, wallStatements, clubSummaryStatements, leaveClub } from './club-data.repository';

type SummaryRow = { clubId: string; membersCount: number; minMemberPage: number; maxMemberPage: number; lockedNotesAheadCount: number; lastActivityAt: string | null };
type ProgressRow = { clubId: string; userId: string; role: string; displayName: string; currentPage: number; isMe: number };

export function clubSummaries(results: D1Result[]): Map<string, Record<string, unknown>> {
  const members = results[1].results as ProgressRow[];
  return new Map((results[0].results as SummaryRow[]).map(({ clubId, ...summary }) => [clubId, {
    ...summary,
    membersProgress: members.filter(row => row.clubId === clubId).map(({ userId, role, displayName, currentPage, isMe }) => ({ userId, role, displayName, currentPage, isMe: Boolean(isMe) })),
  }]));
}
