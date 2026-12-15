import { useState } from "react";
import { Modal } from "@components/ui/Modal";
import { AuthStory } from "@components/ui/AuthStory";
import { GoogleAuthButton } from "@components/ui/GoogleAuthButton";
import { fitilhoApi } from "@engine";
import type { UserSession } from "@lib/api/types";

export function AuthModal({ session, name, onClose, onGuest, goToProfile }: {
  session: UserSession | null; name: string; onClose: () => void;
  onGuest: (name: string) => void; goToProfile: () => void;
}) {
  const [guestName, setGuestName] = useState(name);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const guest = session?.auth_provider === "guest";
  async function submit() {
    if (!guestName.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await fitilhoApi.guest(guestName.trim());
    setBusy(false);
    if (!result) { setError("Não foi possível iniciar o acesso temporário. Tente novamente."); return; }
    onGuest(guestName.trim());
  }
  return <Modal title={guest ? "Crie sua conta com Google" : "Entre no Fitilho"} onClose={onClose}>
    {guest && <p className="auth-guest-notice">Você está usando o Fitilho só com apelido ({session?.display_name}). Esse acesso fica preso a este navegador.</p>}
    <AuthStory />
    <GoogleAuthButton guest={guest} fullWidth />
    {!guest && <>
      <details className="auth-guest-fold"><summary>Entrar só com apelido <span>Fica só neste navegador</span></summary>
        <p>Acesso temporário. Não acompanha em outro aparelho.</p>
        <label>Seu nome<input maxLength={120} value={guestName} onChange={(event) => setGuestName(event.target.value)} /></label>
        {error && <p className="form-alert" role="alert">{error}</p>}
        <button className="fit-secondary" disabled={!guestName.trim() || busy} onClick={() => void submit()}>Continuar só neste navegador</button>
      </details>
    </>}
    {guest && <div className="modal-actions"><button className="fit-secondary" onClick={goToProfile}>Abrir perfil</button><button className="fit-secondary" onClick={onClose}>Agora não</button></div>}
  </Modal>;
}
