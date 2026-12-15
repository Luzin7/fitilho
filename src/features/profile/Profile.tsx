import { useCallback, useEffect, useState } from "react";
import { apiBaseUrl } from "@config/env";
import { fitilhoApi, isBillingEnabled } from "@engine";
import type { PersonalData } from "@features/shelf/model";
import type { ReadingGoal } from "@features/shelf/activity";
import { ProfileAccount } from "@features/profile/ProfileAccount";
import { ProfileBackup } from "@features/profile/ProfileBackup";
import { PushSettings } from "@features/profile/PushSettings";
import { detachCurrentDevicePush } from "@features/profile/push";
import { ProfileMemory } from "@features/profile/ProfileMemory";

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
  const [name, setName] = useState(data.name);
  const [editingName, setEditingName] = useState(!data.name.trim());
  const [session, setSession] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    if (!apiBaseUrl()) return;
    let active = true;
    void fitilhoApi.me().then((user) => {
      if (active) setSession(user);
    });
    return () => {
      active = false;
    };
  }, []);
  const expireSession = useCallback(() => {
    setSession(null);
    onLogout();
  }, [onLogout]);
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
    await detachCurrentDevicePush();
    if (!(await fitilhoApi.logout())) {
      notify("Não foi possível sair da conta.");
      return;
    }
    setSession(null);
    onLogout();
    notify("Sessão encerrada.");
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
          <ProfileAccount session={session} name={name} onLogout={logout} onGuest={guest} />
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
          {Boolean(apiBaseUrl()) && (
            <PushSettings
              signedIn={Boolean(session)}
              onExpired={expireSession}
              notify={notify}
            />
          )}
          <ProfileBackup data={data} save={save} notify={notify} setName={setName} />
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
