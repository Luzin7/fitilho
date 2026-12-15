import { LockedNote } from "@features/shelf/ReadingParts";
import { reactions } from "@features/clubs/club-storage";
import type { useClubWall } from "@features/clubs/use-club-wall";

type Props = Pick<ReturnType<typeof useClubWall>,
  "localFilter" | "setLocalFilter" | "unlocked" | "locked" | "revealed" | "react"
>;

export function LocalClubTimeline({ localFilter, setLocalFilter, unlocked, locked, revealed, react }: Props) {
  return (
            <section className="timeline">
              <div className="fit-section">
                <h2>Anotações do clube</h2>
              </div>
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
                    aria-pressed={localFilter === value}
                    onClick={() => setLocalFilter(value)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {unlocked.length === 0 && locked.length === 0 && (
                <p>
                  Marque sua página atual, deixe a primeira nota e compartilhe o
                  convite.
                </p>
              )}
              {(localFilter === "locked" ? [] : unlocked).map((note) => (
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
              {(localFilter === "notes" ? [] : locked).map((note, index) => (
                <LockedNote
                  key={`${note.page}-${index}`}
                  page={note.page}
                  count={note.count}
                />
              ))}
            </section>
  );
}
