import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ClubPulseItems } from "@features/clubs/ClubPulseFeed";
import { ProfileMemory } from "@features/profile/ProfileMemory";
import { QuickCheckinModal } from "@features/shelf/HomeActivity";
import type { ClubDetailPulseItem } from "@shared/types/activity";
import type { PersonalData } from "@features/shelf/model";

it("não coloca conteúdo futuro no DOM", () => {
  const item = {
    type: "club_note",
    locked: true,
    id: "1",
    clubId: "c",
    clubName: "C",
    bookTitle: "B",
    authorName: "A",
    page: 50,
    createdAt: "",
    body: "SEGREDO",
  } as unknown as ClubDetailPulseItem;
  expect(
    renderToStaticMarkup(<ClubPulseItems items={[item]} page={10} />),
  ).not.toContain("SEGREDO");
});
it("mostra retrospectiva apenas em dezembro com livro", () => {
  const data: PersonalData = {
    version: 1,
    name: "",
    theme: "day",
    books: [
      {
        id: "a",
        title: "A",
        author: "B",
        totalPages: 100,
        currentPage: 1,
        notes: [],
        theme: "sebo_creme",
        createdAt: "2026-01-01",
      },
    ],
  };
  const render = (today: string) =>
    renderToStaticMarkup(
      <ProfileMemory
        data={data}
        owner={null}
        saveGoal={() => {}}
        openLibrary={() => {}}
        notify={() => {}}
        today={today}
      />,
    );
  expect(render("2026-12-15")).toContain("Retrospectiva 2026");
  expect(render("2027-01-01")).not.toContain("Retrospectiva");
});

it("informa que a nota do check-in será compartilhada no clube", () => {
  const book = {
    id: "b",
    title: "Livro",
    author: "Pessoa",
    totalPages: 100,
    currentPage: 1,
    notes: [],
    theme: "sebo_creme" as const,
    createdAt: "",
  };
  const html = renderToStaticMarkup(
    <QuickCheckinModal
      book={book}
      publicNote
      close={() => {}}
      finish={() => {}}
      checkIn={async () => true}
    />,
  );
  expect(html).toContain("Esta nota será compartilhada com o clube.");
});
