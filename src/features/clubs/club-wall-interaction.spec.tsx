// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { ClubWall } from "@features/clubs/ClubWall";
import { fitilhoApi } from "@engine";

vi.mock("@features/clubs/club-storage", async (original) => ({
  ...(await original<typeof import("@features/clubs/club-storage")>()),
  apiEnabled: true,
}));
vi.mock("@features/clubs/ClubPulseFeed", () => ({ ClubPulseFeed: () => null }));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

it("confirma a remoção, envia DELETE e retira o participante da lista", async () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://api.example.test");
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  HTMLDialogElement.prototype.close = function () { this.open = false; };
  const owner = { userId: "organizador", displayName: "Ana", role: "owner" as const, currentPage: 10, isMe: true };
  const member = { userId: "leitor/2", displayName: "Bia", role: "member" as const, currentPage: 20, isMe: false };
  const detail = vi.spyOn(fitilhoApi, "clubDetail");
  detail.mockResolvedValueOnce({ candidates: [], myRole: "owner", membersProgress: [owner, member], membersCount: 2 });
  detail.mockResolvedValue({ candidates: [], myRole: "owner", membersProgress: [owner], membersCount: 1 });
  vi.spyOn(fitilhoApi, "wall").mockResolvedValue(null);
  const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  const container = document.createElement("div");
  document.body.appendChild(container);
  const root = createRoot(container);
  const notify = vi.fn();
  await act(async () => {
    root.render(<ClubWall club={{ id: "clube/1", name: "Leitores", invite_code: "", current_page: 10,
      book: { title: "Livro", author: "Autora", totalPages: 100, theme: "sebo_creme" } }}
      initialTab="notes" update={() => true} notify={notify} back={() => {}} onLeave={() => {}}
      onSyncBookToShelf={() => {}} onSyncClubProgress={() => {}} />);
  });
  const remove = container.querySelector<HTMLButtonElement>('[aria-label="Remover Bia do clube"]');
  expect(remove).not.toBeNull();
  expect(container.querySelector('[aria-label="Remover Ana do clube"]')).toBeNull();
  await act(async () => { remove!.click(); });
  const dialog = container.querySelector("dialog[open]");
  expect(dialog?.textContent).toContain('Remover Bia de "Leitores"?');
  const confirm = [...dialog!.querySelectorAll("button")].find((button) => button.textContent === "Remover membro");
  expect(confirm).toBeDefined();
  await act(async () => { confirm!.click(); });
  expect(fetchMock).toHaveBeenCalledOnce();
  expect(fetchMock.mock.calls[0][0]).toBe("https://api.example.test/api/clubs/clube%2F1/members/leitor%2F2");
  expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
  expect(container.querySelector('[aria-label="Remover Bia do clube"]')).toBeNull();
  expect(container.textContent).not.toContain("Bia");
  expect(container.querySelector("dialog[open]")).toBeNull();
  expect(notify).toHaveBeenCalledWith("Bia foi removido do clube.");
  await act(async () => root.unmount());
});
