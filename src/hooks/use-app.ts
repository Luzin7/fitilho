import { useEffect, useState } from "react";
import { usePwa } from "@hooks/use-pwa";
import { useSoloSync } from "@features/shelf/use-solo-sync";
import { emptyData, isPersonalData, type PersonalBook, type PersonalData } from "@features/shelf/model";
import type { LegalView } from "@features/profile/LegalPage";
import type { AppView } from "@components/layout/app-view";

type View = AppView;
function viewFromPath(): View {
  if (location.pathname === "/privacidade") return "privacidade";
  if (location.pathname === "/termos") return "termos";
  if (new URLSearchParams(location.search).get("tab") === "perfil")
    return "perfil";
  if (
    location.pathname.startsWith("/join/") ||
    new URLSearchParams(location.search).get("tab") === "clubes"
  )
    return "clubes";
  return "estante";
}
const key = "fitilho.personal.v1";
function load(): { data: PersonalData; error: string } {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return { data: emptyData, error: "" };
    const parsed: unknown = JSON.parse(raw);
    if (isPersonalData(parsed)) return { data: parsed, error: "" };
    return {
      data: emptyData,
      error:
        "Não foi possível abrir as leituras salvas. Importe uma cópia para recuperá-las.",
    };
  } catch {
    return {
      data: emptyData,
      error: "Não foi possível acessar as leituras neste navegador.",
    };
  }
}
export function useApp() {
  const pwa = usePwa();
  const [iosDismissed, setIosDismissed] = useState(() => {
    try {
      return localStorage.getItem("fitilho.ios-install-dismissed") === "1";
    } catch {
      return false;
    }
  });
  const [initial] = useState(load);
  const [notice, setNotice] = useState(initial.error);
  const {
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
  } = useSoloSync(initial.data, setNotice);
  const [view, setView] = useState<View>(viewFromPath);
  const [requestedClubId, setRequestedClubId] = useState(() =>
    new URLSearchParams(location.search).get("club"),
  );
  const [active, setActive] = useState<string | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [clubBook, setClubBook] = useState<PersonalBook | null>(null);
  const book = data.books.find((item) => item.id === active);
  useEffect(() => {
    document.documentElement.dataset.theme = data.theme;
    document
      .querySelector("meta[name=theme-color]")
      ?.setAttribute("content", data.theme === "night" ? "#141210" : "#F7F3EA");
  }, [data.theme]);
  useEffect(() => {
    const onPop = () => {
      setClubBook(null);
      setView(viewFromPath());
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    function receive(event: MessageEvent) {
      if (event.data?.type !== "FITILHO_OPEN_CLUB") return;
      const value =
        typeof event.data.url === "string" ? event.data.url : "/?tab=clubes";
      let url: URL;
      try {
        url = new URL(value, location.origin);
      } catch {
        return;
      }
      if (url.origin !== location.origin) return;
      const tab = url.searchParams.get("tab");
      setRequestedClubId(
        url.searchParams.get("club") ||
          (typeof event.data.clubId === "string" ? event.data.clubId : null),
      );
      setView(tab === "perfil" ? "perfil" : "clubes");
    }
    navigator.serviceWorker.addEventListener("message", receive);
    return () =>
      navigator.serviceWorker.removeEventListener("message", receive);
  }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(""), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  function open(id: string) {
    setActive(id);
    setView("livro");
    window.scrollTo(0, 0);
  }
  function add(next: PersonalBook) {
    saveBook(next);
    setAdding(false);
    open(next.id);
  }
  function update(next: PersonalBook) {
    saveBook(next);
  }
  function syncClubBook(
    book: Pick<
      PersonalBook,
      "title" | "author" | "totalPages" | "currentPage" | "theme"
    >,
  ) {
    const existing = data.books.find(
      (item) =>
        item.title.trim().toLocaleLowerCase("pt-BR") ===
          book.title.trim().toLocaleLowerCase("pt-BR") &&
        item.author.trim().toLocaleLowerCase("pt-BR") ===
          book.author.trim().toLocaleLowerCase("pt-BR"),
    );
    if (existing) return;
    saveBook({
      ...book,
      id: crypto.randomUUID(),
      notes: [],
      createdAt: new Date().toISOString(),
    });
  }
  function sample() {
    add({
      id: crypto.randomUUID(),
      title: "Memórias Póstumas de Brás Cubas",
      author: "Machado de Assis",
      totalPages: 304,
      currentPage: 48,
      theme: "noturno_tinta",
      notes: [],
      createdAt: new Date().toISOString(),
    });
  }
  function navigate(next: View) {
    setClubBook(null);
    if (location.pathname === "/privacidade" || location.pathname === "/termos")
      history.pushState(null, "", "/");
    setView(next);
    window.scrollTo(0, 0);
  }
  function openLegal(page: LegalView) {
    history.pushState(null, "", `/${page}`);
    setClubBook(null);
    setView(page);
    window.scrollTo(0, 0);
  }
  return {
    pwa, iosDismissed, setIosDismissed, notice, setNotice, data, save, saveBook,
    editBook, deleteBook, checkSession, logout, connected, session, setSession, sessionChecked, authOpen, setAuthOpen, activeOwner, checkInBook,
    saveGoal, view, setRequestedClubId, adding, setAdding, clubBook, setClubBook,
    book, open, add, update, syncClubBook, sample, navigate, openLegal, requestedClubId,
  };
}
