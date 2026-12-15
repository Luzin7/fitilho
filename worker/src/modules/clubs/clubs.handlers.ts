import { CannotRemoveOwnerError, MemberNotFoundError } from './clubs.errors';
import { removeClubMember } from './clubs.repository';
import { presentError } from '@shared/errors/error.presenter';
import { AccessDeniedError, InvalidGoalError, GoalExceedsCurrentBookError, InvalidClubError, InvalidInviteError, ClubNotFoundError, InvalidFilterError, InvalidPageError, InvalidNoteError, InvalidReactionError, NoteUnavailableError, InvalidSuggestionError, SuggestionNotFoundError } from './clubs.errors';
import type { Context } from 'hono';
import type { Env } from '@shared/http/env';
import { body, id, label, now } from '@shared/http/request';
import { coverTheme, isCalendarDate, page, tone } from '@shared/http/validation';
import { member, wall, clubSummaries, leaveClub } from './club.service';
import { getClubPulse, pulseLimit, getSingleClubPulse, pulseFilter, clubPulseLimit } from './pulse.service';
import { queuePush } from '@modules/push/push-queue';
import { candidateBook, candidateVote, clubDetailRows, deleteMilestone, insertCandidate, insertClub, insertClubNote, insertReaction, joinClub, listClubRows, lookupInvite, openCandidate, promoteBook, saveMilestone, setCandidateVote, updateClubProgress, visibleReaction } from './clubs.repository';


export const handleGetClubs = async (c: Context<Env>) => {
  const userId = c.get('userId');
  const results = await listClubRows(c.env.DB, userId);
  const summaries = clubSummaries(results.slice(1));
  return c.json((results[0].results as Array<Record<string, unknown>>).map(({ milestone_page, milestone_date, ...row }) => ({
    ...row,
    milestone: milestone_page ? { targetPage: milestone_page, targetDate: milestone_date } : null,
    ...summaries.get(String(row.id)),
  })));
};

export const handleGetClubsPulse = async (c: Context<Env>) => c.json(await getClubPulse({
  db: c.env.DB,
  userId: c.get('userId'),
  limit: pulseLimit(c.req.query('limit')),
}));

export const handleGetClubsById = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const results = await clubDetailRows({ db: c.env.DB, userId, clubId });
  const club = results[0].results[0] as { id: string; name: string; tagline: string; invite_code: string; my_role: string; current_page: number; book_title: string; book_author: string; total_pages: number; book_cover_theme: string; milestone_page: number | null; milestone_date: string | null } | undefined;
  if (!club) return presentError(c, new AccessDeniedError());
  const candidates = results[1] as D1Result<{ id: string; title: string; author: string; total_pages: number; pitch: string; cover_theme: string; suggested_by: string; created_at: string; votes_count: number; voted_by_me: number }>;
  const summary = clubSummaries(results.slice(2)).get(clubId);
  return c.json({
    id: club.id,
    name: club.name,
    tagline: club.tagline,
    inviteCode: club.invite_code,
    myRole: club.my_role,
    ...summary,
    currentPage: club.current_page,
    book: {
      title: club.book_title,
      author: club.book_author,
      totalPages: club.total_pages,
      coverTheme: club.book_cover_theme,
    },
    milestone: club.milestone_page ? { targetPage: club.milestone_page, targetDate: club.milestone_date } : null,
    candidates: candidates.results.map(row => ({
      id: row.id,
      title: row.title,
      author: row.author,
      totalPages: row.total_pages,
      pitch: row.pitch,
      coverTheme: row.cover_theme,
      suggestedBy: row.suggested_by,
      createdAt: row.created_at,
      votesCount: row.votes_count,
      votedByMe: row.voted_by_me === 1,
    })),
  });
};

async function clearMilestone({ db, clubId, userId }: { db: D1Database; clubId: string; userId: string }): Promise<boolean> {
  const access = await member(db, clubId, userId);
  if (!access || access.role !== 'owner') return false;
  await deleteMilestone({ db, clubId, userId });
  return true;
}

async function clearMilestoneResponse({ c, clubId, userId }: { c: Context<Env>; clubId: string; userId: string }) {
  if (!await clearMilestone({ db: c.env.DB, clubId, userId })) return presentError(c, new AccessDeniedError());
  return c.json({ milestone: null });
}

export const handlePutClubsByIdMilestone = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m || m.role !== 'owner') return presentError(c, new AccessDeniedError());
  const input = await body(c.req.raw);
  const targetPage = input.targetPage;
  const targetDate = input.targetDate;
  if (input.clear === true || (targetPage === null && targetDate === null)) return clearMilestoneResponse({ c, clubId, userId });
  if (!page(targetPage, m.total_pages) || targetPage < 1 || !isCalendarDate(targetDate)) {
    return presentError(c, new InvalidGoalError());
  }
  const timestamp = now();
  const result = await saveMilestone({ db: c.env.DB, clubId, userId, targetPage, targetDate, timestamp });
  if (!result[0].meta.changes) return presentError(c, new AccessDeniedError());
  if (result[1].meta.changes) return presentError(c, new GoalExceedsCurrentBookError());
  return c.json({ milestone: { targetPage, targetDate } });
};

export const handlePostClubs = async (c: Context<Env>) => {
  const input = await body(c.req.raw);
  const book = typeof input.book === 'object' && input.book ? input.book as Record<string, unknown> : {};
  const name = label(input.name);
  const title = label(book.title);
  const author = label(book.author);
  const total = book.totalPages;
  if (!name || !title || !author || !page(total, 100000) || total === 0) return presentError(c, new InvalidClubError());
  const clubId = id();
  const bookId = id();
  const inviteCode = crypto.randomUUID().replaceAll('-', '');
  const timestamp = now();
  const user = c.get('userId');
  await insertClub({ db: c.env.DB, book: [bookId, title, author, total, coverTheme(book.coverTheme), timestamp], club: [clubId, user, name, bookId, inviteCode, timestamp], membership: [clubId, user, 'owner', timestamp, timestamp] });
  return c.json({ id: clubId, inviteCode }, 201);
};

export const handlePostClubsJoinByInvitecode = async (c: Context<Env>) => {
  const club = await lookupInvite(c.env.DB, c.req.param('inviteCode')!);
  if (!club) return presentError(c, new InvalidInviteError());
  const timestamp = now();
  const result = await joinClub({ db: c.env.DB, clubId: club.id, userId: c.get('userId'), timestamp });
  if (result.meta.changes === 1) queuePush(c, { type: 'memberJoined', clubId: club.id, actorId: c.get('userId') });
  return c.json({ id: club.id });
};

export const handleDeleteClubsByIdMembersMe = async (c: Context<Env>) => {
  const ok = await leaveClub({ db: c.env.DB, clubId: c.req.param('id')!, userId: c.get('userId') });
  if (!ok) return presentError(c, new ClubNotFoundError());
  return c.json({ ok: true });
};

export const handleGetClubsByIdPulse = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const current = await member(c.env.DB, clubId, userId);
  if (!current) return presentError(c, new AccessDeniedError());
  const filter = pulseFilter(c.req.query('filter'));
  if (!filter) return presentError(c, new InvalidFilterError());
  const pulse = await getSingleClubPulse({ db: c.env.DB, userId, clubId, filter, limit: clubPulseLimit(c.req.query('limit')) });
  return c.json({ clubId, currentPage: current.current_page, totalPages: current.total_pages, ...pulse });
};

export const handleGetClubsByIdWall = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return presentError(c, new AccessDeniedError());
  return c.json({
    ...await wall(c.env.DB, { clubId, userId }),
    total_pages: m.total_pages,
    book_title: m.book_title,
    book_author: m.book_author,
  });
};

export const handlePatchClubsByIdProgress = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return presentError(c, new AccessDeniedError());
  const input = await body(c.req.raw);
  if (!page(input.currentPage, m.total_pages)) return presentError(c, new InvalidPageError());
  const timestamp = now();
  const result = await updateClubProgress({ db: c.env.DB, clubId, userId, bookId: m.active_book_id, newPage: input.currentPage, timestamp });
  return c.json({
    currentPage: input.currentPage,
    progressPercent: Math.floor(input.currentPage * 100 / m.total_pages),
    isNextBookVoteOpen: input.currentPage * 100 >= m.total_pages * 80,
    unlocked: result[3].results,
    lockedTeasers: result[4].results,
  });
};

export const handlePostClubsByIdNotes = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return presentError(c, new AccessDeniedError());
  const input = await body(c.req.raw);
  const text = label(input.body, 2000);
  if (!text || !page(input.page, m.total_pages) || input.page === 0 || input.page > m.current_page || !tone(input.tone)) {
    return presentError(c, new InvalidNoteError());
  }
  const noteId = id();
  await insertClubNote(c.env.DB, [noteId, userId, m.active_book_id, clubId, input.page, text, label(input.tone) || null, now()]);
  queuePush(c, { type: 'clubNotes', clubId, actorId: userId, page: input.page as number, noteId });
  return c.json({ id: noteId }, 201);
};

export const handlePostClubsByIdNotesByNoteidReact = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return presentError(c, new AccessDeniedError());
  const input = await body(c.req.raw);
  if (!['senti_igual', 'boa_leitura', 'marquei'].includes(String(input.kind))) {
    return presentError(c, new InvalidReactionError());
  }
  const result = await insertReaction({ db: c.env.DB, kind: input.kind, timestamp: now(), noteId: c.req.param('noteId')!, clubId, userId });
  if (!result.meta.changes) {
    const existing = await visibleReaction({ db: c.env.DB, kind: input.kind, noteId: c.req.param('noteId')!, clubId, userId });
    if (!existing) return presentError(c, new NoteUnavailableError());
    return c.json({ ok: true });
  }
  queuePush(c, { type: 'noteReactions', clubId, actorId: userId, noteId: c.req.param('noteId')!, reaction: String(input.kind) });
  return c.json({ ok: true });
};

export const handlePostClubsByIdCandidates = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return presentError(c, new AccessDeniedError());
  const input = await body(c.req.raw);
  const title = label(input.title);
  const author = label(input.author);
  const pitch = label(input.pitch ?? '', 280);
  const total = input.totalPages;
  if (!title || !author || !page(total, 100000) || total === 0 || (input.pitch != null && !pitch && String(input.pitch).trim() !== '')) {
    return presentError(c, new InvalidSuggestionError());
  }
  const candidateId = id();
  await insertCandidate(c.env.DB, [candidateId, clubId, title, author, total, pitch, coverTheme(input.coverTheme), userId, now()]);
  return c.json({ id: candidateId }, 201);
};

export const handlePostClubsByIdCandidatesByCandidateidVote = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const candidateId = c.req.param('candidateId')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m) return presentError(c, new AccessDeniedError());
  const candidate = await openCandidate({ db: c.env.DB, candidateId, clubId });
  if (!candidate) return presentError(c, new SuggestionNotFoundError());
  const existing = await candidateVote({ db: c.env.DB, candidateId, userId });
  const voted = !existing;
  await setCandidateVote({ db: c.env.DB, candidateId, userId, clubId, voted, timestamp: now() });
  return c.json({ voted });
};

export const handlePostClubsByIdCandidatesByCandidateidPromote = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const userId = c.get('userId');
  const m = await member(c.env.DB, clubId, userId);
  if (!m || m.role !== 'owner') return presentError(c, new AccessDeniedError());
  const candidate = await candidateBook({ db: c.env.DB, candidateId: c.req.param('candidateId')!, clubId });
  if (!candidate) return presentError(c, new SuggestionNotFoundError());
  const bookId = id();
  const timestamp = now();
  const results = await promoteBook({ db: c.env.DB, bookId, clubId, userId, timestamp, candidate });
  if (!results[1].meta.changes) return presentError(c, new AccessDeniedError());
  queuePush(c, { type: 'bookPromoted', clubId, actorId: userId, bookTitle: candidate.title, bookAuthor: candidate.author });
  return c.json({ bookId });
};

export const handleDeleteClubsByIdMembersByMemberId = async (c: Context<Env>) => {
  const clubId = c.req.param('id')!;
  const memberId = c.req.param('memberId')!;
  const userId = c.get('userId');
  const access = await member(c.env.DB, clubId, userId);
  if (access?.role !== 'owner') return presentError(c, new AccessDeniedError());
  if (memberId === userId) return presentError(c, new CannotRemoveOwnerError());
  const removed = await removeClubMember({ db: c.env.DB, clubId, userId, memberId });
  if (removed) return c.json({ ok: true });
  const current = await member(c.env.DB, clubId, userId);
  if (current?.role !== 'owner') return presentError(c, new AccessDeniedError());
  return presentError(c, new MemberNotFoundError());
};
