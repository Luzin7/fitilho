import { useEffect, useRef, useState } from "react";
import {
  fitilhoApi,
  getPublicAppUrl,
  suggestBookCandidate,
  type WallResponse,
} from "@engine";
import type { NoteTone, ReactionKind } from "@shared/types/club";
import { AddBook } from "./AddBook";
import { ClubVoting } from "./ClubVoting";
import type { BookCandidate, ReadingClub } from "@shared/types/club";
import { Cover } from "@ui/components/Cover";
import { Modal } from "@ui/components/Modal";
import {
  LockedNote,
  MarginComposer,
  ReadingHero,
  ReadingRuler,
} from "./ReadingParts";
import type { Tone } from "./model";
import { isLocalClubs, localClubsKey, type PersonalBook } from "./model";

class ClubRequestError extends Error {}
type Club = {
  id: string;
  name: string;
  invite_code: string;
  current_page: number;
  total_pages?: number;
  book?: Pick<PersonalBook, "title" | "author" | "totalPages" | "theme">;
  notes?: LocalNote[];
  milestone?: { targetPage: number; targetDate: string } | null;
  candidates?: BookCandidate[];
  history?: Array<{ book: PersonalBook; notes: LocalNote[] }>;
};
type LocalNote = { id: string; page: number; body: string; tone?: NoteTone };
const apiEnabled = Boolean(import.meta.env.VITE_API_BASE_URL);
const toneOptions: Array<[NoteTone, string]> = [
  ["trecho", "Trecho"],
  ["reflexao", "Reflexão"],
  ["virada", "Virada"],
  ["sorriso", "Sorriso"],
  ["tocou_fundo", "Tocou fundo"],
];
const reactions: Array<[ReactionKind, string]> = [
  ["senti_igual", "Senti igual"],
  ["boa_leitura", "Boa leitura"],
  ["marquei", "Marquei"],
];
function readLocal(): { clubs: Club[]; error: boolean } {
  try {
    const value: unknown = JSON.parse(
      localStorage.getItem(localClubsKey) || "[]",
    );
    if (!isLocalClubs(value)) return { clubs: [], error: true };
    return { clubs: value, error: false };
  } catch {
    return { clubs: [], error: true };
  }
}
function coverTheme(value: unknown): PersonalBook["theme"] {
  if (
    value === "noturno_tinta" ||
    value === "risografia_terracota" ||
    value === "floresta_classico" ||
    value === "sebo_creme"
  )
    return value;
  return "sebo_creme";
}
function remoteClubs(rows: Record<string, unknown>[]): Club[] {
  return rows.map((row) => {
    const club = row as Club;
    if (
      typeof row.book_title !== "string" ||
      typeof row.book_author !== "string" ||
      !Number.isSafeInteger(row.total_pages) ||
      Number(row.total_pages) < 1
    )
      return club;
    return {
      ...club,
      book: {
        title: row.book_title,
        author: row.book_author,
        totalPages: Number(row.total_pages),
        theme: coverTheme(row.book_cover_theme),
      },
    };
  });
}
function inviteCode(value: string): string {
  const match = value.trim().match(/\/join\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : value.trim();
}
function clubBook(book: PersonalBook) {
  return {
    title: book.title,
    author: book.author,
    totalPages: book.totalPages,
    coverTheme: book.theme,
    editionLabel: "Minha edição",
  };
}
function ClubWall({
  club,
  update,
  notify,
  back,
  onSyncBookToShelf,
  initialTab,
}: {
  initialTab: "notes" | "vote";
  club: Club;
  update: (club: Club) => boolean;
  notify: (text: string) => void;
  back: () => void;
  onSyncBookToShelf: (
    book: Pick<
      PersonalBook,
      "title" | "author" | "totalPages" | "currentPage" | "theme"
    >,
  ) => void;
}) {
  const [targetPage, setTargetPage] = useState("");
  const [targetDate, setTargetDate] = useState("");
  const [milestone, setMilestone] = useState(club.milestone || null);
  const [tab, setTab] = useState<"notes" | "vote">(initialTab);
  const [candidateCount, setCandidateCount] = useState(
    club.candidates?.length || 0,
  );
  const [wall, setWall] = useState<WallResponse | null>(null);
  const [revealed, setRevealed] = useState<{ from: number; to: number } | null>(
    null,
  );
  const previousPage = useRef(club.current_page);
  useEffect(() => {
    if (club.current_page <= previousPage.current) {
      setRevealed(null);
      previousPage.current = club.current_page;
      return;
    }
    setRevealed({ from: previousPage.current, to: club.current_page });
    previousPage.current = club.current_page;
  }, [club.current_page]);
  useEffect(() => {
    if (!apiEnabled) return;
    let active = true;
    void fitilhoApi.clubDetail(club.id).then((detail) => {
      if (!active) return;
      if (!detail) {
        notify("Não foi possível carregar as indicações.");
        return;
      }
      if (Array.isArray(detail.candidates))
        setCandidateCount(detail.candidates.length);
      setMilestone(detail.milestone || null);
    });
    return () => {
      active = false;
    };
  }, [club.id, notify]);
  useEffect(() => {
    let active = true;
    if (apiEnabled)
      void fitilhoApi.wall(club.id).then((result) => {
        if (!active) return;
        if (!result) notify("Não foi possível carregar o mural.");
        setWall(result);
      });
    return () => {
      active = false;
    };
  }, [club.id, notify]);
  const notes = club.notes || [];
  const unlocked = apiEnabled
    ? wall?.unlocked || []
    : notes.filter((note) => note.page <= club.current_page);
  const locked = apiEnabled
    ? wall?.lockedTeasers || []
    : notes
        .filter((note) => note.page > club.current_page)
        .map((note) => ({ page: note.page, count: 1 }));
  async function progress(page: number) {
    if (apiEnabled) {
      const result = await fitilhoApi.progress(club.id, page);
      if (!result) {
        notify("Não foi possível atualizar a página.");
        return;
      }
      setWall(result);
    }
    update({ ...club, current_page: page });
  }
  async function save(body: string, tone: Tone | null): Promise<boolean> {
    const mapped = toneOptions.find(([, label]) => label === tone)?.[0];
    if (apiEnabled) {
      const result = await fitilhoApi.clubNote(club.id, {
        page: club.current_page,
        body,
        ...(mapped ? { tone: mapped } : {}),
      });
      if (!result) {
        notify("Não foi possível guardar a nota.");
        return false;
      }
      const next = await fitilhoApi.wall(club.id);
      if (next) setWall(next);
      if (!next) notify("Nota guardada; não foi possível atualizar o mural.");
      return true;
    }
    return update({
      ...club,
      notes: [
        ...notes,
        {
          id: crypto.randomUUID(),
          page: club.current_page,
          body,
          ...(mapped ? { tone: mapped } : {}),
        },
      ],
    });
  }
  async function react(id: string, kind: ReactionKind) {
    if (!apiEnabled) {
      notify("Reações compartilhadas precisam de conexão.");
      return;
    }
    if (!(await fitilhoApi.react(club.id, id, kind))) {
      notify("Não foi possível registrar a reação.");
      return;
    }
    notify("Reação registrada.");
  }
  async function copy() {
    try {
      await navigator.clipboard.writeText(
        `${getPublicAppUrl()}/join/${club.invite_code}`,
      );
      notify("Link de convite copiado.");
    } catch {
      notify("Não foi possível copiar o convite.");
    }
  }
  async function saveMilestone(clear = false) {
    const target = Number(targetPage);
    if (
      !clear &&
      (!Number.isInteger(target) ||
        target < 1 ||
        !club.book ||
        target > club.book.totalPages ||
        !/^\d{4}-\d{2}-\d{2}$/.test(targetDate) ||
        Number.isNaN(Date.parse(`${targetDate}T12:00:00`)))
    ) {
      notify("Confira a página e a data do marco.");
      return;
    }
    const next = clear ? null : { targetPage: target, targetDate };
    if (apiEnabled) {
      const saved = await fitilhoApi.saveMilestone(
        club.id,
        clear ? { clear: true } : next!,
      );
      if (!saved) {
        notify("Não foi possível atualizar o marco.");
        return;
      }
    }
    if (!update({ ...club, milestone: next })) return;
    setMilestone(next);
    notify(clear ? "Marco removido." : "Marco de leitura guardado.");
  }
  const pins = [
    ...unlocked.map((note) => ({ page: Number(note.page), locked: false })),
    ...locked.map((note) => ({
      page: note.page,
      locked: true,
      count: note.count,
    })),
  ];
  return (
    <main className="fit-main book-page">
      <div className="fit-actions">
        <button className="fit-link" onClick={back}>
          ← Voltar aos clubes
        </button>
        {apiEnabled && club.invite_code && (
          <button className="fit-link" onClick={() => void copy()}>
            Copiar convite
          </button>
        )}
      </div>
      {club.book && (
        <>
          <ReadingHero book={club.book} label={club.name} />
          <section className="milestone">
            <details>
              <summary>
                Marco de leitura{" "}
                {milestone
                  ? `· Até ${milestone.targetDate.split("-").reverse().slice(0, 2).join("/")} · pág. ${milestone.targetPage}`
                  : "· opcional"}
              </summary>
              {milestone && (
                <p>
                  {club.current_page >= milestone.targetPage
                    ? "Marco alcançado."
                    : `${milestone.targetPage - club.current_page === 1 ? "Falta" : "Faltam"} ${milestone.targetPage - club.current_page} ${milestone.targetPage - club.current_page === 1 ? "página" : "páginas"} para o marco.`}
                </p>
              )}
              <div className="fit-actions">
                <label>
                  Página
                  <input
                    type="number"
                    min="1"
                    max={club.book.totalPages}
                    value={targetPage}
                    onChange={(event) => setTargetPage(event.target.value)}
                  />
                </label>
                <label>
                  Até o dia
                  <input
                    type="date"
                    value={targetDate}
                    onChange={(event) => setTargetDate(event.target.value)}
                  />
                </label>
                <button
                  className="fit-secondary"
                  onClick={() => void saveMilestone()}
                >
                  Guardar marco
                </button>
                {milestone && (
                  <button
                    className="fit-link"
                    onClick={() => void saveMilestone(true)}
                  >
                    Limpar marco
                  </button>
                )}
              </div>
            </details>
          </section>
        </>
      )}
      <div className="club-tabs" role="tablist" aria-label="Conteúdo do clube">
        <button
          role="tab"
          aria-selected={tab === "notes"}
          onClick={() => setTab("notes")}
        >
          Anotações
        </button>
        <button
          role="tab"
          aria-selected={tab === "vote"}
          onClick={() => setTab("vote")}
        >
          Próximo livro{candidateCount > 0 ? ` (${candidateCount})` : ""}
        </button>
      </div>
      {tab === "vote" ? (
        <ClubVoting
          club={club}
          update={(next) => update({ ...club, ...next })}
          notify={notify}
          onCount={setCandidateCount}
          onPromote={(book) => {
            onSyncBookToShelf(book);
            setMilestone(null);
            setWall(null);
            setTab("notes");
            if (apiEnabled) void fitilhoApi.wall(club.id).then(setWall);
          }}
        />
      ) : (
        <>
          {club.book &&
            candidateCount > 0 &&
            club.current_page / club.book.totalPages >= 0.8 && (
              <div className="club-vote-nudge">
                <span>
                  Você já passou de 80% do livro. Escolha a próxima leitura.
                </span>
                <button className="fit-link" onClick={() => setTab("vote")}>
                  Ver votação
                </button>
              </div>
            )}
          {club.book && (
            <>
              <ReadingRuler
                page={club.current_page}
                total={club.book.totalPages}
                pins={pins}
                milestone={milestone?.targetPage}
                onChange={(page) => void progress(page)}
              />
            </>
          )}
          <MarginComposer
            page={club.current_page}
            allowQuote={false}
            onSave={save}
          />
          <section className="timeline">
            <div className="fit-section">
              <h2>Anotações do clube</h2>
            </div>
            {unlocked.length === 0 && locked.length === 0 && (
              <p>
                Marque sua página atual, deixe a primeira nota e compartilhe o
                convite.
              </p>
            )}
            {unlocked.map((note) => (
              <article
                className={
                  revealed &&
                  Number(note.page) > revealed.from &&
                  Number(note.page) <= revealed.to
                    ? "is-newly-unlocked"
                    : undefined
                }
                key={String(note.id)}
              >
                <small>pág. {String(note.page)}</small>
                <p>{String(note.body)}</p>
                <div className="tone-row">
                  {reactions.map(([id, label]) => (
                    <button
                      className="tone"
                      key={id}
                      onClick={() => void react(String(note.id), id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </article>
            ))}
            {locked.map((note, index) => (
              <LockedNote
                key={`${note.page}-${index}`}
                page={note.page}
                count={note.count}
              />
            ))}
          </section>
        </>
      )}
    </main>
  );
}
export function Clubs({
  name,
  notify,
  onSyncBookToShelf,
  requestedBook,
  clearRequestedBook,
  onLogin,
}: {
  onLogin: () => void;
  requestedBook: PersonalBook | null;
  clearRequestedBook: () => void;
  name: string;
  notify: (value: string) => void;
  onSyncBookToShelf: (
    book: Pick<
      PersonalBook,
      "title" | "author" | "totalPages" | "currentPage" | "theme"
    >,
  ) => void;
}) {
  const creating = useRef(false);
  const [targetTab, setTargetTab] = useState<"notes" | "vote">("notes");
  const [suggested, setSuggested] = useState("");
  const [sending, setSending] = useState(false);
  const [initial] = useState(() =>
    apiEnabled ? { clubs: [], error: false } : readLocal(),
  );
  const [clubs, setClubs] = useState<Club[]>(initial.clubs);
  const [active, setActive] = useState("");
  const [code, setCode] = useState(() => {
    const match = location.pathname.match(/^\/join\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : "";
  });
  const [clubName, setClubName] = useState("");
  const [adding, setAdding] = useState(false);
  const [modal, setModal] = useState<"create" | "join" | null>(() =>
    location.pathname.startsWith("/join/") ? "join" : null,
  );
  const [guestName, setGuestName] = useState(name);
  const [session, setSession] = useState(false);
  const [loading, setLoading] = useState(apiEnabled);
  async function refresh(): Promise<Club[]> {
    const result = await fitilhoApi.clubs();
    if (!result) {
      notify("Não foi possível carregar os clubes.");
      return [];
    }
    const next = remoteClubs(result);
    setClubs(next);
    return next;
  }
  useEffect(() => {
    if (!apiEnabled) return;
    let live = true;
    void fitilhoApi.me().then(async (user) => {
      if (!live) return;
      setSession(Boolean(user));
      if (user) {
        const list = await fitilhoApi.clubs();
        if (live && list) setClubs(remoteClubs(list));
        if (live && !list) notify("Não foi possível carregar os clubes.");
      }
      if (live) setLoading(false);
    });
    return () => {
      live = false;
    };
  }, [notify]);
  useEffect(() => {
    if (initial.error) notify("Não foi possível abrir os clubes salvos.");
  }, [initial.error, notify]);
  function persist(next: Club[]): boolean {
    if (initial.error) {
      notify("Não foi possível salvar os clubes existentes.");
      return false;
    }
    try {
      localStorage.setItem(localClubsKey, JSON.stringify(next));
      return true;
    } catch {
      notify("Não foi possível salvar os clubes neste navegador.");
      return false;
    }
  }
  function update(club: Club): boolean {
    const next = clubs.map((item) => (item.id === club.id ? club : item));
    if (!apiEnabled && !persist(next)) return false;
    setClubs(next);
    return true;
  }
  async function guest() {
    if (!guestName.trim()) return;
    const result = await fitilhoApi.guest(guestName.trim());
    if (!result) {
      notify("Não foi possível iniciar a sessão.");
      return;
    }
    setSession(true);
    onLogin();
    await refresh();
  }
  async function createClubRecord(book: PersonalBook): Promise<string | null> {
    if (apiEnabled) {
      const result = await fitilhoApi.createClub({
        name: clubName.trim(),
        book: clubBook(book),
      });
      if (!result) {
        notify("Não foi possível criar o clube.");
        return null;
      }
      await refresh();
      return result.id;
    }
    const club = {
      id: crypto.randomUUID(),
      name: clubName.trim(),
      invite_code: "",
      current_page: 0,
      book,
      notes: [],
    };
    const next = [...clubs, club];
    if (!persist(next)) return null;
    setClubs(next);
    return club.id;
  }
  async function create(book: PersonalBook) {
    if (!clubName.trim() || sending || creating.current) return;
    creating.current = true;
    setSending(true);
    try {
      const id = await createClubRecord(book);
      if (!id) return;
      setAdding(false);
      setModal(null);
      setClubName("");
      clearRequestedBook();
      onSyncBookToShelf({ ...book, currentPage: 0 });
      notify("Clube criado e livro adicionado à sua Estante.");
      setTargetTab("notes");
      setActive(id);
    } finally {
      creating.current = false;
      setSending(false);
    }
  }
  async function join() {
    if (!apiEnabled) {
      notify("Convites entre pessoas precisam de conexão.");
      return;
    }
    const result = await fitilhoApi.joinClub(inviteCode(code));
    if (!result) {
      notify("Não foi possível entrar. Confira o convite.");
      return;
    }
    const list = await refresh();
    const joined = list.find((item) => item.id === result.id);
    if (joined?.book) {
      onSyncBookToShelf({ ...joined.book, currentPage: joined.current_page });
      notify("Clube aberto e livro adicionado à sua Estante.");
    }
    setActive(result.id);
    setModal(null);
    history.replaceState(null, "", "/");
  }
  async function suggest(club: Club) {
    if (!requestedBook || !club.book || sending) return;
    setSending(true);
    try {
      const book = requestedBook;
      if (apiEnabled) {
        const saved = await fitilhoApi.suggestCandidate(club.id, {
          title: book.title,
          author: book.author,
          totalPages: book.totalPages,
          pitch: "",
          coverTheme: book.theme,
        });
        if (!saved) throw new ClubRequestError();
      }
      if (!apiEnabled) {
        const current: ReadingClub = {
          id: club.id,
          name: club.name,
          tagline: "",
          book: {
            title: club.book.title,
            author: club.book.author,
            totalPages: club.book.totalPages,
            coverTheme: club.book.theme,
            editionLabel: "Edição do clube",
          },
          currentPage: club.current_page,
          notes: [],
          candidates: club.candidates || [],
          completedBooks: [],
          createdAtIso: new Date().toISOString(),
        };
        const candidate: BookCandidate = {
          id: crypto.randomUUID(),
          title: book.title,
          author: book.author,
          totalPages: book.totalPages,
          pitch: "",
          coverTheme: book.theme,
          suggestedBy: name || "Você",
          voterIds: [],
          purchaseUrl: null,
          isAffiliateLink: false,
          createdAtIso: new Date().toISOString(),
        };
        if (
          !update({
            ...club,
            candidates: suggestBookCandidate(current, candidate).candidates,
          })
        )
          return;
      }
      setSuggested(club.id);
      notify("Livro indicado para a próxima leitura.");
    } catch {
      notify("Não foi possível indicar o livro.");
    } finally {
      setSending(false);
    }
  }
  const selected = clubs.find((item) => item.id === active);
  if (selected)
    return (
      <ClubWall
        key={selected.id}
        club={selected}
        update={update}
        notify={notify}
        back={() => setActive("")}
        onSyncBookToShelf={onSyncBookToShelf}
        initialTab={targetTab}
      />
    );
  return (
    <main className="fit-main">
      <h1>Clubes</h1>
      <p>Leia com amigos quando quiser.</p>
      {loading && <p role="status">Carregando…</p>}
      {apiEnabled && !loading && !session && (
        <section className="fit-empty fit-form">
          <h2>Entrar como convidado</h2>
          <label>
            Nome ou apelido
            <input
              maxLength={120}
              value={guestName}
              onChange={(event) => setGuestName(event.target.value)}
            />
          </label>
          <button
            className="fit-primary"
            disabled={!guestName.trim()}
            onClick={() => void guest()}
          >
            Entrar
          </button>
        </section>
      )}
      {(!apiEnabled || session) && (
        <>
          <div className="fit-actions club-hub-actions">
            <button className="fit-primary" onClick={() => setModal("create")}>
              + Novo clube
            </button>
            <button className="fit-secondary" onClick={() => setModal("join")}>
              Entrar com convite
            </button>
          </div>
          {!apiEnabled && (
            <p>
              Este clube fica neste navegador. Convites e reações compartilhadas
              precisam de conexão.
            </p>
          )}
          {clubs.length === 0 && <p>Comece um clube para ler junto.</p>}
          <div className="club-cards">
            {clubs.map((club) => (
              <button
                className="club-card-entry"
                key={club.id}
                onClick={() => {
                  setTargetTab("notes");
                  setActive(club.id);
                  window.scrollTo(0, 0);
                }}
              >
                {club.book && (
                  <Cover
                    title={club.book.title}
                    author={club.book.author}
                    theme={club.book.theme}
                  />
                )}
                <span>
                  <strong>{club.name}</strong>
                  <span>{club.book?.title}</span>
                  <span>
                    Você está na pág. {club.current_page}
                    {club.book ? ` de ${club.book.totalPages}` : ""}
                  </span>
                  {club.book && (
                    <span className="shelf-track">
                      <i
                        style={{
                          width: `${(club.current_page / club.book.totalPages) * 100}%`,
                        }}
                      />
                    </span>
                  )}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {requestedBook && (!apiEnabled || session) && !modal && (
        <Modal
          title="Levar para um clube"
          onClose={() => {
            clearRequestedBook();
            setSuggested("");
          }}
        >
          <div className="fit-form">
            <p>
              <strong>{requestedBook.title}</strong> · {requestedBook.author}
            </p>
            {suggested ? (
              <>
                <p>Indicação adicionada à votação.</p>
                <button
                  className="fit-primary"
                  onClick={() => {
                    setTargetTab("vote");
                    setActive(suggested);
                    setSuggested("");
                    clearRequestedBook();
                  }}
                >
                  Abrir votação do clube
                </button>
              </>
            ) : (
              <>
                {clubs.length > 0 && (
                  <>
                    <p>Indicar como próximo livro:</p>
                    {clubs.map((club) => (
                      <button
                        key={club.id}
                        className="fit-secondary"
                        disabled={sending}
                        onClick={() => void suggest(club)}
                      >
                        {club.name}
                      </button>
                    ))}
                  </>
                )}
                <button
                  className="fit-primary"
                  onClick={() => setModal("create")}
                >
                  Criar clube com este livro
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {modal === "create" && !adding && (
        <Modal title="Novo clube" onClose={() => setModal(null)}>
          <div className="fit-form club-modal">
            {requestedBook && (
              <p>
                Livro: {requestedBook.title} · {requestedBook.author}
              </p>
            )}
            <label>
              Nome do novo clube
              <input
                maxLength={120}
                value={clubName}
                onChange={(event) => setClubName(event.target.value)}
              />
            </label>
            <button
              className="fit-primary"
              disabled={!clubName.trim() || sending}
              onClick={() => {
                if (requestedBook) {
                  void create(requestedBook);
                  return;
                }
                setAdding(true);
              }}
            >
              {requestedBook ? "Criar clube com este livro" : "Escolher livro"}
            </button>
          </div>
        </Modal>
      )}
      {modal === "join" && (!apiEnabled || session) && (
        <Modal title="Entrar com convite" onClose={() => setModal(null)}>
          <div className="fit-form club-modal">
            <label>
              Código ou link de convite
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
            <button
              className="fit-primary"
              disabled={!code.trim() || !session}
              onClick={() => void join()}
            >
              Entrar no clube
            </button>
            {!apiEnabled && <p>Convites entre pessoas precisam de conexão.</p>}
          </div>
        </Modal>
      )}
      {adding && (
        <AddBook
          close={() => setAdding(false)}
          add={(book) => void create(book)}
        />
      )}
    </main>
  );
}
