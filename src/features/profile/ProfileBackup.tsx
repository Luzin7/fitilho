import { useRef, type ChangeEvent } from "react";
import { installApp, usePwa } from "@hooks/use-pwa";
import { InvalidPersonalDataError } from "@shared/errors/domain-errors";
import {
  isBackupSizeAllowed, isPersonalBackup, isPersonalData,
  localClubsKey, readLocalClubs, type PersonalData,
} from "@features/shelf/model";

type Props = {
  data: PersonalData;
  save: (data: PersonalData) => void;
  notify: (message: string) => void;
  setName: (name: string) => void;
};

export function ProfileBackup({ data, save, notify, setName }: Props) {
  const pwa = usePwa();
  const file = useRef<HTMLInputElement>(null);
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
    if (!selected) return;
    if (!isBackupSizeAllowed(selected.size)) {
      notify("A cópia deve ter no máximo 2 MiB.");
      return;
    }
    if (!window.confirm("Substituir suas leituras atuais pela cópia?")) return;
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
  );
}
