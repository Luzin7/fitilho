import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vitest";
import { ClubPushNudgeCard, ClubPushNudgeLayout, nudgeVisibility } from "@features/clubs/ClubPushNudge";

vi.mock("@hooks/use-pwa", () => ({ usePwa: vi.fn() }));
const action = () => {};
const base = { state: "available_off" as const, busy: false, feedback: "" as const,
  offline: false, ios: false, iosSafari: false, activate: action, dismiss: action, openSettings: action, recheck: action };

it("mantém feedback visível para cada estado do convite", () => {
  const render = (props: Partial<Parameters<typeof ClubPushNudgeCard>[0]>) =>
    renderToStaticMarkup(<ClubPushNudgeCard {...base} {...props} />);
  expect(render({})).toContain("Ativar avisos");
  expect(render({ busy: true })).toContain("Confirmando permissão neste aparelho");
  expect(render({ state: "active" })).toContain("Avisos ativos neste aparelho");
  expect(render({ feedback: "default" })).toContain("O navegador fechou o pedido");
  expect(render({ state: "denied" })).toContain("Bloqueado no navegador");
  expect(render({ feedback: "still_denied", state: "denied" })).toContain("continua bloqueada");
  expect(render({ feedback: "error" })).toContain("Confira sua conexão");
  expect(render({ state: "ios_install_required", iosSafari: true })).toContain("Compartilhar no Safari");
});

it("mostra atalho quando o convite foi ocultado e card antes dos clubes", () => {
  const input = { eligible: true, enabled: true, state: "available_off" as const, interacted: false, dismissed: false };
  expect(nudgeVisibility(input)).toEqual({ shown: true, shortcut: false });
  expect(nudgeVisibility({ ...input, dismissed: true })).toEqual({ shown: false, shortcut: true });
  expect(nudgeVisibility({ ...input, state: "active" as const })).toEqual({ shown: false, shortcut: true });
  expect(nudgeVisibility({ ...input, state: "denied" as const, interacted: true })).toEqual({ shown: true, shortcut: false });
  const render = (shown: boolean, shortcut: boolean) => renderToStaticMarkup(<>
    <ClubPushNudgeLayout shown={shown} shortcut={shortcut} state="active" openSettings={action} card={<aside className="club-push-nudge" />}>
      <button>Novo clube</button>
    </ClubPushNudgeLayout><div className="club-cards" />
  </>);
  const html = render(true, false);
  expect(html.indexOf("club-hub-actions")).toBeLessThan(html.indexOf("club-push-nudge"));
  expect(html.indexOf("club-push-nudge")).toBeLessThan(html.indexOf("club-cards"));
  expect(render(false, true)).toContain("club-push-shortcut");
});
