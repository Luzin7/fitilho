import type { WorkspaceState } from "@shared/types/club";
import type { ClubRepository } from "@shared/types/repository";
export class InMemoryClubRepository implements ClubRepository {
  private workspace: WorkspaceState | null = null;
  async loadWorkspace(): Promise<WorkspaceState | null> {
    return this.workspace ? structuredClone(this.workspace) : null;
  }
  async saveWorkspace(state: WorkspaceState): Promise<void> {
    this.workspace = structuredClone(state);
  }
  async clearAll(): Promise<void> {
    this.workspace = null;
  }
}
