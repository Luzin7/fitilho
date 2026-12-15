import type { Dispatch, SetStateAction } from "react";
import { activateUpdate, type usePwa } from "@hooks/use-pwa";
import type { AppView } from "@components/layout/app-view";

type Props = {
  pwa: ReturnType<typeof usePwa>;
  iosDismissed: boolean;
  setIosDismissed: Dispatch<SetStateAction<boolean>>;
  notice: string;
  setNotice: Dispatch<SetStateAction<string>>;
  navigate: (view: AppView) => void;
};
export function PwaBanners({ pwa, iosDismissed, setIosDismissed, notice, setNotice, navigate }: Props) {
  return (
    <>
      {pwa.isIos && !pwa.isStandalone && !iosDismissed && (
        <aside className="ios-install">
          <span>Tenha o Fitilho na Tela de Início.</span>
          <button className="fit-secondary" onClick={() => navigate("perfil")}>
            Como instalar
          </button>
          <button
            className="icon-button"
            aria-label="Dispensar convite de instalação"
            onClick={() => {
              setIosDismissed(true);
              try {
                localStorage.setItem("fitilho.ios-install-dismissed", "1");
              } catch {}
            }}
          >
            ×
          </button>
        </aside>
      )}
      {pwa.isOffline && (
        <div className="pwa-offline" role="status">
          Modo offline · suas leituras locais continuam salvas
        </div>
      )}
      {pwa.updateReady && (
        <div className="pwa-update" role="status">
          <span>Nova versão pronta</span>
          <button className="fit-secondary" onClick={activateUpdate}>
            Atualizar
          </button>
        </div>
      )}
      {notice && (
        <div className="fit-toast" role="status">
          {notice}
          <button className="icon-button" aria-label="Fechar aviso" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
    </>
  );
}
