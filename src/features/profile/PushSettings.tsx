import { allPushPreferencesOff } from "@features/profile/push";
import { usePushSettings, type PushSettingsProps } from "@features/profile/use-push-settings";

const preferenceRows = [
  ["clubNotes", "Notas até sua página", "Novas notas liberadas na sua leitura"],
  [
    "noteReactions",
    "Reações nas suas notas",
    "Quando alguém reagir ao que você escreveu",
  ],
  ["memberJoined", "Novos membros", "Quando alguém entrar pelo convite"],
  ["bookPromoted", "Troca de livro", "Quando o clube iniciar uma nova leitura"],
] as const;

export function PushSettings(props: PushSettingsProps) {
  const {
    pwa, enabled, state, preferences, error, busy, sendingTest, testCooldown,
    hint, setRevision, activate, change, sendTest, deactivate,
  } = usePushSettings(props);
  const { notify } = props;
  if (enabled === false) return null;
  return (
    <section id="avisos-clubes" className="push-settings">
      <h2>Avisos dos clubes</h2>
      {state === "signed_out" && (
        <>
          <span className="push-status">Requer conta conectada</span>
          <p>
            Entre na sua conta para receber avisos de notas, reações e novidades
            dos seus clubes neste aparelho.
          </p>
          <a className="fit-link" href="#perfil-conta">
            Ir para Conta
          </a>
        </>
      )}
      {state === "unsupported" && (
        <>
          <span className="push-status">Indisponível neste navegador</span>
          <p>
            Este navegador não oferece suporte a avisos push. Você continua
            acompanhando todas as novidades no Pulso dos clubes.
          </p>
        </>
      )}
      {state === "ios_install_required" && (
        <>
          <span className="push-status">
            Disponível no aplicativo instalado
          </span>
          {pwa.isIosSafari ? (
            <>
              <p>
                No iPhone e no iPad, os avisos funcionam quando o Fitilho está
                na Tela de Início.
              </p>
              <ol className="ios-steps">
                <li>Toque em Compartilhar na barra do Safari.</li>
                <li>
                  Toque em Adicionar à Tela de Início e abra o Fitilho pelo
                  ícone.
                </li>
              </ol>
            </>
          ) : (
            <p>
              Abra o Fitilho no Safari, toque em Compartilhar e depois em
              Adicionar à Tela de Início para ativar avisos.
            </p>
          )}
        </>
      )}
      {state === "denied" && (
        <>
          <span className="push-status is-blocked">Bloqueado no navegador</span>
          <div className="push-blocked-box">
            <p>
              Os avisos do Fitilho estão bloqueados nas permissões deste
              aparelho.
            </p>
            <p>
              {pwa.isIos
                ? "Abra os Ajustes do aparelho, toque em Notificações, selecione Fitilho e permita alertas."
                : "Abra as permissões do site na barra de endereço, permita Notificações para o Fitilho e recarregue a página."}
            </p>
          </div>
          <button
            className="fit-secondary"
            onClick={() => {
              setRevision((value) => value + 1);
              if (Notification.permission === "denied")
                notify("A permissão continua bloqueada neste aparelho.");
            }}
          >
            Verificar novamente
          </button>
        </>
      )}
      {state === "available_off" && (
        <>
          <span className="push-status">Desativado neste aparelho</span>
          <p>
            Receba avisos discretos quando houver notas até sua página, reações,
            novos membros ou troca de livro. Nenhum spoiler à frente é enviado.
          </p>
          {pwa.isOffline && (
            <p className="field-hint">
              Conecte-se à internet para ativar avisos neste aparelho.
            </p>
          )}
          {hint && <p className="field-hint">{hint}</p>}
        </>
      )}
      {state === "active" && preferences && (
        <>
          <span className="push-status is-active">
            <i className="push-status-mark" />
            Ativo neste aparelho
          </span>
          <p>Sem spoilers: notas de páginas à frente ficam fora dos avisos.</p>
          <div className="push-prefs">
            {preferenceRows.map(([key, label, description]) => (
              <button
                key={key}
                type="button"
                role="switch"
                aria-checked={preferences[key]}
                aria-describedby={`push-${key}`}
                className="push-pref-row"
                disabled={busy}
                onClick={() => void change(key)}
              >
                <span className="push-pref-copy">
                  <strong>{label}</strong>
                  <span id={`push-${key}`}>{description}</span>
                </span>
                <span className="push-switch" aria-hidden="true" />
              </button>
            ))}
          </div>
          {allPushPreferencesOff(preferences) && (
            <p className="field-hint">
              Todos os avisos estão desligados. Ative ao menos um tipo acima
              para voltar a receber.
            </p>
          )}
          <p className="field-hint">
            As preferências valem para sua conta; a ativação vale para este
            aparelho.
          </p>
        </>
      )}
      {error && (
        <div className="form-alert" role="alert">
          {error}{" "}
          <button
            className="fit-link"
            onClick={() => setRevision((value) => value + 1)}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {state === "available_off" && (
        <button
          className="push-cta"
          disabled={busy || pwa.isOffline || enabled !== true}
          aria-busy={busy}
          onClick={() => void activate()}
        >
          {busy ? "Ativando..." : "Ativar avisos neste aparelho"}
        </button>
      )}
      {state === "active" && (
        <div className="push-footer">
          <button
            className="fit-secondary"
            disabled={busy || sendingTest || testCooldown}
            aria-busy={sendingTest}
            onClick={() => void sendTest()}
          >
            {sendingTest ? "Enviando..." : "Enviar teste"}
          </button>
          <button
            className="fit-link"
            disabled={busy || sendingTest}
            onClick={() => void deactivate()}
          >
            Desativar neste aparelho
          </button>
        </div>
      )}
    </section>
  );
}
