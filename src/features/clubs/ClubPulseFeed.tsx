import { useEffect, useState } from "react";
import { fitilhoApi } from "@engine";
import type {
  ClubDetailPulseItem,
  ClubPulseFilter,
  ClubDetailPulseResult,
} from "@shared/types/activity";
import { LockedNote } from "@features/shelf/ReadingParts";

export function ClubPulseItems({
  items,
  page,
  react,
}: {
  items: ClubDetailPulseItem[];
  page: number;
  react?: (id: string, kind: "senti_igual" | "boa_leitura" | "marquei") => void;
}) {
  return (
    <>
      {items.map((item) => {
        if (item.type === "club_progress")
          return (
            <article key={item.id}>
              <p>
                {item.memberName} chegou à pág. {item.page}.
              </p>
            </article>
          );
        if (item.locked || item.page > page)
          return <LockedNote key={item.id} page={item.page} count={1} />;
        return (
          <article key={item.id}>
            <small>
              {item.authorName} · pág. {item.page}
            </small>
            <p>{item.body}</p>
            <div className="tone-row">
              {(
                [
                  ["senti_igual", "Senti igual"],
                  ["boa_leitura", "Boa leitura"],
                  ["marquei", "Marquei"],
                ] as const
              ).map(([kind, label]) => (
                <button
                  key={kind}
                  className="tone"
                  aria-pressed={item.myReactions?.includes(kind) || false}
                  onClick={() => react?.(item.id, kind)}
                >
                  {label}
                  {item.reactions?.[kind] ? ` ${item.reactions[kind]}` : ""}
                </button>
              ))}
            </div>
          </article>
        );
      })}
    </>
  );
}
export function ClubPulseFeed({
  id,
  page,
  version,
}: {
  id: string;
  page: number;
  version: number;
}) {
  const [filter, setFilter] = useState<ClubPulseFilter>("all");
  const [result, setResult] = useState<ClubDetailPulseResult | null>(null);
  const [revision, setRevision] = useState(0);
  const [reactionError, setReactionError] = useState(false);
  useEffect(() => {
    let live = true;
    void fitilhoApi.clubDetailPulse(id, filter).then((value) => {
      if (live) setResult(value);
    });
    return () => {
      live = false;
    };
  }, [id, page, filter, revision, version]);
  async function react(
    noteId: string,
    kind: "senti_igual" | "boa_leitura" | "marquei",
  ) {
    setReactionError(false);
    if (!(await fitilhoApi.react(id, noteId, kind))) {
      setReactionError(true);
      return;
    }
    setRevision((value) => value + 1);
  }
  return (
    <section className="timeline">
      <h2>Pulso e anotações</h2>
      <div className="club-pulse-filters">
        {(
          [
            ["all", "Tudo"],
            ["notes", "Só notas"],
            ["locked", "Trancadas"],
          ] as const
        ).map(([value, label]) => (
          <button
            key={value}
            className="tone"
            aria-pressed={filter === value}
            onClick={() => setFilter(value)}
          >
            {label}
            {value === "locked" && result?.ok
              ? ` (${result.counts.lockedNotes})`
              : ""}
          </button>
        ))}
      </div>
      {reactionError && (
        <p role="alert">Não foi possível registrar sua reação.</p>
      )}
      {!result && <p role="status">Carregando…</p>}
      {result && !result.ok && (
        <div role="alert">
          <p>
            {result.reason === "unauthorized"
              ? "Sua sessão terminou. Entre novamente para ver o pulso."
              : result.reason === "forbidden"
                ? "Você não tem acesso ao pulso deste clube."
                : "Não foi possível carregar o pulso do clube. Verifique sua conexão."}
          </p>
          <button
            className="fit-secondary"
            onClick={() => setRevision((value) => value + 1)}
          >
            Tentar novamente
          </button>
        </div>
      )}
      {result?.ok && (
        <>
          {result.items.length === 0 && <p>Nenhuma atividade neste filtro.</p>}
          <ClubPulseItems
            items={result.items}
            page={page}
            react={(noteId, kind) => void react(noteId, kind)}
          />
        </>
      )}
    </section>
  );
}
