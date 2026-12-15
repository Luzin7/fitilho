import { useShelfActions } from "@features/shelf/use-shelf-actions";
import { useCallback, useRef, useState } from "react";
import type { UserSession } from "@lib/api/types";
import type { RemoteSolo } from "@lib/api/index";
import type { PersonalBook, PersonalData } from "@features/shelf/model";
import type { ActivityQueue } from "@features/shelf/activity-queue";
import { useSyncRunners } from "@features/shelf/use-sync-runners";
import { useSoloSession } from "@features/shelf/use-solo-session";

const storageKey = "fitilho.personal.v1";
export function useSoloSync(
  initial: PersonalData,
  notify: (message: string) => void,
) {
  const [data, setData] = useState(initial);
  const dataRef = useRef(initial);
  const user = useRef<string | null>(null);
  const [sessionVersion, setSessionVersion] = useState(0);
  const [session, setSession] = useState<UserSession | null>(null);
  const [sessionChecked, setSessionChecked] = useState(false);
  const [connected, setConnected] = useState(false);
  const [activeOwner, setActiveOwner] = useState<string | null>(null);
  const remoteBooks = useRef(new Map<string, RemoteSolo>());
  const generation = useRef(0);
  const running = useRef(new Set<string>());
  const deleting = useRef(false);
  const activityQueue = useRef<ActivityQueue>({ promise: null, again: false });
  const activityDrain = useRef<() => void>(() => {});
  const save = useCallback(
    (next: PersonalData) => {
      try {
        localStorage.setItem(storageKey, JSON.stringify(next));
        dataRef.current = next;
        setData(next);
      } catch {
        notify("Não foi possível salvar neste navegador.");
      }
    },
    [notify],
  );
  const setBook = useCallback(
    (id: string, change: (book: PersonalBook) => PersonalBook) => {
      const current = dataRef.current;
      save({
        ...current,
        books: current.books.map((book) =>
          book.id === id ? change(book) : book,
        ),
      });
    },
    [save],
  );
  const { flushDeletions, flush, flushActivity } = useSyncRunners({
    user, dataRef, remoteBooks, generation, running, deleting,
    activityQueue, activityDrain, setSessionVersion, save, setBook, notify,
  });
  const { checkSession, logout } = useSoloSession({
    sessionVersion, setSessionVersion, setConnected, setActiveOwner, setData, setSession, setSessionChecked,
    user, dataRef, remoteBooks, generation, save, flush, flushDeletions, flushActivity, notify,
  });
  const { saveBook, checkInBook, saveGoal, editBook, deleteBook } = useShelfActions({
    user, dataRef, generation, save, setBook, flush, flushDeletions, flushActivity, notify,
  });
  return {
    data,
    save,
    saveBook,
    editBook,
    deleteBook,
    checkSession,
    logout,
    connected,
    session, setSession, sessionChecked,
    activeOwner,
    checkInBook,
    saveGoal,
  };
}
