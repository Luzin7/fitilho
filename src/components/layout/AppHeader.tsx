import { apiBaseUrl } from "@config/env";
import type { UserSession } from "@lib/api/types";
import { Ribbon } from "@components/layout/AppIcons";
import type { AppView } from "@components/layout/app-view";

type Props = { view: AppView; navigate: (view: AppView) => void; add: () => void; session: UserSession | null; sessionChecked: boolean; openAuth: () => void };
export function AppHeader({ view, navigate, add, session, sessionChecked, openAuth }: Props) {
  return (
      <header className="fit-header">
        <div>
          <button
            className="fit-brand"
            onClick={() => navigate("estante")}
            aria-label="Fitilho, ir para a estante"
          >
            <Ribbon />
            <span>fitilho</span>
          </button>
          <nav aria-label="Navegação principal">
            {(
              [
                { id: "estante", label: "Estante" },
                { id: "clubes", label: "Clubes" },
                { id: "perfil", label: "Perfil" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                aria-current={
                  (view === "livro" || view === "ficha" ? "estante" : view) ===
                  tab.id
                    ? "page"
                    : undefined
                }
                onClick={() => navigate(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
          <div className="fit-header-actions">
            {view !== "estante" && <button className="fit-secondary fit-header-new" onClick={add}>+ Novo livro</button>}
            {Boolean(apiBaseUrl()) && sessionChecked && !session && <button className="fit-primary fit-header-auth" onClick={openAuth}>Entrar</button>}
            {Boolean(apiBaseUrl()) && session && <button className={`fit-secondary fit-header-account ${session.auth_provider === "guest" ? "is-guest" : "is-google"}`}
              onClick={session.auth_provider === "guest" ? openAuth : () => navigate("perfil")}
              aria-label={session.auth_provider === "guest" ? "Acesso temporário de convidado. Criar conta com Google" : `Conta Google conectada (${session.display_name}). Abrir perfil`}>
              <span className="fit-header-avatar">{(session.display_name || "L").charAt(0).toLocaleUpperCase("pt-BR")}</span>
              <span className="fit-header-account-label">{session.auth_provider === "guest" ? "Convidado" : session.display_name.split(" ")[0]}</span>
              <span className="fit-header-dot" />
            </button>}
          </div>
        </div>
      </header>
  );
}
