import { useEffect, useRef, useState, type ReactNode } from "react";
import { fitilhoApi } from "@engine";
import { activatePush, currentPushSubscription, isPushSupported, pushState, pushErrorMessage, type PushState } from "@features/profile/push";
import { usePwa } from "@hooks/use-pwa";

type Props = {
  children: ReactNode;
  eligible: boolean;
  openSettings: () => void;
  notify: (message: string) => void;
  onExpired: () => void;
};

type ViewProps = {
  state: PushState;
  busy: boolean;
  feedback: "" | "default" | "error" | "still_denied";
  errorMessage?: string;
  offline: boolean;
  ios: boolean;
  iosSafari: boolean;
  activate: () => void;
  dismiss: () => void;
  openSettings: () => void;
  recheck: () => void;
};

export function ClubPushNudgeCard(props: ViewProps) {
  const { state, busy, feedback, errorMessage, offline, ios, iosSafari, activate, dismiss, openSettings, recheck } = props;
  const active = state === "active";
  const denied = state === "denied";
  const install = state === "ios_install_required";
  const title = active ? "Avisos ativos neste aparelho" : denied ? "Bloqueado no navegador" : install ? "Avisos no iPhone e iPad" : "Avisos dos clubes";
  const text = active ? "Você receberá alertas de novas notas até sua página, sem spoilers."
    : denied ? (ios ? "Os avisos estão bloqueados neste aparelho. Abra Ajustes, toque em Notificações, selecione Fitilho e permita alertas." : "Os avisos estão bloqueados neste navegador. Abra as permissões do site na barra de endereço, permita Notificações e recarregue a página.")
    : install ? (iosSafari ? "Para receber avisos, toque em Compartilhar no Safari, escolha Adicionar à Tela de Início e abra o Fitilho pelo ícone." : "Para receber avisos no iOS, abra o Fitilho no Safari e adicione o app à Tela de Início.")
    : "Receba alertas de novas notas até sua página, sem spoilers.";
  return (
    <aside className={`club-push-nudge${active ? " is-active" : ""}`}>
      <div className="club-push-nudge-body">
        <svg className="club-push-nudge-icon" width="18" height="18" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.75"><path d="M18 8a6 6 0 0 0-12 0c0 7-2 7-2 9h16c0-2-2-2-2-9ZM10 20h4" /></svg>
        <div className="club-push-nudge-copy">
          <strong className={active ? "push-status is-active" : denied ? "push-status is-blocked" : undefined}>
            {active && <i className="push-status-mark" aria-hidden="true" />}{title}
          </strong>
          <p role={active ? "status" : denied ? "alert" : undefined}>{text}</p>
          {offline && !install && !active && !denied && <p className="field-hint">Conecte-se à internet para ativar os avisos.</p>}
        </div>
      </div>
      <div className="club-push-nudge-actions">
        {active && <button className="fit-secondary" onClick={openSettings}>Gerenciar no Perfil</button>}
        {denied && <><button className="fit-secondary" onClick={recheck}>Verificar novamente</button><button className="fit-secondary" onClick={openSettings}>Abrir no Perfil</button></>}
        {!active && !denied && <button className="fit-secondary" disabled={busy || (offline && !install)} aria-busy={busy} onClick={install ? openSettings : activate}>
          {busy && <span className="push-spinner" aria-hidden="true" />}{busy ? "Ativando…" : install ? "Ver passo a passo" : feedback === "error" ? "Tentar novamente" : "Ativar avisos"}
        </button>}
        <button className="icon-button club-push-nudge-dismiss" aria-label={active ? "Fechar aviso" : "Dispensar convite de avisos"} disabled={busy} onClick={dismiss}>×</button>
      </div>
      {busy && <p className="club-push-nudge-feedback" role="status">Confirmando permissão neste aparelho…</p>}
      {feedback === "default" && <p className="club-push-nudge-feedback" role="status">O navegador fechou o pedido sem ativar. Clique em "Ativar avisos" novamente e escolha Permitir.</p>}
      {feedback === "still_denied" && <p className="club-push-nudge-feedback" role="status">A permissão continua bloqueada neste aparelho.</p>}
      {feedback === "error" && <div className="form-alert" role="alert">{errorMessage || pushErrorMessage("network_error")}</div>}
    </aside>
  );
}

export function nudgeVisibility(input: { eligible: boolean; enabled: boolean; state: PushState; interacted: boolean; dismissed: boolean }) {
  const { eligible, enabled, state, interacted, dismissed } = input;
  const supported = eligible && enabled && state !== "unsupported" && state !== "signed_out";
  const shown = supported && (interacted || (!dismissed && (state === "available_off" || state === "ios_install_required")));
  return { shown, shortcut: supported && !shown };
}

export function ClubPushNudgeLayout({ children, shown, shortcut, state, openSettings, card }: {
  children: ReactNode; shown: boolean; shortcut: boolean; state: PushState;
  openSettings: () => void; card: ReactNode;
}) {
  return <>
    <div className="fit-actions club-hub-actions">
      {children}
      {shortcut && <button className="fit-secondary club-push-shortcut" onClick={openSettings}>
        {state === "active" && <i className="push-status-mark" aria-hidden="true" />}{state === "active" ? "Avisos ativos" : "Avisos dos clubes"}
      </button>}
    </div>
    {shown && card}
  </>;
}

export function ClubPushNudge({ children, eligible, openSettings, notify, onExpired }: Props) {
  const pwa = usePwa();
  const [state, setState] = useState<PushState>("unsupported");
  const [enabled, setEnabled] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [interacted, setInteracted] = useState(false);
  const [feedback, setFeedback] = useState<ViewProps["feedback"]>("");
  const [dismissed, setDismissed] = useState(() => {
    try { return localStorage.getItem("fitilho.push-nudge-dismissed") === "1"; } catch { return false; }
  });
  const expired = useRef(onExpired);
  expired.current = onExpired;
  useEffect(() => {
    if (!eligible) {
      setEnabled(false);
      setState("unsupported");
      setInteracted(false);
      return;
    }
    let live = true;
    async function load() {
      const key = await fitilhoApi.pushPublicKey();
      if (!live) return;
      if (!key.ok) {
        if (key.reason === "unauthorized") expired.current();
        return;
      }
      if (!key.data.enabled) return;
      setEnabled(true);
      const subscription = await currentPushSubscription();
      const preferences = subscription ? await fitilhoApi.pushPreferences() : null;
      if (!live) return;
      if (preferences && !preferences.ok) {
        if (preferences.reason === "unauthorized") expired.current();
        return;
      }
      setState(pushState({ signedIn: true, ios: pwa.isIos, standalone: pwa.isStandalone,
        supported: isPushSupported(), permission: "Notification" in window ? Notification.permission : "default",
        subscribed: Boolean(subscription && preferences?.ok && preferences.data.activeDevices > 0) }));
    }
    void load().catch(() => undefined);
    return () => { live = false; };
  }, [eligible, pwa.isIos, pwa.isStandalone]);
  async function activate() {
    setInteracted(true);
    setBusy(true);
    setFeedback("");
    try {
      const result = await activatePush();
      if (result.ok) { setState("active"); return; }
      if (result.reason === "unauthorized") { onExpired(); notify("Sua sessão expirou. Entre novamente para gerenciar avisos."); return; }
      if (result.reason === "denied") { setState("denied"); return; }
      setErrorMessage(pushErrorMessage(result.reason));
      setFeedback(result.reason === "default" ? "default" : "error");
    } catch { setFeedback("error"); } finally { setBusy(false); }
  }
  function dismiss() {
    if (state === "active") { setInteracted(false); return; }
    try { localStorage.setItem("fitilho.push-nudge-dismissed", "1"); } catch {}
    setDismissed(true);
    setInteracted(false);
  }
  function recheck() {
    if (Notification.permission === "denied") { setFeedback("still_denied"); return; }
    setState("available_off");
    setFeedback("");
  }
  const { shown, shortcut } = nudgeVisibility({ eligible, enabled, state, interacted, dismissed });
  return <ClubPushNudgeLayout shown={shown} shortcut={shortcut} state={state} openSettings={openSettings}
    card={<ClubPushNudgeCard errorMessage={errorMessage} state={state} busy={busy} feedback={feedback} offline={pwa.isOffline}
      ios={pwa.isIos} iosSafari={pwa.isIosSafari} activate={() => void activate()} dismiss={dismiss} openSettings={openSettings} recheck={recheck} />}>
    {children}
  </ClubPushNudgeLayout>;
}
