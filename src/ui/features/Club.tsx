import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { exportBackup, importBackup, seedDemoWorkspace } from "@engine";
import { COVER_THEMES } from "@shared/constants/presets";
import type {
  CoverThemeId,
  ReadingClub,
  WorkspaceState,
} from "@shared/types/club";
import { Modal } from "@ui/components/Modal";
const themes: Record<CoverThemeId, string> = {
  sebo_creme: "Sebo creme",
  noturno_tinta: "Noite",
  risografia_terracota: "Vinho",
  floresta_classico: "Biblioteca",
};
function CreateClub({
  workspace,
  onSave,
  onClose,
}: {
  workspace: WorkspaceState;
  onSave: (state: WorkspaceState) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState("");
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [theme, setTheme] = useState<CoverThemeId>("risografia_terracota");
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    const total = Number(pages);
    if (
      !name.trim() ||
      !title.trim() ||
      !author.trim() ||
      !Number.isSafeInteger(total) ||
      total < 1 ||
      total > 100000
    ) {
      setError("Preencha os dados e informe de 1 a 100.000 páginas.");
      return;
    }
    const club: ReadingClub = {
      id: crypto.randomUUID(),
      name: name.trim(),
      tagline: "Uma página de cada vez.",
      book: {
        title: title.trim(),
        author: author.trim(),
        totalPages: total,
        editionLabel: "Edição do clube",
        coverTheme: theme,
      },
      currentPage: 0,
      notes: [],
      candidates: [],
      completedBooks: [],
      createdAtIso: new Date().toISOString(),
    };
    onSave({
      ...workspace,
      activeClubId: club.id,
      clubs: [...workspace.clubs, club],
    });
    onClose();
  }
  return (
    <Modal title="Criar meu clube" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Nome do clube
          <input
            required
            maxLength={120}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </label>
        <label>
          Livro atual
          <input
            required
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Autora ou autor
          <input
            required
            maxLength={120}
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
          />
        </label>
        <label>
          Total de páginas
          <input
            required
            type="number"
            min="1"
            max="100000"
            value={pages}
            onChange={(event) => setPages(event.target.value)}
          />
        </label>
        <label>
          Paleta da capa tipográfica
          <select
            value={theme}
            onChange={(event) => setTheme(event.target.value as CoverThemeId)}
          >
            {COVER_THEMES.map((item) => (
              <option key={item} value={item}>
                {themes[item]}
              </option>
            ))}
          </select>
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary">Criar clube e abrir régua</button>
      </form>
    </Modal>
  );
}
export function Club({
  workspace,
  onSave,
  onShare,
  notify,
  createOpen,
  setCreateOpen,
}: {
  workspace: WorkspaceState;
  onSave: (state: WorkspaceState) => void;
  onShare: () => void;
  notify: (message: string) => void;
  createOpen: boolean;
  setCreateOpen: (value: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [name, setName] = useState(workspace.reader.displayName);
  useEffect(() => {
    setName(workspace.reader.displayName);
  }, [workspace.reader.displayName]);
  function backup() {
    try {
      const url = URL.createObjectURL(
        new Blob([exportBackup(workspace)], { type: "application/json" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = "orelha-backup.json";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Cópia de segurança baixada.");
    } catch {
      notify("Não foi possível baixar a cópia de segurança. Tente novamente.");
    }
  }
  async function restore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (
      !file ||
      !window.confirm(
        "A cópia substituirá os dados deste navegador. Continuar?",
      )
    )
      return;
    try {
      const restored = importBackup(await file.text());
      onSave(restored);
      setName(restored.reader.displayName);
      notify("Cópia de segurança restaurada.");
    } catch {
      notify("Não foi possível abrir esta cópia de segurança.");
    }
  }
  function reset() {
    if (
      !window.confirm(
        "Substituir todos os clubes locais pela demonstração? Esta ação não pode ser desfeita.",
      )
    )
      return;
    const demo = seedDemoWorkspace();
    onSave(demo);
    setName(demo.reader.displayName);
    notify("Demonstração restaurada.");
  }
  return (
    <section className="view">
      <div className="view-heading">
        <h1>Seu clube</h1>
        <p>Convide quem lê com você e mantenha suas histórias por perto.</p>
      </div>
      <div className="club-layout">
        <section className="paper club-card">
          <h2>
            {
              workspace.clubs.find((item) => item.id === workspace.activeClubId)
                ?.name
            }
          </h2>
          <p>
            Compartilhe um convite com o grupo. O link contém os dados do clube,
            incluindo surtos ainda travados.
          </p>
          <button className="button primary" onClick={onShare}>
            Copiar convite para WhatsApp
          </button>
          <button
            className="button secondary"
            onClick={() => setCreateOpen(true)}
          >
            Criar meu clube
          </button>
        </section>
        <section className="paper club-settings">
          <h2>Seu espaço</h2>
          <label>
            Clube ativo
            <select
              value={workspace.activeClubId}
              onChange={(event) =>
                onSave({ ...workspace, activeClubId: event.target.value })
              }
            >
              {workspace.clubs.map((item) => (
                <option value={item.id} key={item.id}>
                  {item.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Seu nome
            <input
              value={name}
              maxLength={120}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <button
            className="button secondary"
            onClick={() => {
              if (!name.trim()) {
                notify("Informe seu nome.");
                return;
              }
              onSave({
                ...workspace,
                reader: { ...workspace.reader, displayName: name.trim() },
              });
              notify("Nome atualizado.");
            }}
          >
            Salvar nome
          </button>
          <hr />
          <h3>Cópia de segurança</h3>
          <p>Guarde seus clubes ou restaure uma cópia neste navegador.</p>
          <div className="actions">
            <button className="button secondary" onClick={backup}>
              Baixar cópia JSON
            </button>
            <button
              className="button secondary"
              onClick={() => input.current?.click()}
            >
              Restaurar cópia
            </button>
            <input
              ref={input}
              type="file"
              accept="application/json,.json"
              className="sr-only"
              onChange={(event) => void restore(event)}
            />
          </div>
          <button className="text-button" onClick={reset}>
            Restaurar demonstração
          </button>
        </section>
      </div>
      {createOpen && (
        <CreateClub
          workspace={workspace}
          onSave={onSave}
          onClose={() => setCreateOpen(false)}
        />
      )}
    </section>
  );
}
