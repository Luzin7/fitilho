import { useCallback, useEffect, type Dispatch, type RefObject, type SetStateAction } from "react";
import { apiBaseUrl } from "@config/env";
import { fitilhoApi } from "@engine";
import type { UserSession } from "@lib/api/types";
import type { RemoteSolo } from "@lib/api/index";
import type { PersonalData } from "@features/shelf/model";
import { clearOwnerData, persistLogoutData } from "@features/shelf/solo-sync";
import { reconcileShelf } from "@features/shelf/reconcile-shelf";
import { todayLocalDate } from "@features/shelf/activity";

type Options = {
  sessionVersion: number;
  setSession: Dispatch<SetStateAction<UserSession | null>>;
  setSessionChecked: Dispatch<SetStateAction<boolean>>;
  setSessionVersion: Dispatch<SetStateAction<number>>;
  setConnected: Dispatch<SetStateAction<boolean>>;
  setActiveOwner: Dispatch<SetStateAction<string | null>>;
  setData: Dispatch<SetStateAction<PersonalData>>;
  user: RefObject<string | null>;
  dataRef: RefObject<PersonalData>;
  remoteBooks: RefObject<Map<string, RemoteSolo>>;
  generation: RefObject<number>;
  save: (data: PersonalData) => void;
  flush: (id: string) => Promise<void>;
  flushDeletions: () => Promise<void>;
  flushActivity: () => Promise<void>;
  notify: (message: string) => void;
};

export function useSoloSession({
  sessionVersion, setSessionVersion, setConnected, setActiveOwner, setData, setSession, setSessionChecked,
  user, dataRef, remoteBooks, generation, save, flush, flushDeletions, flushActivity, notify,
}: Options) {
  const checkSession = useCallback(
    () => setSessionVersion((value) => value + 1),
    [],
  );
  const logout = useCallback(() => {
    generation.current++;
    const owner = user.current;
    user.current = null;
    if (owner) {
      const cleaned = clearOwnerData(dataRef.current, owner);
      dataRef.current = cleaned;
      setData(cleaned);
      try {
        persistLogoutData(cleaned, owner, localStorage);
      } catch {
        notify("Não foi possível remover os dados desta conta do navegador.");
      }
    }
    setConnected(false);
    setSession(null);
    setSessionChecked(true);
    setActiveOwner(null);
    remoteBooks.current.clear();
  }, [notify]);
  useEffect(() => {
    if (!apiBaseUrl() || !navigator.onLine) { setSessionChecked(true); return; }
    let live = true;
    const epoch = ++generation.current;
    void (async () => {
      const me = await fitilhoApi.me();
      if (!live || generation.current !== epoch) return;
      setSession(me);
      setSessionChecked(true);
      if (!me) {
        user.current = null;
        setConnected(false);
        setActiveOwner(null);
        remoteBooks.current.clear();
        return;
      }
      const remote = await fitilhoApi.solo();
      if (!live || generation.current !== epoch) return;
      if (!remote) {
        notify(
          "Não foi possível atualizar a estante online. Seus dados locais foram mantidos.",
        );
        return;
      }
      user.current = me.id;
      setConnected(true);
      setActiveOwner(me.id);
      remoteBooks.current = new Map(remote.map((row) => [row.id, row]));
      const activity = await fitilhoApi.soloActivity(
        Number(todayLocalDate().slice(0, 4)),
      );
      if (!live || generation.current !== epoch) return;
      const merged = reconcileShelf(dataRef.current, remote, activity, me.id);
      save(merged);
      const books = merged.books;
      void flushDeletions();
      for (const book of books.filter(
        (item) => item.syncPending && item.syncOwner === me.id,
      ))
        await flush(book.id);
      await flushActivity();
    })();
    return () => {
      live = false;
    };
  }, [sessionVersion, save, flush, flushDeletions, flushActivity, notify]);
  useEffect(() => {
    const online = () => checkSession();
    window.addEventListener("online", online);
    return () => window.removeEventListener("online", online);
  }, [checkSession]);
  return { checkSession, logout };
}
