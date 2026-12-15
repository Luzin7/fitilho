import { NavIcon } from "@components/layout/AppIcons";
import type { AppView } from "@components/layout/app-view";

type Props = { view: AppView; navigate: (view: AppView) => void };
export function BottomNav({ view, navigate }: Props) {
  return (
      <nav className="fit-bottom" aria-label="Navegação móvel">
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
            <NavIcon name={tab.id} />
            {tab.label}
          </button>
        ))}
      </nav>
  );
}
