import { useEffect, useState } from "react";
import { fitilhoApi } from "@engine";
import {
  activatePush,
  currentPushSubscription,
  isPushSupported,
  nudgeFailure,
  pushState,
  type PushState,
} from "@features/profile/push";
import { usePwa } from "@hooks/use-pwa";

export function ClubPushNudge({
  openSettings,
  notify,
  onExpired,
}: {
  openSettings: () => void;
  notify: (message: string) => void;
  onExpired: () => void;
}) {
  const pwa = usePwa();
  const [state, setState] = useState<PushState>("unsupported");
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(() => {
    try {
      return localStorage.getItem("fitilho.push-nudge-dismissed") === "1";
    } catch {
      return false;
    }
  });
  useEffect(() => {
    let live = true;
    async function load() {
      const key = await fitilhoApi.pushPublicKey();
      if (!key.ok || !key.data.enabled) return;
      const subscription = await currentPushSubscription();
      const preferences = subscription
        ? await fitilhoApi.pushPreferences()
        : null;
      if (preferences && !preferences.ok) {
        if (preferences.reason === "unauthorized" && live) onExpired();
        return;
      }
      if (live)
        setState(
          pushState({
            signedIn: true,
            ios: pwa.isIos,
            standalone: pwa.isStandalone,
            supported: isPushSupported(),
            permission:
              "Notification" in window ? Notification.permission : "default",
            subscribed: Boolean(
              subscription &&
              preferences?.ok &&
              preferences.data.activeDevices > 0,
            ),
          }),
        );
    }
    void load().catch(() => undefined);
    return () => {
      live = false;
    };
  }, [pwa.isIos, pwa.isStandalone, onExpired]);
  async function activate() {
    setBusy(true);
    try {
      const result = await activatePush();
      if (result.ok) {
        setState("active");
        notify(
          "Avisos ativados neste aparelho. Ajuste o que recebe no Perfil.",
        );
        return;
      }
      const failure = nudgeFailure(result.reason);
      if (failure.state) setState(failure.state);
      if (failure.expired) onExpired();
      notify(failure.message);
    } catch {
      notify(
        "Não foi possível ativar os avisos agora. Confira sua conexão e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (
    dismissed ||
    (state !== "available_off" && state !== "ios_install_required")
  )
    return null;
  return (
    <aside className="club-push-nudge">
      <p>
        {state === "ios_install_required"
          ? "Quer receber avisos dos seus clubes no iPhone?"
          : "Quer saber quando houver notas novas até sua página?"}
      </p>
      <div className="club-push-nudge-actions">
        <button
          className="fit-link"
          disabled={busy}
          onClick={() =>
            state === "ios_install_required" ? openSettings() : void activate()
          }
        >
          {state === "ios_install_required" ? "Como ativar" : "Ativar avisos"}
        </button>
        <button
          className="icon-button"
          aria-label="Dispensar convite de avisos"
          onClick={() => {
            try {
              localStorage.setItem("fitilho.push-nudge-dismissed", "1");
            } catch {}
            setDismissed(true);
          }}
        >
          ×
        </button>
      </div>
    </aside>
  );
}
