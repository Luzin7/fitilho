import { useEffect, useRef, useState, type FormEvent } from "react";
import {
  addReadingNote,
  incrementNoteReaction,
  partitionByPage,
} from "@engine";
import { MOOD_PRESETS, TROPE_PRESETS } from "@shared/constants/presets";
import type {
  NoteMoodId,
  ReaderProfile,
  ReadingClub,
  ReadingNote,
} from "@shared/types/club";
import { SealIcon } from "@ui/components/Icons";
import { Cover } from "@ui/components/Cover";
import { Modal } from "@ui/components/Modal";
const moods: Record<NoteMoodId, string> = {
  surto: "Surtando",
  riso: "Rindo",
  lagrima: "Chorei",
  teoria: "Teoria",
  citacao: "Favorito",
};
function redactionPattern(seed: string): number[][] {
  let hash = 2166136261;
  for (const char of seed)
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
  return Array.from({ length: 2 + (hash % 2) }, (_, row) =>
    Array.from(
      { length: 2 + ((hash >>> (row + 2)) % 2) },
      (_, column) => 14 + ((hash >>> ((row * 3 + column * 5) % 24)) % 23),
    ),
  );
}
function NoteCard({
  note,
  unlocked,
  recent,
  currentPage,
  onReact,
}: {
  note: ReadingNote;
  unlocked: boolean;
  recent: boolean;
  currentPage: number;
  onReact: (key: "surtei" | "ri" | "chorei") => void;
}) {
  if (!unlocked) {
    const distance = note.page - currentPage;
    return (
      <article
        className={`note locked ${distance <= 25 ? "imminent" : "distant"}`}
        aria-label={`Anotação de ${note.authorName} em sigilo. Libera na página ${note.page}, ${distance === 1 ? "falta 1 página" : `faltam ${distance} páginas`}.`}
      >
        <div className="note-meta">
          <span className="folio">pág. {note.page}</span>
          <strong>{note.authorName}</strong>
        </div>
        <div className="redactions" aria-hidden="true">
          {redactionPattern(`${note.id}:${note.page}`).map((row, index) => (
            <div className="redaction-row" key={index}>
              {row.map((width, column) => (
                <span key={column} style={{ width: `${width}%` }} />
              ))}
            </div>
          ))}
        </div>
        <p className="seal-label">
          <SealIcon /> Sigilo até a pág. {note.page} ·{" "}
          {distance === 1 ? "falta 1 pág." : `faltam ${distance} págs.`}
        </p>
      </article>
    );
  }
  return (
    <article className={`note ${recent ? "revealed" : ""}`}>
      <div className="note-meta">
        <span className="folio">pág. {note.page}</span>
        <div>
          <strong>{note.authorName}</strong>
          <small>{note.authorHandle}</small>
        </div>
        <span className="mood">{moods[note.mood]}</span>
      </div>
      {recent && <span className="new-badge">Revelado agora</span>}
      <p className="note-body">{note.body}</p>
      {note.tropes.length > 0 && (
        <p className="marginalia">{note.tropes.join(" · ")}</p>
      )}
      <div className="reactions">
        {(
          [
            { key: "surtei", label: "Surtei" },
            { key: "ri", label: "Ri" },
            { key: "chorei", label: "Chorei" },
          ] as const
        ).map((item) => (
          <button key={item.key} onClick={() => onReact(item.key)}>
            {item.label} {note.reactions[item.key]}
          </button>
        ))}
      </div>
    </article>
  );
}
function AddNote({
  club,
  reader,
  onClose,
  onSave,
}: {
  club: ReadingClub;
  reader: ReaderProfile;
  onClose: () => void;
  onSave: (club: ReadingClub) => void;
}) {
  const [name, setName] = useState(reader.displayName);
  const [page, setPage] = useState(club.currentPage);
  const [mood, setMood] = useState<NoteMoodId>("surto");
  const [body, setBody] = useState("");
  const [tropes, setTropes] = useState<string[]>([]);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    if (
      !name.trim() ||
      !body.trim() ||
      !Number.isInteger(page) ||
      page < 0 ||
      page > club.book.totalPages
    ) {
      setError("Preencha nome, texto e uma página válida.");
      return;
    }
    try {
      const note: ReadingNote = {
        id: crypto.randomUUID(),
        page,
        authorName: name.trim(),
        authorHandle: reader.handle,
        mood,
        body: body.trim(),
        tropes,
        reactions: { surtei: 0, ri: 0, chorei: 0 },
        createdAtIso: new Date().toISOString(),
      };
      onSave(addReadingNote(club, note));
      onClose();
    } catch {
      setError("Não foi possível registrar. Confira os campos.");
    }
  }
  return (
    <Modal title={`Registrar surto · pág. ${page}`} onClose={onClose}>
      <form onSubmit={submit} className="form">
        <label>
          Seu nome ou apelido
          <input
            value={name}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            required
          />
        </label>
        <label>
          Página do surto
          <input
            type="number"
            min="0"
            max={club.book.totalPages}
            value={page}
            onChange={(event) => setPage(Number(event.target.value))}
            required
          />
        </label>
        <fieldset>
          <legend>Clima do momento</legend>
          <div className="chips">
            {MOOD_PRESETS.map((item) => (
              <button
                type="button"
                className={mood === item ? "chip selected" : "chip"}
                aria-pressed={mood === item}
                key={item}
                onClick={() => setMood(item)}
              >
                {moods[item]}
              </button>
            ))}
          </div>
        </fieldset>
        <label>
          O que aconteceu sem pena de spoiler?
          <textarea
            maxLength={2000}
            value={body}
            onChange={(event) => setBody(event.target.value)}
            required
            placeholder="Seu surto fica protegido até esta página."
          />
        </label>
        <fieldset>
          <legend>Tropos</legend>
          <div className="chips">
            {TROPE_PRESETS.map((item) => (
              <button
                type="button"
                key={item}
                className={tropes.includes(item) ? "chip selected" : "chip"}
                aria-pressed={tropes.includes(item)}
                onClick={() =>
                  setTropes((current) =>
                    current.includes(item)
                      ? current.filter((value) => value !== item)
                      : [...current, item],
                  )
                }
              >
                {item}
              </button>
            ))}
          </div>
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary" type="submit">
          Publicar com trava na pág. {page}
        </button>
      </form>
    </Modal>
  );
}
export function Wall({
  club,
  reader,
  onChange,
  onPage,
  recent,
  onVote,
}: {
  club: ReadingClub;
  reader: ReaderProfile;
  onChange: (club: ReadingClub) => void;
  onPage: (page: number) => void;
  recent: string[];
  onVote: () => void;
}) {
  const data = partitionByPage(club);
  const [modal, setModal] = useState(false);
  const [filter, setFilter] = useState<"todos" | "abertos" | "travados">(
    "todos",
  );
  const [moodFilter, setMoodFilter] = useState<NoteMoodId | "todos">("todos");
  const rulerRef = useRef<HTMLElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const element = rulerRef.current;
    if (!element) return;
    const observer = new IntersectionObserver(
      ([entry]) =>
        setCompact(!entry.isIntersecting && entry.boundingClientRect.top < 0),
      { threshold: 0 },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  const notes = [...club.notes]
    .sort((a, b) => a.page - b.page)
    .filter(
      (note) =>
        filter === "todos" ||
        (filter === "abertos"
          ? note.page <= club.currentPage
          : note.page > club.currentPage),
    )
    .filter(
      (note) =>
        moodFilter === "todos" ||
        (note.page <= club.currentPage && note.mood === moodFilter),
    );
  return (
    <div className="wall-layout">
      <aside className="wall-aside">
        <div className="book-feature">
          <Cover
            title={club.book.title}
            author={club.book.author}
            theme={club.book.coverTheme}
            edition={club.book.editionLabel}
          />
          <div>
            <h1>{club.book.title}</h1>
            <p>{club.book.author}</p>
            <span className="book-club">{club.name}</span>
          </div>
        </div>
        <section className="ruler paper" ref={rulerRef}>
          <div className="section-line">
            <div>
              <h2>
                Página {club.currentPage} <span>de {club.book.totalPages}</span>
              </h2>
            </div>
            <strong className="progress-number">{data.progressPercent}%</strong>
          </div>
          <div className="ruler-track-wrap">
            <div className="ruler-track" />
            <div
              className="ruler-progress"
              style={{
                width: `${(club.currentPage / club.book.totalPages) * 100}%`,
              }}
            />
            {[0, 25, 50, 75, 100].map((tick) => (
              <span
                className="ruler-mark"
                key={tick}
                style={{ left: `${tick}%` }}
              />
            ))}
            {[...new Set(club.notes.map((note) => note.page))].map((page) => (
              <span
                key={page}
                aria-hidden="true"
                className={`ruler-pin ${page <= club.currentPage ? "open" : page === data.nextCluster?.nextPage ? "next" : ""}`}
                style={{ left: `${(page / club.book.totalPages) * 100}%` }}
              />
            ))}
            <span
              className="ruler-thumb"
              style={{
                left: `${(club.currentPage / club.book.totalPages) * 100}%`,
              }}
            />
            <input
              id="page-ruler"
              type="range"
              min="0"
              max={club.book.totalPages}
              value={club.currentPage}
              aria-label="Página atual da leitura"
              aria-valuetext={`Página ${club.currentPage} de ${club.book.totalPages}, ${data.unlockedNotes.length} surtos revelados, ${data.lockedNotes.length} em sigilo`}
              onChange={(event) => onPage(Number(event.target.value))}
            />
          </div>
          <div className="ruler-ends">
            <span>pág. 0</span>
            {[25, 50, 75].map((percent) => (
              <button
                key={percent}
                aria-label={`Ir para ${percent}% do livro`}
                onClick={() =>
                  onPage(Math.round((club.book.totalPages * percent) / 100))
                }
              >
                {percent}%
              </button>
            ))}
            <span>pág. {club.book.totalPages}</span>
          </div>
          <div className="step-buttons">
            {[-10, -1, 1, 10].map((delta) => (
              <button
                key={delta}
                disabled={
                  delta < 0
                    ? club.currentPage === 0
                    : club.currentPage === club.book.totalPages
                }
                onClick={() => onPage(club.currentPage + delta)}
              >
                {delta > 0 ? "+" : ""}
                {delta}
              </button>
            ))}
          </div>
          <p className="ruler-summary">
            {data.unlockedNotes.length} destravados <span>·</span>{" "}
            {data.lockedNotes.length} travados à frente
          </p>
          {data.nextCluster ? (
            <p className="next-unlock">
              Faltam <strong>{data.nextCluster.pagesUntilNext} páginas</strong>{" "}
              para o próximo surto (pág. {data.nextCluster.nextPage}).
            </p>
          ) : (
            <p className="next-unlock">
              Todos os surtos deste livro já foram destravados.
            </p>
          )}
          <button
            className="button primary full"
            onClick={() => setModal(true)}
          >
            Registrar meu surto na pág. {club.currentPage}
          </button>
        </section>
        {data.isNextBookVoteOpen && (
          <div className="vote-callout">
            Você chegou a 80% do livro! Já pode escolher a próxima leitura.{" "}
            <button className="text-button" onClick={onVote}>
              Votar agora
            </button>
          </div>
        )}
      </aside>
      {compact && (
        <div className="compact-ruler">
          <strong>
            pág. {club.currentPage}/{club.book.totalPages}
          </strong>
          <span className="compact-track">
            <span
              style={{
                width: `${(club.currentPage / club.book.totalPages) * 100}%`,
              }}
            />
          </span>
          <button
            aria-label="Voltar uma página"
            disabled={club.currentPage === 0}
            onClick={() => onPage(club.currentPage - 1)}
          >
            −1
          </button>
          <button
            aria-label="Avançar uma página"
            disabled={club.currentPage === club.book.totalPages}
            onClick={() => onPage(club.currentPage + 1)}
          >
            +1
          </button>
          <button
            onClick={() =>
              rulerRef.current?.scrollIntoView({
                behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
                  ? "auto"
                  : "smooth",
              })
            }
          >
            Régua
          </button>
        </div>
      )}
      <section className="feed">
        <div className="feed-header">
          <div>
            <h2>Mural de surtos</h2>
            <p>Seu espaço seguro para sentir tudo.</p>
          </div>
          <span className="count-stamp">
            {club.notes.length}
            <small>surtos</small>
          </span>
        </div>
        <div className="filters" aria-label="Filtrar surtos">
          {(
            [
              { key: "todos", label: "Todos" },
              { key: "abertos", label: "Destravados" },
              { key: "travados", label: "Travados" },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              className={filter === item.key ? "active" : ""}
              aria-pressed={filter === item.key}
              onClick={() => setFilter(item.key)}
            >
              {item.label}{" "}
              {item.key === "todos"
                ? club.notes.length
                : item.key === "abertos"
                  ? data.unlockedNotes.length
                  : data.lockedNotes.length}
            </button>
          ))}
        </div>
        <label className="mood-filter">
          Filtrar por clima
          <select
            value={moodFilter}
            onChange={(event) =>
              setMoodFilter(event.target.value as NoteMoodId | "todos")
            }
          >
            <option value="todos">Todos os climas</option>
            {MOOD_PRESETS.map((item) => (
              <option key={item} value={item}>
                {moods[item]}
              </option>
            ))}
          </select>
        </label>
        {!notes.length && (
          <div className="empty paper">
            <p>
              Nenhum surto corresponde ao filtro. Registre um surto ou escolha
              outro filtro.
            </p>
            <button className="button secondary" onClick={() => setModal(true)}>
              Registrar surto
            </button>
          </div>
        )}
        <div className="note-list">
          {notes.map((note) => (
            <NoteCard
              key={note.id}
              note={note}
              unlocked={note.page <= club.currentPage}
              recent={recent.includes(note.id)}
              currentPage={club.currentPage}
              onReact={(key) =>
                onChange(incrementNoteReaction(club, note.id, key))
              }
            />
          ))}
        </div>
      </section>
      {modal && (
        <AddNote
          club={club}
          reader={reader}
          onClose={() => setModal(false)}
          onSave={onChange}
        />
      )}
    </div>
  );
}
