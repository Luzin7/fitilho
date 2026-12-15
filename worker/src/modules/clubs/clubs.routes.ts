import type { Hono } from 'hono';
import type { Env } from '@shared/http/env';
import { handleGetClubs, handleGetClubsPulse, handleGetClubsById, handlePutClubsByIdMilestone, handlePostClubs, handlePostClubsJoinByInvitecode, handleDeleteClubsByIdMembersMe, handleDeleteClubsByIdMembersByMemberId, handleGetClubsByIdPulse, handleGetClubsByIdWall, handlePatchClubsByIdProgress, handlePostClubsByIdNotes, handlePostClubsByIdNotesByNoteidReact, handlePostClubsByIdCandidates, handlePostClubsByIdCandidatesByCandidateidVote, handlePostClubsByIdCandidatesByCandidateidPromote } from './clubs.handlers';

export function registerClubs(app: Hono<Env>) {
  app.get('/api/clubs', handleGetClubs);
  app.get('/api/clubs/pulse', handleGetClubsPulse);
  app.get('/api/clubs/:id', handleGetClubsById);
  app.put('/api/clubs/:id/milestone', handlePutClubsByIdMilestone);
  app.post('/api/clubs', handlePostClubs);
  app.post('/api/clubs/join/:inviteCode', handlePostClubsJoinByInvitecode);
  app.delete('/api/clubs/:id/members/me', handleDeleteClubsByIdMembersMe);
  app.delete('/api/clubs/:id/members/:memberId', handleDeleteClubsByIdMembersByMemberId);
  app.get('/api/clubs/:id/pulse', handleGetClubsByIdPulse);
  app.get('/api/clubs/:id/wall', handleGetClubsByIdWall);
  app.patch('/api/clubs/:id/progress', handlePatchClubsByIdProgress);
  app.post('/api/clubs/:id/notes', handlePostClubsByIdNotes);
  app.post('/api/clubs/:id/notes/:noteId/react', handlePostClubsByIdNotesByNoteidReact);
  app.post('/api/clubs/:id/candidates', handlePostClubsByIdCandidates);
  app.post('/api/clubs/:id/candidates/:candidateId/vote', handlePostClubsByIdCandidatesByCandidateidVote);
  app.post('/api/clubs/:id/candidates/:candidateId/promote', handlePostClubsByIdCandidatesByCandidateidPromote);
}
