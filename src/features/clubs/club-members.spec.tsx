import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { RemoveMemberDialog } from "@features/clubs/RemoveMemberDialog";
import { ClubMembers } from "@features/clubs/ClubMembers";
import { fitilhoApi } from "@engine";

const members = [
  { userId: "owner", displayName: "Ana", role: "owner" as const, currentPage: 10, isMe: true },
  { userId: "member", displayName: "Bia", role: "member" as const, currentPage: 20, isMe: false },
];
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("permite remover apenas outro participante quando o leitor é organizador", () => {
  const render = (manageable: boolean) => renderToStaticMarkup(<ClubMembers members={members} manageable={manageable} onRemove={() => {}} />);
  expect(render(true)).toContain("<details class=\"club-members-panel\" open=\"\">");
  expect(render(true)).toContain("Remover Bia do clube");
  expect(render(true)).not.toContain("Remover Ana do clube");
  expect(render(false)).not.toContain("Remover Bia do clube");
});
it("envia DELETE para o participante identificado", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const fetch = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetch);
  expect(await fitilhoApi.removeClubMember("c/1", "u/2")).toEqual({ ok: true, status: 200 });
  expect(fetch.mock.calls[0][0]).toBe("https://example.test/api/clubs/c%2F1/members/u%2F2");
  expect(fetch.mock.calls[0][1].method).toBe("DELETE");
});

it("pede confirmação e explica a consequência antes da remoção", () => {
  const html = renderToStaticMarkup(<RemoveMemberDialog member={members[1]} clubName="Leitores" removing={false} error="" close={() => {}} confirm={() => {}} />);
  expect(html).toContain("Remover Bia");
  expect(html).toContain("Essa pessoa perderá acesso ao clube");
  expect(html).toContain("fit-primary is-danger");
  expect(html).toContain("Cancelar");
});

it("inicia recolhida a lista com mais de cinco participantes", () => {
  const many = Array.from({ length: 6 }, (_, index) => ({ ...members[1], userId: String(index) }));
  const html = renderToStaticMarkup(<ClubMembers members={many} manageable onRemove={() => {}} />);
  expect(html).toContain('<details class="club-members-panel">');
  expect(html).toContain('Participantes (6)');
});
