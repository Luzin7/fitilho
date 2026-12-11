import { expect, it } from "vitest";
import { seedDemoClub } from "@engine/demo/seed-demo-club.service";
import { suggestBookCandidate } from "@engine/voting/book-voting.service";
import { OrelhaDomainError } from "@shared/errors/domain-errors";
it.each([
  { title: "a".repeat(121) },
  { author: "a".repeat(121) },
  { totalPages: 100001 },
  { totalPages: 1.5 },
])("rejects candidate outside field limits %j", (overrides) => {
  const club = seedDemoClub();
  expect(() =>
    suggestBookCandidate(club, {
      ...club.candidates[0],
      id: "new",
      ...overrides,
    }),
  ).toThrow(OrelhaDomainError);
});
it("accepts candidates at supported field limits", () => {
  const club = seedDemoClub();
  expect(
    suggestBookCandidate(club, {
      ...club.candidates[0],
      id: "new",
      title: "a".repeat(120),
      author: "b".repeat(120),
      totalPages: 100000,
    }).candidates,
  ).toHaveLength(4);
});

it("toggles a single reader vote across candidates", async () => {
  const { toggleCandidateVote } =
    await import("@engine/voting/book-voting.service");
  const club = seedDemoClub();
  const first = toggleCandidateVote(club, club.candidates[0].id, "reader");
  const second = toggleCandidateVote(first, club.candidates[1].id, "reader");
  expect(second.candidates.map((candidate) => candidate.voterIds)).toEqual([
    [],
    ["reader"],
    [],
  ]);
  expect(
    toggleCandidateVote(second, club.candidates[1].id, "reader").candidates[1]
      .voterIds,
  ).toEqual([]);
  expect(club.candidates[0].voterIds).toEqual([]);
});

it("ranks by votes then creation date and id", async () => {
  const { rankCandidates } = await import("@engine/voting/book-voting.service");
  const [a, b, c] = seedDemoClub().candidates;
  const ranked = rankCandidates([
    { ...a, id: "z", voterIds: ["1"], createdAtIso: "2026-01-02T00:00:00Z" },
    { ...b, id: "b", voterIds: ["1"], createdAtIso: "2026-01-01T00:00:00Z" },
    { ...c, id: "a", voterIds: ["1"], createdAtIso: "2026-01-01T00:00:00Z" },
  ]);
  expect(ranked.map((candidate) => candidate.id)).toEqual(["a", "b", "z"]);
});

it.each(["javascript:alert(1)", "data:text/html,x", "http://example.com"])(
  "rejects unsafe URL %s",
  async (purchaseUrl) => {
    const { UnsafeExternalUrlError } =
      await import("@shared/errors/domain-errors");
    const club = seedDemoClub();
    expect(() =>
      suggestBookCandidate(club, {
        ...club.candidates[0],
        id: "new",
        purchaseUrl,
      }),
    ).toThrow(UnsafeExternalUrlError);
  },
);

it("accepts an HTTPS purchase URL", () => {
  const club = seedDemoClub();
  expect(
    suggestBookCandidate(club, {
      ...club.candidates[0],
      id: "new",
      purchaseUrl: "https://example.com/book",
    }).candidates.at(-1)?.purchaseUrl,
  ).toBe("https://example.com/book");
});

it("archives the old book and resets the new book", async () => {
  const { promoteWinningBook, toggleCandidateVote } =
    await import("@engine/voting/book-voting.service");
  const { CandidateNotFoundError } =
    await import("@shared/errors/domain-errors");
  const club = seedDemoClub();
  const promoted = promoteWinningBook(
    club,
    club.candidates[1].id,
    "2026-01-02T00:00:00Z",
  );
  expect(promoted.book.title).toBe(club.candidates[1].title);
  expect([
    promoted.currentPage,
    promoted.notes.length,
    promoted.candidates.length,
  ]).toEqual([0, 0, 0]);
  expect(promoted.completedBooks[0]).toMatchObject({
    title: club.book.title,
    notesCount: 10,
    finishedAtIso: "2026-01-02T00:00:00Z",
  });
  expect(() => promoteWinningBook(club, "missing")).toThrow(
    CandidateNotFoundError,
  );
  expect(() => toggleCandidateVote(club, "missing", "reader")).toThrow(
    CandidateNotFoundError,
  );
});
