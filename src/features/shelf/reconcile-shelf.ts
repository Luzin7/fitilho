import type { RemoteSolo } from "@lib/api/index";
import type { SoloActivityResponse } from "@shared/types/activity";
import type { PersonalData } from "@features/shelf/model";
import { mergeShelves } from "@features/shelf/solo-sync";
import { goalForOwner, goalKey, ownerMatches, type ActivityLog } from "@features/shelf/activity";

export function reconcileShelf(
  local: PersonalData,
  remote: RemoteSolo[],
  activity: SoloActivityResponse | null,
  owner: string,
): PersonalData {
  const books = mergeShelves({
    local: local.books,
    remote,
    owner,
    deletedSoloIds: (local.deletedSoloIds || []).filter(
      (id) => local.deletedSoloOwners?.[id] === owner,
    ),
  });
  const ids = new Set(
    (local.progressLogs || [])
      .filter((log) => ownerMatches(log, owner))
      .map((log) => log.id),
  );
  const remoteLogs: ActivityLog[] = (activity?.progressLogs || [])
    .filter((log) => !ids.has(log.id))
    .map((log) => ({
      ...log,
      bookId:
        books.find((book) => book.remoteId === log.soloReadingId)?.id ||
        null,
      remoteSoloId: log.soloReadingId || undefined,
      syncOwner: owner,
    }));
  const localGoal = activity
    ? goalForOwner(local.goals || {}, activity.year, owner)
    : undefined;
  const remoteGoal = activity?.goal;
  const goal = localGoal?.syncPending
    ? localGoal
    : remoteGoal && localGoal && localGoal.updatedAt >= remoteGoal.updatedAt
      ? localGoal
      : remoteGoal
        ? { ...remoteGoal, syncOwner: owner }
        : undefined;
  const goals = { ...local.goals };
  if (localGoal) {
    for (const [key, value] of Object.entries(goals)) {
      if (value === localGoal) delete goals[key];
    }
  }
  const merged = {
    ...local,
    books,
    progressLogs: [...(local.progressLogs || []), ...remoteLogs],
    goals: goal
      ? {
          ...goals,
          [goalKey(goal.year, owner)]: { ...goal, syncOwner: owner },
        }
      : goals,
  };
  return merged;
}
