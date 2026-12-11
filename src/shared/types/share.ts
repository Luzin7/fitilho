import type { ReadingClub, WorkspaceState } from './club';

export interface ClubMergeResult {
  workspace: WorkspaceState;
  importedClubId: string;
  addedNotesCount: number;
  addedCandidatesCount: number;
  preservedLocalPage: number;
}

export interface BackupArchiveV1 {
  format: 'orelha-backup';
  schemaVersion: 1;
  exportedAtIso: string;
  workspace: WorkspaceState;
}

export interface DecodedClubShare {
  club: ReadingClub;
  encodedLength: number;
}
