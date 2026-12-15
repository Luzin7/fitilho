import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ClubMilestone } from "@features/clubs/ClubMilestone";
import { ClubVoting } from "@features/clubs/ClubVoting";

vi.mock("@features/clubs/use-club-voting", () => ({
  useClubVoting: () => ({
    adding: false,
    setAdding: vi.fn(),
    busy: false,
    candidates: [{
      id: "1", title: "Livro", author: "Pessoa", totalPages: 100,
      coverTheme: "sebo_creme", suggestedBy: "Pessoa", votesCount: 1,
      votedByMe: false,
    }],
    max: 1,
    exclusive: vi.fn(),
    vote: vi.fn(),
    promote: vi.fn(),
    add: vi.fn(),
  }),
}));

function controls(myRole?: "owner" | "member") {
  return renderToStaticMarkup(
    <>
      <ClubMilestone
        myRole={myRole}
        milestone={{ targetPage: 40, targetDate: "2026-12-31" }}
        targetPage="40"
        setTargetPage={() => {}}
        targetDate="2026-12-31"
        setTargetDate={() => {}}
        saveMilestone={async () => {}}
        page={10}
        totalPages={100}
      />
      <ClubVoting
        myRole={myRole}
        club={{ id: "1", name: "Clube", current_page: 10 }}
        update={() => true}
        notify={() => {}}
        onPromote={() => {}}
        onCount={() => {}}
      />
    </>,
  );
}

it("exibe os controles de marco e início apenas para o proprietário", () => {
  for (const role of ["member", undefined] as const) {
    const html = controls(role);
    expect(html).toContain("Marco de leitura");
    expect(html).toContain("Faltam 30 páginas");
    expect(html).toContain("Votar");
    expect(html).not.toContain("Guardar marco");
    expect(html).not.toContain("Limpar marco");
    expect(html).not.toContain("Iniciar esta leitura");
  }
  const owner = controls("owner");
  expect(owner).toContain("Guardar marco");
  expect(owner).toContain("Limpar marco");
  expect(owner).toContain("Iniciar esta leitura");
});
