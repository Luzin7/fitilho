import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { fitilhoApi, isBillingEnabled } from "@engine";
import { installApp, usePwa } from "./pwa";
import { ProfileMemory } from "./ProfileMemory";
import type { ReadingGoal } from "./activity";
import {
  isPersonalBackup,
  isPersonalData,
  localClubsKey,
  readLocalClubs,
  type PersonalData,
} from "./model";

class InvalidPersonalDataError extends Error {}
export function Profile({
  data,
  save,
  notify,
  onLogin,
  onLogout,
  activeOwner,
  saveGoal,
  openLibrary,
}: {
  onLogin: () => void;
  onLogout: () => void;
  data: PersonalData;
  save: (data: PersonalData) => void;
  notify: (value: string) => void;
  activeOwner: string | null;
  saveGoal: (goal: ReadingGoal) => void;
  openLibrary: () => void;
}) {
  const pwa = usePwa();
  const [name, setName] = useState(data.name);
  const [editingName, setEditingName] = useState(!data.name.trim());
  const [session, setSession] = useState<Record<string, unknown> | null>(null);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (!import.meta.env.VITE_API_BASE_URL) return;
    let active = true;
    void fitilhoApi.me().then((user) => {
      if (active) setSession(user);
    });
    return () => {
      active = false;
    };
  }, []);
  async function guest() {
    if (!name.trim()) return;
    const result = await fitilhoApi.guest(name.trim());
    if (!result) {
      notify("Não foi possível iniciar a sessão.");
      return;
    }
    setSession(
      (await fitilhoApi.me()) || {
        display_name: name.trim(),
        auth_provider: "guest",
      },
    );
    save({ ...data, name: name.trim() });
    onLogin();
    notify("Sessão de convidado iniciada.");
  }
  async function logout() {
    if (!(await fitilhoApi.logout())) {
      notify("Não foi possível sair da conta.");
      return;
    }
    setSession(null);
    onLogout();
    notify("Sessão encerrada.");
  }
  function backup() {
    try {
      const url = URL.createObjectURL(
        new Blob(
          [
            JSON.stringify(
              {
                format: "fitilho-backup",
                version: 1,
                personal: data,
                localClubs: readLocalClubs(),
              },
              null,
              2,
            ),
          ],
          { type: "application/json" },
        ),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "fitilho-leituras.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Cópia das leituras baixada.");
    } catch {
      notify("Não foi possível guardar a cópia.");
    }
  }
  async function restore(event: ChangeEvent<HTMLInputElement>) {
    const selected = event.target.files?.[0];
    event.target.value = "";
    if (
      !selected ||
      !window.confirm("Substituir suas leituras atuais pela cópia?")
    )
      return;
    try {
      const parsed: unknown = JSON.parse(await selected.text());
      if (isPersonalBackup(parsed)) {
        localStorage.setItem(localClubsKey, JSON.stringify(parsed.localClubs));
        save(parsed.personal);
        setName(parsed.personal.name);
        notify("Cópia importada.");
        return;
      }
      if (!isPersonalData(parsed)) throw new InvalidPersonalDataError();
      save(parsed);
      setName(parsed.name);
      notify("Cópia importada.");
    } catch {
      notify("Não foi possível abrir essa cópia.");
    }
  }
  return (
    <main className="fit-main profile">
      <span className="fit-kicker">Sua memória de leitura</span>
      <h1>{data.name || "Seu perfil"}</h1>
      <p>{session ? "Conta conectada" : "Leitura local neste navegador"}</p>
      <button className="fit-link" onClick={() => setEditingName(!editingName)}>
        Editar nome
      </button>
      {editingName && (
        <section>
          <h2>Como podemos chamar você?</h2>
          <label>
            Nome ou apelido
            <input
              maxLength={120}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button
            className="fit-secondary"
            onClick={async () => {
              const displayName = name.trim();
              if (!displayName) {
                notify("Informe seu nome ou apelido.");
                return;
              }
              save({ ...data, name: displayName });
              if (session) {
                const updated = await fitilhoApi.updateDisplayName(displayName);
                if (!updated) {
                  notify(
                    "Nome salvo neste aparelho; não foi possível atualizar a conta.",
                  );
                  return;
                }
                setSession(updated);
              }
              setEditingName(false);
              notify("Nome guardado.");
            }}
          >
            Guardar nome
          </button>
        </section>
      )}
      <div className="profile-grid">
        <ProfileMemory
          data={data}
          owner={activeOwner}
          saveGoal={saveGoal}
          openLibrary={openLibrary}
          notify={notify}
        />
        <div className="profile-settings">
          {Boolean(import.meta.env.VITE_API_BASE_URL) && (
            <section>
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
                    onClick={() => void logout()}
                  >
                    Sair
                  </button>
                </>
              ) : (
                <div className="fit-actions">
                  <a
                    className="fit-primary"
                    href={`${import.meta.env.VITE_API_BASE_URL.replace(/\/$/, "")}/api/auth/google`}
                  >
                    Entrar com Google
                  </a>
                  <button
                    className="fit-secondary"
                    disabled={!name.trim()}
                    onClick={() => void guest()}
                  >
                    Entrar como convidado
                  </button>
                </div>
              )}
            </section>
          )}
          <section>
            <h2>Conforto de leitura</h2>
            <div className="tone-row">
              <button
                className="tone"
                aria-pressed={data.theme === "day"}
                onClick={() => save({ ...data, theme: "day" })}
              >
                Papel Pólen
              </button>
              <button
                className="tone"
                aria-pressed={data.theme === "night"}
                onClick={() => save({ ...data, theme: "night" })}
              >
                Papel Noturno
              </button>
            </div>
          </section>
          <details className="settings-fold">
            <summary>Cópia de segurança e aplicativo</summary>
            {!pwa.isStandalone && (
              <section>
                <h2>Aplicativo</h2>
                {pwa.canInstall && (
                  <button
                    className="fit-secondary"
                    onClick={() => void installApp()}
                  >
                    Instalar app
                  </button>
                )}
                {pwa.isIos &&
                  (pwa.isIosSafari ? (
                    <ol className="ios-steps">
                      <li>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <path d="M12 15V2m-4 4 4-4 4 4M5 10v10h14V10" />
                        </svg>
                        <span>
                          Toque em <strong>Compartilhar</strong>.
                        </span>
                      </li>
                      <li>
                        <svg viewBox="0 0 24 24" aria-hidden="true">
                          <rect x="3" y="3" width="18" height="18" rx="3" />
                          <path d="M12 7v10M7 12h10" />
                        </svg>
                        <span>
                          Toque em <strong>Adicionar à Tela de Início</strong>.
                        </span>
                      </li>
                    </ol>
                  ) : (
                    <p>
                      Abra esta página no Safari e use Compartilhar e Adicionar
                      à Tela de Início.
                    </p>
                  ))}
                {!pwa.canInstall && !pwa.isIos && (
                  <p>
                    Para instalar, use a opção de instalação no menu do
                    navegador.
                  </p>
                )}
              </section>
            )}
            <section>
              <h2>Cópia das leituras</h2>
              <p>
                Seus livros e notas ficam neste navegador. Guarde uma cópia para
                levar com você.
              </p>
              <div className="tone-row">
                <button className="fit-secondary" onClick={backup}>
                  Guardar cópia das leituras
                </button>
                <button
                  className="fit-secondary"
                  onClick={() => file.current?.click()}
                >
                  Importar cópia
                </button>
                <input
                  ref={file}
                  className="sr-only"
                  type="file"
                  accept="application/json,.json"
                  onChange={(event) => void restore(event)}
                />
              </div>
            </section>
          </details>
          {isBillingEnabled() && (
            <section>
              <h2>Planos e apoio</h2>
              <p>Novas formas de apoiar o Fitilho serão apresentadas aqui.</p>
            </section>
          )}
          <details className="fit-colophon">
            <summary>Sobre este espaço</summary>
            <p>
              Capas tipográficas criadas localmente, sem imagens externas. Os
              livros de exemplo são obras em domínio público.
            </p>
            <p>
              Suas leituras ficam neste navegador; ao compartilhar, confira o
              conteúdo do convite. Links de afiliados, quando disponíveis, serão
              identificados e não têm custo extra.
            </p>
            <small>Fitilho · Um lugar para ler com calma.</small>
          </details>
        </div>
      </div>
    </main>
  );
}
