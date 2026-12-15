import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { AppHeader } from "@components/layout/AppHeader";
import { AuthModal } from "@components/ui/AuthModal";
import { ShelfAuthCard } from "@features/shelf/ShelfAuthCard";
import { ProfileAccount } from "@features/profile/ProfileAccount";
import type { UserSession } from "@lib/api/types";

const action = () => {};
const guest: UserSession = { id: "g", display_name: "Lia", handle: "lia", auth_provider: "guest" };
const google: UserSession = { ...guest, auth_provider: "google" };
afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });
it("apresenta entrada e identifica contas no cabeçalho", () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const render = (session: UserSession | null) => renderToStaticMarkup(<AppHeader view="estante" navigate={action} add={action} session={session} sessionChecked openAuth={action} />);
  expect(render(null)).toContain(">Entrar</button>");
  expect(render(guest)).toContain("Convidado");
  expect(render(google)).toContain("Conta Google conectada");
});
it("explica Google e acesso temporário no modal", () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const html = renderToStaticMarkup(<AuthModal session={null} name="" onClose={action} onGuest={action} goToProfile={action} />);
  expect(html).toContain("Entre no Fitilho");
  expect(html).toContain("Estante em qualquer aparelho</span>");
  expect(html).toContain("Clubes sem spoilers</span>");
  expect(html).toContain("Avisos na sua página</span>");
  expect(html).not.toContain("Sem criar senha");
  expect(html).not.toContain("auth-divider");
  expect(html).not.toContain("seus livros, páginas e anotações ficam salvos");
  expect(html).toContain("Fica só neste navegador");
  expect(html).toContain("Entrar com Google");
  const guestHtml = renderToStaticMarkup(<AuthModal session={guest} name="" onClose={action} onGuest={action} goToProfile={action} />);
  expect(guestHtml).toContain("Criar conta com Google");
  expect(guestHtml).toContain("preso a este navegador");
});
it("diferencia acesso convidado de conta Google no perfil", () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  const render = (session: UserSession | null) => renderToStaticMarkup(<ProfileAccount session={session} name="" onLogout={async () => {}} onGuest={async () => true} />);
  expect(render(null)).toContain("Sincronize sua leitura</h2>");
  expect(render(null)).toContain("Entrar só com apelido");
  expect(render(guest)).toContain("Acesso temporário</h2>");
  expect(render(guest)).toContain("Lia · só neste navegador.");
  expect(render(guest)).toContain("Criar conta com Google");
  expect(render(google)).toContain("Lia · estante e clubes sincronizados.");
});

it("mostra convite curto e distinto para visitante e convidado", () => {
  vi.stubEnv("VITE_API_BASE_URL", "https://example.test");
  vi.stubGlobal("localStorage", { getItem: () => null });
  const render = (session: UserSession | null) => renderToStaticMarkup(<ShelfAuthCard session={session} sessionChecked />);
  const local = render(null);
  expect(local).toContain("Salve sua estante entre celular e computador.");
  expect(local).toContain("Entrar com Google");
  expect(local).not.toContain("Ver vantagens");
  expect(local).not.toContain("Guarde sua estante");
  expect(render(guest)).toContain("Acesso só neste navegador.");
  expect(render(guest)).toContain("Criar conta com Google");
  expect(render(google)).toBe("");
});
