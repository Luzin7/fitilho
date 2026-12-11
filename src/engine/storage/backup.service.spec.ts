import { expect, it } from "vitest";
import {
  exportBackup,
  importBackup,
  InMemoryClubRepository,
  seedDemoWorkspace,
} from "@engine";
import { InvalidBackupArchiveError } from "@shared/errors/domain-errors";

it("round trips a v1 backup through the repository", async () => {
  const workspace = seedDemoWorkspace();
  const json = exportBackup(workspace, "2026-01-01T00:00:00Z");
  expect(JSON.parse(json)).toMatchObject({
    format: "orelha-backup",
    schemaVersion: 1,
    exportedAtIso: "2026-01-01T00:00:00Z",
  });
  const repository = new InMemoryClubRepository();
  expect(await repository.loadWorkspace()).toBeNull();
  await repository.saveWorkspace(importBackup(json));
  expect(await repository.loadWorkspace()).toEqual(workspace);
});

it.each(["{", "{}", '{"format":"orelha-backup","schemaVersion":2}'])(
  "rejects invalid backup %s",
  (json) => {
    expect(() => importBackup(json)).toThrow(InvalidBackupArchiveError);
  },
);
