import type { WorkspaceState } from './club';

export interface ClubRepository {
  loadWorkspace(): Promise<WorkspaceState | null>;
  saveWorkspace(state: WorkspaceState): Promise<void>;
  clearAll(): Promise<void>;
}
