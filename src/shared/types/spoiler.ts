import type { ReadingNote } from "./club";

export interface NextUnlockCluster {
  nextPage: number;
  pagesUntilNext: number;
  notesAtNextPage: number;
  notesWithinWindow: number;
  windowPages: number;
}

export interface SpoilerPartition {
  currentPage: number;
  totalPages: number;
  progressPercent: number;
  pagesRemaining: number;
  isNextBookVoteOpen: boolean;
  unlockedNotes: ReadingNote[];
  lockedNotes: ReadingNote[];
  nextCluster: NextUnlockCluster | null;
}
