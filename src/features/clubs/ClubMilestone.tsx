import type { useClubWall } from "@features/clubs/use-club-wall";
import { milestoneText } from "@features/clubs/club-storage";

type Props = Pick<ReturnType<typeof useClubWall>,
  "milestone" | "targetPage" | "setTargetPage" | "targetDate" | "setTargetDate" | "saveMilestone"
> & { page: number; totalPages: number; myRole?: "owner" | "member" };

export function ClubMilestone({
  myRole, milestone, targetPage, setTargetPage, targetDate, setTargetDate, saveMilestone, page, totalPages,
}: Props) {
  return (
          <section className="milestone">
            <details>
              <summary>
                Marco de leitura{" "}
                {milestone
                  ? `· Até ${milestone.targetDate.split("-").reverse().slice(0, 2).join("/")} · pág. ${milestone.targetPage}`
                  : "· opcional"}
              </summary>
              {milestone && (
                <p>{milestoneText(page, milestone.targetPage)}</p>
              )}
              {myRole === "owner" && <div className="fit-actions">
                <label>
                  Página
                  <input
                    type="number"
                    min="1"
                    max={totalPages}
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
                    className="fit-secondary is-danger"
                    onClick={() => void saveMilestone(true)}
                  >
                    Limpar marco
                  </button>
                )}
              </div>}
            </details>
          </section>
  );
}
