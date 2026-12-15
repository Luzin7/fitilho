import { expect, it } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { ClubPulse, QuickCheckinModal } from "@features/shelf/HomeActivity";
import type { ClubPulseResult } from "@shared/types/activity";
import type { PersonalBook } from "@features/shelf/model";
const book: PersonalBook = {
  id: "a",
  title: "Livro",
  author: "Autor",
  theme: "sebo_creme",
  totalPages: 100,
  currentPage: 20,
  notes: [],
  createdAt: "2026-01-01",
};
it("prefills the quick check-in with the current page", () => {
  const html = renderToStaticMarkup(
    <QuickCheckinModal
      book={book}
      close={() => {}}
      checkIn={async () => true}
      finish={() => {}}
    />,
  );
  expect(html).toContain('value="20"');
  expect(html).toContain("+5");
  expect(html).toContain("+10");
  expect(html).toContain("+20");
});
it("does not render locked content even if an unsafe property is present", () => {
  const result = {
    ok: true,
    hasClubs: true,
    items: [
      {
        type: "club_note",
        locked: true,
        id: "a",
        clubId: "c",
        clubName: "Clube",
        bookTitle: "Livro",
        authorName: "Pessoa",
        page: 50,
        createdAt: "",
        body: "SEGREDO",
      },
    ],
  } as unknown as ClubPulseResult;
  const html = renderToStaticMarkup(
    <ClubPulse result={result} retry={() => {}} open={() => {}} />,
  );
  expect(html).not.toContain("SEGREDO");
  expect(html).toContain("Destrava na pág. 50");
});
it("separates empty, expired session, and network failure", () => {
  const render = (result: ClubPulseResult) =>
    renderToStaticMarkup(
      <ClubPulse result={result} retry={() => {}} open={() => {}} />,
    );
  expect(render({ ok: true, hasClubs: false, items: [] })).toContain(
    "Leia com amigos quando quiser.",
  );
  expect(render({ ok: false, reason: "unauthorized" })).toContain(
    "Sua sessão nos clubes expirou.",
  );
  expect(render({ ok: false, reason: "network_error" })).toContain(
    "Tentar novamente",
  );
});
