import { Ribbon } from "@components/layout/AppIcons";
import type { AppView } from "@components/layout/app-view";

type Props = { view: AppView; navigate: (view: AppView) => void; add: () => void };
export function AppHeader({ view, navigate, add }: Props) {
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
          {view !== "estante" && (
            <button className="fit-header-add" onClick={() => add()}>
              + Novo livro
            </button>
          )}
        </div>
      </header>
  );
}
