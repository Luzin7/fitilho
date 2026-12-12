import { useEffect, useState } from "react";
import { Library } from "@ui/solo/Library";
import { BookPage } from "@ui/solo/BookPage";
import { AddBook } from "@ui/solo/AddBook";
import { ReceiptView } from "@ui/solo/ReceiptView";
import { Profile } from "@ui/solo/Profile";
import { Clubs } from "@ui/solo/Clubs";
import { activateUpdate, usePwa } from "@ui/solo/pwa";
import { LegalLinks, LegalPage, type LegalView } from "@ui/solo/LegalPage";
import { useSoloSync } from "@ui/solo/use-solo-sync";
import { todayLocalDate } from "@ui/solo/activity";
import {
  emptyData,
  isPersonalData,
  type PersonalBook,
  type PersonalData,
} from "@ui/solo/model";
type View = "estante" | "clubes" | "perfil" | "livro" | "ficha" | LegalView;
function viewFromPath(): View {
  if (location.pathname === "/privacidade") return "privacidade";
  if (location.pathname === "/termos") return "termos";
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
function Ribbon() {
  return (
    <svg
      width="22"
      height="29"
      viewBox="0 0 22 29"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3 2h16v24l-8-5-8 5V2Z"
        stroke="currentColor"
        strokeWidth="1.5"
      />
      <path d="M7 7h8M7 11h8" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}
function NavIcon({ name }: { name: "estante" | "clubes" | "perfil" }) {
  const paths = {
    estante: (
      <>
        <path d="M3 5.5c2.8-1.3 5.6-1.1 9 .6v13c-3.4-1.7-6.2-1.9-9-.6z" />
        <path d="M21 5.5c-2.8-1.3-5.6-1.1-9 .6v13c3.4-1.7 6.2-1.9 9-.6z" />
      </>
    ),
    clubes: (
      <>
        <circle cx="9" cy="8" r="3" />
        <path d="M3 19v-1a6 6 0 0 1 12 0v1zM16 5a3 3 0 0 1 0 6M17 13a5 5 0 0 1 4 5v1h-4" />
      </>
    ),
    perfil: (
      <>
        <circle cx="12" cy="8" r="3.5" />
        <path d="M4.5 20a7.5 7.5 0 0 1 15 0z" />
      </>
    ),
  };
  return (
    <svg
      aria-hidden="true"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {paths[name]}
    </svg>
  );
}
export default function App() {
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
    activeOwner,
    checkInBook,
    saveGoal,
  } = useSoloSync(initial.data, setNotice);
  const [view, setView] = useState<View>(viewFromPath);
  const [active, setActive] = useState<string | null>(null);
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
  return (
    <>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <header className="fit-header">
        <div>
          <button
            className="fit-brand"
            onClick={() => navigate("estante")}
            aria-label="Fitilho, ir para a estante"
          >
            <Ribbon />
            <span>fitilho</span>
          </button>
          <nav aria-label="Navegação principal">
            {(
              [
                { id: "estante", label: "Estante" },
                { id: "clubes", label: "Clubes" },
                { id: "perfil", label: "Perfil" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                aria-current={
                  (view === "livro" || view === "ficha" ? "estante" : view) ===
                  tab.id
                    ? "page"
                    : undefined
                }
                onClick={() => navigate(tab.id)}
              >
                {tab.label}
              </button>
            ))}
          </nav>
          {view !== "estante" && (
            <button className="fit-header-add" onClick={() => setAdding(true)}>
              + Novo livro
            </button>
          )}
        </div>
      </header>
      <div id="conteudo">
        {view === "estante" && (
          <Library
            data={data}
            connected={connected}
            activeOwner={activeOwner}
            checkIn={checkInBook}
            saveGoal={saveGoal}
            openClubs={() => navigate("clubes")}
            finish={(id) => {
              const found = data.books.find((item) => item.id === id);
              if (!found) return;
              saveBook({
                ...found,
                status: "finished",
                currentPage: found.totalPages,
                finishedAt: todayLocalDate(),
              });
              open(id);
            }}
            add={() => setAdding(true)}
            open={open}
            sample={sample}
          />
        )}{" "}
        {view === "livro" && book && (
          <BookPage
            key={book.id}
            book={book}
            readerName={data.name}
            save={update}
            edit={editBook}
            remove={() => {
              deleteBook(book.id);
              navigate("estante");
              setNotice("Livro removido da estante.");
            }}
            notify={setNotice}
            back={() => navigate("estante")}
            receipt={() => navigate("ficha")}
            friends={() => {
              navigate("clubes");
              setClubBook(book);
            }}
          />
        )}{" "}
        {view === "ficha" && book && (
          <ReceiptView
            book={book}
            name={data.name}
            back={() => navigate("livro")}
            notify={setNotice}
          />
        )}{" "}
        {view === "clubes" && (
          <Clubs
            onLogin={checkSession}
            name={data.name}
            notify={setNotice}
            requestedBook={clubBook}
            clearRequestedBook={() => setClubBook(null)}
            onSyncBookToShelf={syncClubBook}
            onSyncClubProgress={(clubBook, page) => {
              if (!clubBook) return;
              const found = data.books.find(
                (item) =>
                  item.title.trim().toLocaleLowerCase("pt-BR") ===
                    clubBook.title.trim().toLocaleLowerCase("pt-BR") &&
                  item.author.trim().toLocaleLowerCase("pt-BR") ===
                    clubBook.author.trim().toLocaleLowerCase("pt-BR"),
              );
              if (found && page > found.currentPage && page <= found.totalPages)
                void checkInBook({ id: found.id, page, body: "" });
            }}
          />
        )}{" "}
        {view === "perfil" && (
          <Profile
            data={data}
            activeOwner={activeOwner}
            saveGoal={saveGoal}
            openLibrary={() => navigate("estante")}
            save={save}
            notify={setNotice}
            onLogin={checkSession}
            onLogout={logout}
          />
        )}{" "}
        {(view === "privacidade" || view === "termos") && (
          <LegalPage page={view} back={() => navigate("perfil")} />
        )}
      </div>
      <footer className="app-legal-footer">
        <LegalLinks open={openLegal} />
      </footer>
      <nav className="fit-bottom" aria-label="Navegação móvel">
        {(
          [
            { id: "estante", label: "Estante" },
            { id: "clubes", label: "Clubes" },
            { id: "perfil", label: "Perfil" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            aria-current={
              (view === "livro" || view === "ficha" ? "estante" : view) ===
              tab.id
                ? "page"
                : undefined
            }
            onClick={() => navigate(tab.id)}
          >
            <NavIcon name={tab.id} />
            {tab.label}
          </button>
        ))}
      </nav>
      {pwa.isIos && !pwa.isStandalone && !iosDismissed && (
        <aside className="ios-install">
          <span>Tenha o Fitilho na Tela de Início.</span>
          <button className="fit-link" onClick={() => navigate("perfil")}>
            Como instalar
          </button>
          <button
            className="icon-button"
            aria-label="Dispensar convite de instalação"
            onClick={() => {
              setIosDismissed(true);
              try {
                localStorage.setItem("fitilho.ios-install-dismissed", "1");
              } catch {}
            }}
          >
            ×
          </button>
        </aside>
      )}
      {pwa.isOffline && (
        <div className="pwa-offline" role="status">
          Modo offline · suas leituras locais continuam salvas
        </div>
      )}
      {pwa.updateReady && (
        <div className="pwa-update" role="status">
          <span>Nova versão pronta</span>
          <button className="fit-secondary" onClick={activateUpdate}>
            Atualizar
          </button>
        </div>
      )}
      {notice && (
        <div className="fit-toast" role="status">
          {notice}
          <button aria-label="Fechar aviso" onClick={() => setNotice("")}>
            ×
          </button>
        </div>
      )}
      {adding && (
        <AddBook
          close={() => setAdding(false)}
          add={add}
          existingBooks={data.books}
          openExisting={open}
        />
      )}
    </>
  );
}
