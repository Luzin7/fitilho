import type { WorkspaceState } from "@shared/types/club";
import type { BackupArchiveV1 } from "@shared/types/share";
import { InvalidBackupArchiveError } from "@shared/errors/domain-errors";
import { isValidWorkspace } from "@engine/storage/validate-workspace";
export function exportBackup(
  workspace: WorkspaceState,
  exportedAtIso = new Date().toISOString(),
): string {
  if (!isValidWorkspace(workspace) || Number.isNaN(Date.parse(exportedAtIso)))
    throw new InvalidBackupArchiveError("Backup inválido.");
  const archive: BackupArchiveV1 = {
    format: "orelha-backup",
    schemaVersion: 1,
    exportedAtIso,
    workspace,
  };
  return JSON.stringify(archive, null, 2);
}
export function importBackup(json: string): WorkspaceState {
  if (json.length > 2_000_000)
    throw new InvalidBackupArchiveError("Backup muito grande.");
  try {
    const archive: unknown = JSON.parse(json);
    if (!archive || typeof archive !== "object")
      throw new InvalidBackupArchiveError("Backup inválido.");
    const value = archive as Partial<BackupArchiveV1>;
    if (
      value.format !== "orelha-backup" ||
      value.schemaVersion !== 1 ||
      !value.exportedAtIso ||
      Number.isNaN(Date.parse(value.exportedAtIso)) ||
      !isValidWorkspace(value.workspace)
    )
      throw new InvalidBackupArchiveError("Backup inválido.");
    return structuredClone(value.workspace);
  } catch {
    throw new InvalidBackupArchiveError("Backup inválido.");
  }
}
