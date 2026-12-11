import { expect, it } from "vitest";
import {
  seedDemoWorkspace,
  partitionByPage,
  updateCurrentPage,
  encodeClubShare,
  decodeClubShare,
  mergeSharedClub,
  suggestBookCandidate,
  buildReceiptModel,
} from "@engine";
import {
  InvalidClubShareHashError,
  UnsafeExternalUrlError,
} from "@shared/errors/domain-errors";
it("keeps later notes locked and opens voting at 80%", () => {
  const club = seedDemoWorkspace().clubs[0];
  const result = partitionByPage(club);
  expect(result.unlockedNotes).toHaveLength(3);
  expect(result.lockedNotes).toHaveLength(7);
  expect(partitionByPage(updateCurrentPage(club, 243)).isNextBookVoteOpen).toBe(
    false,
  );
  expect(partitionByPage(updateCurrentPage(club, 244)).isNextBookVoteOpen).toBe(
    true,
  );
});
it("round trips shares without changing local page and rejects bad hashes", () => {
  const workspace = seedDemoWorkspace();
  const remote = updateCurrentPage(workspace.clubs[0], 280);
  expect(
    mergeSharedClub(workspace, decodeClubShare(encodeClubShare(remote)).club)
      .workspace.clubs[0].currentPage,
  ).toBe(48);
  expect(() => decodeClubShare("#clube=broken")).toThrow(
    InvalidClubShareHashError,
  );
});
it("rejects unsafe purchase links and hides note bodies from receipts", () => {
  const club = seedDemoWorkspace().clubs[0];
  expect(() =>
    suggestBookCandidate(club, {
      ...club.candidates[0],
      id: "unsafe",
      purchaseUrl: "javascript:alert(1)",
    }),
  ).toThrow(UnsafeExternalUrlError);
  const receipt = buildReceiptModel(club, {
    style: "ficha_biblioteca",
    rating: 5,
    freakoutLevel: 4,
    selectedTropes: [],
    highlightedNoteIds: [club.notes[9].id],
    readerSignature: "Leitora",
    generatedAtIso: "2026-01-01T00:00:00Z",
  });
  expect(JSON.stringify(receipt)).not.toContain(club.notes[9].body);
  expect(receipt.footerWatermark).toBe("Feito no Fitilho");
});
it("toggles one vote per reader and orders candidates", async () => {
  const { toggleCandidateVote, rankCandidates } = await import("@engine");
  const club = seedDemoWorkspace().clubs[0];
  const first = toggleCandidateVote(club, club.candidates[0].id, "reader");
  const second = toggleCandidateVote(first, club.candidates[1].id, "reader");
  expect(second.candidates[0].voterIds).toEqual([]);
  expect(second.candidates[1].voterIds).toEqual(["reader"]);
  expect(rankCandidates(second.candidates)[0].id).toBe(club.candidates[1].id);
  expect(
    toggleCandidateVote(second, club.candidates[1].id, "reader").candidates[1]
      .voterIds,
  ).toEqual([]);
});
it("exports and restores a validated backup without sharing references", async () => {
  const { exportBackup, importBackup, InMemoryClubRepository } =
    await import("@engine");
  const workspace = seedDemoWorkspace();
  const repository = new InMemoryClubRepository();
  await repository.saveWorkspace(importBackup(exportBackup(workspace)));
  workspace.clubs[0].currentPage = 0;
  expect((await repository.loadWorkspace())?.clubs[0].currentPage).toBe(48);
  expect(() => importBackup('{"schemaVersion":2}')).toThrow();
});
it("seeds three public-domain candidates and notes spanning pages 12 to 280", () => {
  const club = seedDemoWorkspace().clubs[0];
  expect(club.name).toBe("Clube da Madrugada");
  expect(club.notes).toHaveLength(10);
  expect(club.notes[0].page).toBe(12);
  expect(club.notes[9].page).toBe(280);
  expect(club.candidates).toHaveLength(3);
});
it("rejects unsafe URLs inside shared payloads and truncated hashes", async () => {
  const { deflateSync, strToU8 } = await import("fflate");
  const club = seedDemoWorkspace().clubs[0];
  club.candidates[0].purchaseUrl = "javascript:alert(1)";
  const bytes = deflateSync(
    strToU8(JSON.stringify({ schemaVersion: 1, club })),
  );
  const encoded = btoa(
    Array.from(bytes, (byte) => String.fromCharCode(byte)).join(""),
  )
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  expect(() => decodeClubShare(`#clube=${encoded}`)).toThrow(
    InvalidClubShareHashError,
  );
  const valid = encodeClubShare(seedDemoWorkspace().clubs[0]);
  expect(() => decodeClubShare(valid.slice(0, -8))).toThrow(
    InvalidClubShareHashError,
  );
});
it("anchors an exact page boundary and calculates cascade unlocks", async () => {
  const { findNewlyUnlockedNoteIds } = await import("@engine");
  const club = seedDemoWorkspace().clubs[0];
  expect(
    partitionByPage(updateCurrentPage(club, 47)).unlockedNotes,
  ).toHaveLength(2);
  expect(findNewlyUnlockedNoteIds(club, 47, 72)).toEqual(["nota-3", "nota-4"]);
  expect(() => updateCurrentPage(club, 305)).toThrow();
});

it("unlocks exactly at the page boundary and reports the next cluster", () => {
  const club = seedDemoWorkspace().clubs[0];
  const partition = partitionByPage(updateCurrentPage(club, 48));
  expect(partition.unlockedNotes.map((note) => note.page)).toEqual([
    12, 30, 48,
  ]);
  expect(partition.lockedNotes[0].page).toBe(72);
  expect(partition.nextCluster).toEqual({
    nextPage: 72,
    pagesUntilNext: 24,
    notesAtNextPage: 1,
    notesWithinWindow: 1,
    windowPages: 10,
  });
  expect(partitionByPage(updateCurrentPage(club, 280)).nextCluster).toBeNull();
});

it("validates page limits and vote threshold", async () => {
  const { isNextBookVoteOpen, findNewlyUnlockedNoteIds } =
    await import("@engine");
  const { InvalidPageNumberError } =
    await import("@shared/errors/domain-errors");
  const club = seedDemoWorkspace().clubs[0];
  expect(isNextBookVoteOpen(79, 100)).toBe(false);
  expect(isNextBookVoteOpen(80, 100)).toBe(true);
  expect(findNewlyUnlockedNoteIds(club, 48, 124)).toEqual([
    "nota-4",
    "nota-5",
    "nota-6",
  ]);
  expect(findNewlyUnlockedNoteIds(club, 124, 48)).toEqual([]);
  expect(() => updateCurrentPage(club, -1)).toThrow(InvalidPageNumberError);
  expect(() => updateCurrentPage(club, 305)).toThrow(InvalidPageNumberError);
  expect(updateCurrentPage(club, 0).currentPage).toBe(0);
  expect(updateCurrentPage(club, 304).currentPage).toBe(304);
});
