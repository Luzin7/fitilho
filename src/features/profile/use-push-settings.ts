import { useCallback, useEffect, useRef, useState } from "react";
import { fitilhoApi } from "@engine";
import type { PushPreferences } from "@shared/types/push";
import { usePwa } from "@hooks/use-pwa";
import {
  activatePush,
  currentPushSubscription,
  deactivatePush,
  isPushSupported,
  pushState,
} from "@features/profile/push";

export type PushSettingsProps = {
  signedIn: boolean;
  onExpired: () => void;
  notify: (value: string) => void;
};

export function usePushSettings({ signedIn, onExpired, notify }: PushSettingsProps) {
  const pwa = usePwa();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [subscribed, setSubscribed] = useState(false);
  const [preferences, setPreferences] = useState<PushPreferences | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [testCooldown, setTestCooldown] = useState(false);
  const testInFlight = useRef(false);
  const cooldownTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (cooldownTimer.current) clearTimeout(cooldownTimer.current);
    },
    [],
  );
  const [hint, setHint] = useState("");
  const [revision, setRevision] = useState(0);
  const state = pushState({
    signedIn,
    ios: pwa.isIos,
    standalone: pwa.isStandalone,
    supported: isPushSupported(),
    permission: "Notification" in window ? Notification.permission : "default",
    subscribed,
  });
  const expired = useCallback(() => {
    onExpired();
    notify("Sua sessão expirou. Entre novamente para gerenciar avisos.");
  }, [onExpired, notify]);
  useEffect(() => {
    let live = true;
    async function load() {
      if (!signedIn) {
        setSubscribed(false);
        setPreferences(null);
      }
      const key = await fitilhoApi.pushPublicKey();
      if (!live) return;
      if (!key.ok) {
        setError("Não foi possível carregar suas preferências de avisos.");
        return;
      }
      setEnabled(key.data.enabled);
      if (!key.data.enabled || !signedIn || !isPushSupported()) return;
      try {
        const subscription = await currentPushSubscription();
        if (!live) return;
        if (!subscription || Notification.permission !== "granted") {
          setSubscribed(false);
          return;
        }
        const result = await fitilhoApi.pushPreferences();
        if (!live) return;
        if (!result.ok) {
          if (result.reason === "unauthorized") {
            expired();
            return;
          }
          setError("Não foi possível carregar suas preferências de avisos.");
          return;
        }
        setPreferences(result.data.preferences);
        setSubscribed(result.data.activeDevices > 0);
        setError("");
      } catch {
        if (live)
          setError("Não foi possível carregar suas preferências de avisos.");
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, [signedIn, revision, expired]);
  async function activate() {
    setBusy(true);
    setError("");
    setHint("");
    try {
      const result = await activatePush();
      if (result.ok) {
        setRevision((value) => value + 1);
        return;
      }
      if (result.reason === "unauthorized") {
        expired();
        return;
      }
      if (result.reason === "default") {
        setHint("Permissão não concedida. Você pode ativar quando quiser.");
        return;
      }
      if (result.reason === "denied") {
        setRevision((value) => value + 1);
        return;
      }
      setError(
        "Não foi possível ativar os avisos agora. Confira sua conexão e tente novamente.",
      );
    } catch {
      setError(
        "Não foi possível ativar os avisos agora. Confira sua conexão e tente novamente.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function change(key: keyof PushPreferences) {
    if (!preferences || busy) return;
    const previous = preferences;
    const next = { ...preferences, [key]: !preferences[key] };
    setPreferences(next);
    setBusy(true);
    setError("");
    const result = await fitilhoApi.updatePushPreferences({ [key]: next[key] });
    if (result.ok) setPreferences(result.data.preferences);
    if (!result.ok) {
      setPreferences(previous);
      if (result.reason === "unauthorized") {
        expired();
        setBusy(false);
        return;
      }
      setError("Não foi possível salvar essa preferência. Tente novamente.");
    }
    setBusy(false);
  }
  async function sendTest() {
    if (busy || testInFlight.current || testCooldown) return;
    testInFlight.current = true;
    setSendingTest(true);
    setError("");
    try {
      const subscription = await currentPushSubscription();
      if (!subscription) {
        setSubscribed(false);
        setError("Este aparelho perdeu o vínculo de avisos. Ative novamente.");
        return;
      }
      const result = await fitilhoApi.sendPushTest(subscription.endpoint);
      if (!result.ok && result.reason === "unauthorized") {
        expired();
        return;
      }
      if (!result.ok && result.reason === "subscription_missing") {
        setSubscribed(false);
        setError("Este aparelho perdeu o vínculo de avisos. Ative novamente.");
        return;
      }
      if (
        !result.ok ||
        !result.data.ok ||
        !result.data.sent ||
        result.data.removed
      ) {
        setError("Não foi possível enviar o aviso de teste agora.");
        return;
      }
      notify("Aviso de teste enviado.");
      setTestCooldown(true);
      cooldownTimer.current = setTimeout(() => setTestCooldown(false), 10000);
    } catch {
      setError("Não foi possível enviar o aviso de teste agora.");
    } finally {
      testInFlight.current = false;
      setSendingTest(false);
    }
  }
  async function deactivate() {
    setBusy(true);
    setError("");
    try {
      const result = await deactivatePush();
      if (result.ok) {
        setSubscribed(false);
        setPreferences(null);
        notify("Avisos desativados neste aparelho.");
        return;
      }
      if (result.reason === "unauthorized") {
        expired();
        return;
      }
      setError(
        "Não foi possível desativar agora. Tente novamente em instantes.",
      );
    } catch {
      setError(
        "Não foi possível desativar agora. Tente novamente em instantes.",
      );
    } finally {
      setBusy(false);
    }
  }
  return {
    pwa, enabled, state, preferences, error, busy, sendingTest, testCooldown,
    hint, setRevision, activate, change, sendTest, deactivate,
  };
}
