import { AuthModal } from "@components/ui/AuthModal";
import { useApp } from "@hooks/use-app";
import { AppHeader } from "@components/layout/AppHeader";
import { BottomNav } from "@components/layout/BottomNav";
import { PwaBanners } from "@components/layout/PwaBanners";
import { Library } from "@features/shelf/Library";
import { BookPage } from "@features/shelf/BookPage";
import { AddBook } from "@features/shelf/AddBook";
import { ReceiptView } from "@features/shelf/ReceiptView";
import { Profile } from "@features/profile/Profile";
import { Clubs } from "@features/clubs/Clubs";
import { LegalLinks, LegalPage } from "@features/profile/LegalPage";
import { todayLocalDate } from "@features/shelf/activity";

export default function App() {
  const {
    pwa, iosDismissed, setIosDismissed, notice, setNotice, data, save, saveBook,
    editBook, deleteBook, checkSession, logout, connected, session, setSession, sessionChecked, authOpen, setAuthOpen, activeOwner, checkInBook,
    saveGoal, view, setRequestedClubId, adding, setAdding, clubBook, setClubBook,
    book, open, add, update, syncClubBook, sample, navigate, openLegal, requestedClubId,
  } = useApp();
  return (
    <>
      <a className="skip-link" href="#conteudo">
        Pular para o conteúdo
      </a>
      <AppHeader view={view} navigate={navigate} add={() => setAdding(true)} session={session} sessionChecked={sessionChecked} openAuth={() => setAuthOpen(true)} />
      <div id="conteudo">
        {view === "estante" && (
          <Library
            data={data}
            session={session}
            sessionChecked={sessionChecked}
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
            userSession={session}
            sessionChecked={sessionChecked}
            onLogin={checkSession}
            name={data.name}
            notify={setNotice}
            onExpired={logout}
            requestedClubId={requestedClubId}
            clearRequestedClubId={() => {
              setRequestedClubId(null);
              history.replaceState(null, "", "/");
            }}
            openPushSettings={() => {
              navigate("perfil");
              setTimeout(
                () =>
                  document.getElementById("avisos-clubes")?.scrollIntoView(),
                0,
              );
            }}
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
            session={session}
            setSession={setSession}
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
      <BottomNav view={view} navigate={navigate} />
      <PwaBanners
        pwa={pwa} iosDismissed={iosDismissed} setIosDismissed={setIosDismissed}
        notice={notice} setNotice={setNotice} navigate={navigate}
      />
      {authOpen && <AuthModal session={session} name={data.name} onClose={() => setAuthOpen(false)}
        goToProfile={() => { setAuthOpen(false); navigate("perfil"); }}
        onGuest={(name) => { save({ ...data, name }); setAuthOpen(false); checkSession(); setNotice("Acesso temporário iniciado neste navegador."); }} />}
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
