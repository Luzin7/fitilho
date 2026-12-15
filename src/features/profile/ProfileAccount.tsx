import { useState } from "react";
import { apiBaseUrl } from "@config/env";
import { AuthStory } from "@components/ui/AuthStory";
import { GoogleAuthButton } from "@components/ui/GoogleAuthButton";
import type { UserSession } from "@lib/api/types";

type Props = {
  session: UserSession | null;
  name: string;
  onLogout: () => Promise<void>;
  onGuest: (name: string) => Promise<boolean>;
};

export function ProfileAccount({ session, name, onLogout, onGuest }: Props) {
  const [guestName, setGuestName] = useState(name);
  const [error, setError] = useState("");
  if (!apiBaseUrl()) return null;
  const guest = session?.auth_provider === "guest";
  const google = session?.auth_provider === "google";
  return <section id="perfil-conta" tabIndex={-1} className={`aside-card account-card${guest ? " is-guest" : ""}`}>
    <h2>{guest ? "Acesso temporário" : google ? "Conta Google" : "Sincronize sua leitura"}</h2>
    {!session && <><AuthStory /><GoogleAuthButton /><details className="auth-guest-fold">
      <summary>Entrar só com apelido <span>Fica só neste navegador</span></summary>
      <p>Acesso temporário. Não acompanha em outro aparelho.</p>
      <label>Seu nome<input maxLength={120} value={guestName} onChange={(event) => setGuestName(event.target.value)} /></label>
      {error && <p className="form-alert" role="alert">{error}</p>}
      <button className="fit-secondary" disabled={!guestName.trim()} onClick={() => void onGuest(guestName).then((ok) => { if (!ok) setError("Não foi possível iniciar o acesso temporário."); })}>Continuar só neste navegador</button>
    </details></>}
    {guest && <><p>{session.display_name} · só neste navegador.</p>
      <div className="fit-actions"><GoogleAuthButton guest /><button className="fit-secondary" onClick={() => void onLogout()}>Sair</button></div></>}
    {google && <><p>{session.display_name} · estante e clubes sincronizados.</p>
      <button className="fit-secondary" onClick={() => void onLogout()}>Sair</button></>}
  </section>;
}
