import { useState } from "react";
import { apiBaseUrl } from "@config/env";
import { GoogleAuthButton } from "@components/ui/GoogleAuthButton";
import type { UserSession } from "@lib/api/types";

export function ShelfAuthCard({ session, sessionChecked }: {
  session: UserSession | null; sessionChecked: boolean;
}) {
  const guest = session?.auth_provider === "guest";
  const key = guest ? "fitilho.guest-banner-dismissed" : "fitilho.auth-banner-dismissed";
  const [dismissedKey, setDismissedKey] = useState("");
  let dismissed = dismissedKey === key;
  try { dismissed ||= localStorage.getItem(key) === "1"; } catch {}
  if (!apiBaseUrl() || !sessionChecked || session?.auth_provider === "google" || dismissed) return null;
  return <aside className="shelf-auth-card">
    <p>{guest ? "Acesso só neste navegador." : "Salve sua estante entre celular e computador."}</p>
    <div className="shelf-auth-actions"><GoogleAuthButton guest={guest} />
      <button className="icon-button" aria-label={guest ? "Dispensar aviso de acesso temporário" : "Dispensar convite de conta"} onClick={() => {
        try { localStorage.setItem(key, "1"); } catch {}
        setDismissedKey(key);
      }}>×</button>
    </div>
  </aside>;
}
