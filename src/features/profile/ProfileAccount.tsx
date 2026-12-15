import { apiBaseUrl } from "@config/env";

type Props = {
  session: Record<string, unknown> | null;
  name: string;
  onLogout: () => Promise<void>;
  onGuest: () => Promise<void>;
};

export function ProfileAccount({ session, name, onLogout, onGuest }: Props) {
  if (!apiBaseUrl()) return null;
    return (

            <section id="perfil-conta" tabIndex={-1}>
              <h2>Conta</h2>
              {session ? (
                <>
                  <p>
                    {session.auth_provider === "google"
                      ? "Conectado com Google"
                      : session.auth_provider === "guest"
                        ? "Sessão de convidado ativa neste navegador"
                        : "Sessão ativa neste navegador"}
                    {typeof session.display_name === "string"
                      ? ` · ${session.display_name}`
                      : ""}
                    {typeof session.handle === "string"
                      ? ` · ${session.handle}`
                      : ""}
                  </p>
                  <button
                    className="fit-secondary"
                    onClick={() => void onLogout()}
                  >
                    Sair
                  </button>
                </>
              ) : (
                <div className="fit-actions">
                  <a
                    className="fit-primary"
                    href={`${apiBaseUrl().replace(/\/$/, "")}/api/auth/google`}
                  >
                    Entrar com Google
                  </a>
                  <button
                    className="fit-secondary"
                    disabled={!name.trim()}
                    onClick={() => void onGuest()}
                  >
                    Entrar como convidado
                  </button>
                </div>
              )}
            </section>
  );
}
