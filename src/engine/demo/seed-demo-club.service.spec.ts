import { expect, it } from "vitest";
import { partitionByPage, seedDemoWorkspace } from "@engine";

it("seeds the complete demo club", () => {
  const workspace = seedDemoWorkspace();
  const club = workspace.clubs[0];
  expect(workspace.activeClubId).toBe(club.id);
  expect([club.name, club.book.title, club.currentPage]).toEqual([
    "Clube da Madrugada",
    "Memórias Póstumas de Brás Cubas",
    48,
  ]);
  expect(club.notes.map((note) => note.page)).toEqual([
    12, 30, 48, 72, 96, 124, 153, 198, 240, 280,
  ]);
  expect([
    partitionByPage(club).unlockedNotes.length,
    partitionByPage(club).lockedNotes.length,
  ]).toEqual([3, 7]);
  expect(
    club.candidates.map((candidate) => [
      candidate.title,
      candidate.isAffiliateLink,
    ]),
  ).toEqual([
    ["Dom Casmurro", true],
    ["O Cortiço", true],
    ["Triste Fim de Policarpo Quaresma", true],
  ]);
});
import { isValidWorkspace } from "@engine/storage/validate-workspace";

it("validates solo readings while rejecting a page beyond the book", () => {
  const workspace = seedDemoWorkspace();
  expect(workspace.soloReadings).toHaveLength(2);
  expect(isValidWorkspace(workspace)).toBe(true);
  expect(isValidWorkspace({ ...workspace, clubs: [], activeClubId: "" })).toBe(
    true,
  );
  const bad = {
    ...workspace,
    soloReadings: workspace.soloReadings!.map((reading, index) =>
      index
        ? reading
        : { ...reading, currentPage: reading.book.totalPages + 1 },
    ),
  };
  expect(isValidWorkspace(bad)).toBe(false);
});
