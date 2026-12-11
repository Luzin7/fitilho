import { expect, it } from "vitest";
import { createWhatsappInvite, createVotingNudge, seedDemoClub } from "@engine";
it("uses a server invitation without embedding club notes", () => {
  const club = seedDemoClub(),
    code = "Abcdef1234567890";
  const invite = createWhatsappInvite(
    club,
    "https://example.com/app#old",
    code,
  );
  expect(invite).toContain(club.name);
  expect(invite).toContain(club.book.title);
  expect(invite).toContain("https://example.com/app/join/Abcdef1234567890");
  expect(invite).not.toContain("#clube=");
  expect(invite).not.toContain(club.notes[0].body);
  expect(
    createVotingNudge(club, "https://example.com/app#old", code),
  ).toContain("/join/Abcdef1234567890");
  expect(() => createWhatsappInvite(club, "https://example.com")).toThrow();
});
