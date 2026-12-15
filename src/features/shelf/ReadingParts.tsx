import { useEffect, useId, useState, type FormEvent } from "react";
import { Cover } from "@components/ui/Cover";
import { tones, type PersonalBook, type Tone } from "@features/shelf/model";

export type ReadingBook = Pick<
  PersonalBook,
  "title" | "author" | "theme" | "totalPages"
>;
export function ReadingHero({
  book,
  label,
  children,
}: {
  book: ReadingBook;
  label: string;
  children?: React.ReactNode;
}) {
  return (
    <div className="book-title">
      <Cover title={book.title} author={book.author} theme={book.theme} />
      <div>
        <span className="fit-kicker">{label}</span>
        <h1>{book.title}</h1>
        <p>{book.author}</p>
        {children}
      </div>
    </div>
  );
}
export function ReadingRuler({
  page,
  total,
  pins,
  onChange,
  milestone,
}: {
  page: number;
  total: number;
  pins: { page: number; locked: boolean; count?: number }[];
  onChange: (page: number) => void;
  milestone?: number;
}) {
  const id = useId();
  const [draft, setDraft] = useState(String(page));
  useEffect(() => setDraft(String(page)), [page]);
  function change(value: number) {
    if (!Number.isFinite(value)) {
      setDraft(String(page));
      return;
    }
    const next = Math.max(0, Math.min(total, Math.trunc(value)));
    setDraft(String(next));
    onChange(next);
  }
  return (
    <section className="page-ritual">
      <div className="page-heading">
        <label htmlFor={id}>
          pág.{" "}
          <input
            id={id}
            type="number"
            min="0"
            max={total}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => change(draft === "" ? page : Number(draft))}
            onKeyDown={(event) => {
              if (event.key === "Enter") event.currentTarget.blur();
            }}
          />
        </label>
        <span>de {total}</span>
        <strong>{Math.round((page / total) * 100)}%</strong>
      </div>
      <div className="editorial-ruler">
        <div className="editorial-ruler-track" aria-hidden="true">
          <span
            className="editorial-ruler-fill"
            style={{ width: `${Math.min(100, (page / total) * 100)}%` }}
          />
          <span
            className="editorial-ruler-thumb"
            style={{ left: `${Math.min(100, (page / total) * 100)}%` }}
          />
          {Array.from({ length: 11 }, (_, i) => (
            <i key={i} style={{ left: `${i * 10}%` }} />
          ))}
          {milestone != null && (
            <span
              className="milestone-pin"
              title={`Marco na página ${milestone}`}
              style={{ left: `${Math.min(100, (milestone / total) * 100)}%` }}
            />
          )}
          {pins.map((pin, i) => (
            <span
              key={`${pin.page}-${i}`}
              className={pin.locked ? "pin locked" : "pin"}
              title={`Página ${pin.page} · ${pin.count || 1} ${(pin.count || 1) === 1 ? "anotação" : "anotações"}`}
              style={{ left: `${Math.min(100, (pin.page / total) * 100)}%` }}
            />
          ))}
        </div>
        <input
          type="range"
          min="0"
          max={total}
          value={page}
          aria-label="Página atual da leitura"
          aria-valuetext={`Página ${page} de ${total}`}
          onChange={(event) => change(Number(event.target.value))}
        />
      </div>
      <div className="page-ends">
        <span>Começo</span>
        <span>Fim do livro</span>
      </div>
      <div className="ruler-footer">
        <p>
          {page >= total
            ? "Leitura concluída!"
            : total - page === 1
              ? "Falta 1 página para o fim."
              : "Faltam " + (total - page) + " páginas para o fim."}
        </p>
        {page < total && (
          <div className="page-shortcuts">
            {[1, 5, 10].map((delta) => (
              <button key={delta} onClick={() => change(page + delta)}>
                +{delta}
              </button>
            ))}
          </div>
        )}
      </div>
      {pins.length > 0 && (
        <small className="ruler-legend">
          Pinos indicam páginas com anotações.
        </small>
      )}
    </section>
  );
}
export function MarginComposer({
  page,
  onSave,
  allowQuote = true,
}: {
  page: number;
  onSave: (
    body: string,
    tone: Tone | null,
    quote: boolean,
  ) => Promise<boolean> | boolean;
  allowQuote?: boolean;
}) {
  const id = useId();
  const [body, setBody] = useState("");
  const [tone, setTone] = useState<Tone | null>(null);
  const [quote, setQuote] = useState(false);
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!body.trim() || busy || page < 1) return;
    setBusy(true);
    try {
      if (!(await onSave(body.trim(), tone, quote))) return;
      setBody("");
      setTone(null);
      setQuote(false);
    } finally {
      setBusy(false);
    }
  }
  return (
    <form className="margin-editor" onSubmit={(event) => void submit(event)}>
      <label htmlFor={id}>Anotar na pág. {page}</label>
      <textarea
        id={id}
        value={body}
        maxLength={2000}
        onChange={(event) => setBody(event.target.value)}
        placeholder="O que chamou sua atenção nesta página? Escreva sua nota aqui..."
      />
      <div className="tone-row" aria-label="Tom opcional">
        {tones.map((item) => (
          <button
            type="button"
            key={item}
            className="tone"
            aria-pressed={tone === item}
            onClick={() => setTone(tone === item ? null : item)}
          >
            {item}
          </button>
        ))}
      </div>
      <div className="fit-actions">
        {allowQuote && (
          <button
            type="button"
            className="quote-pill"
            data-active={quote}
            aria-pressed={quote}
            onClick={() => setQuote(!quote)}
          >
            Trecho do livro
          </button>
        )}
        <button
          className="fit-primary"
          disabled={!body.trim() || busy || page < 1}
        >
          Guardar nota
        </button>
      </div>
      {page < 1 && <p>Avance para a página 1 para registrar uma nota.</p>}
    </form>
  );
}
export function LockedNote({
  page,
  count = 1,
}: {
  page: number;
  count?: number;
}) {
  const widths = [79, 57, 70].map(
    (value, index) => `${value - ((page * (index + 3)) % 13)}%`,
  );
  return (
    <article
      className="editorial-locked"
      aria-label={`Spoiler travado. Destrava na página ${page}`}
    >
      <div aria-hidden="true">
        {widths.map((width, index) => (
          <div key={index} style={{ width }} />
        ))}
      </div>
      <small>
        Destrava na pág. {page}
        {count > 1 ? ` · ${count} notas` : ""}
      </small>
    </article>
  );
}
