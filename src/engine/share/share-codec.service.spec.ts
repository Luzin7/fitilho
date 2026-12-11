import { expect, it } from "vitest";
import {
  decodeClubShare,
  encodeClubShare,
  mergeSharedClub,
  partitionByPage,
  seedDemoWorkspace,
} from "@engine";
import { InvalidClubShareHashError } from "@shared/errors/domain-errors";

it("round trips a compressed share and rejects damaged hashes", () => {
  const club = seedDemoWorkspace().clubs[0];
  const hash = encodeClubShare(club);
  expect(hash.startsWith("#clube=")).toBe(true);
  expect(decodeClubShare(hash).club).toEqual(club);
  expect(() => decodeClubShare("#clube=%%%")).toThrow(
    InvalidClubShareHashError,
  );
  expect(() => decodeClubShare(hash.slice(0, -8))).toThrow(
    InvalidClubShareHashError,
  );
});

it("merges once without advancing the local page or unlocking incoming spoilers", () => {
  const workspace = seedDemoWorkspace();
  const local = workspace.clubs[0];
  const remote = {
    ...local,
    currentPage: 280,
    notes: [
      ...local.notes,
      { ...local.notes[9], id: "friend-note", body: "Segredo de outra pessoa" },
    ],
  };
  const first = mergeSharedClub(
    workspace,
    decodeClubShare(encodeClubShare(remote)).club,
  );
  const second = mergeSharedClub(first.workspace, remote);
  expect([
    first.addedNotesCount,
    second.addedNotesCount,
    second.workspace.clubs[0].currentPage,
  ]).toEqual([1, 0, 48]);
  expect(
    second.workspace.clubs[0].notes.filter((note) => note.id === "friend-note"),
  ).toHaveLength(1);
  expect(
    partitionByPage(second.workspace.clubs[0]).unlockedNotes.map(
      (note) => note.id,
    ),
  ).not.toContain("friend-note");
  expect(
    partitionByPage(second.workspace.clubs[0]).lockedNotes.map(
      (note) => note.id,
    ),
  ).toContain("friend-note");
});
