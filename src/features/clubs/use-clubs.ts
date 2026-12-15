import type { UserSession } from "@lib/api/types";
import { useEffect, useRef, useState } from "react";
import { fitilhoApi, suggestBookCandidate } from "@engine";
import type { BookCandidate, ReadingClub } from "@shared/types/club";
import type { PersonalBook } from "@features/shelf/model";
import { localClubsKey } from "@features/shelf/model";
import { ClubRequestError } from "@shared/errors/domain-errors";
import { apiEnabled, readLocal, remoteClubs, inviteCode, clubBook, type Club } from "@features/clubs/club-storage";

export function useClubs({
  name, userSession, sessionChecked,
  notify,
  onSyncBookToShelf,
  requestedBook,
  clearRequestedBook,
  onLogin,
  onSyncClubProgress,
  requestedClubId,
  clearRequestedClubId,
  openPushSettings,
  onExpired,
}: {
  userSession: UserSession | null;
  sessionChecked: boolean;
  requestedClubId: string | null;
  clearRequestedClubId: () => void;
  openPushSettings: () => void;
  onExpired: () => void;
  onLogin: () => void;
  requestedBook: PersonalBook | null;
  clearRequestedBook: () => void;
  name: string;
  onSyncClubProgress: (book: Club["book"], page: number) => void;
  notify: (value: string) => void;
  onSyncBookToShelf: (
    book: Pick<
      PersonalBook,
      "title" | "author" | "totalPages" | "currentPage" | "theme"
    >,
  ) => void;
}) {
  const creating = useRef(false);
  const [targetTab, setTargetTab] = useState<"notes" | "vote">("notes");
  const [suggested, setSuggested] = useState("");
  const [sending, setSending] = useState(false);
  const [initial] = useState(() =>
    apiEnabled ? { clubs: [], error: false } : readLocal(),
  );
  const [clubs, setClubs] = useState<Club[]>(initial.clubs);
  const [active, setActive] = useState("");
  const [code, setCode] = useState(() => {
    const match = location.pathname.match(/^\/join\/([^/]+)\/?$/);
    return match ? decodeURIComponent(match[1]) : "";
  });
  const [clubName, setClubName] = useState("");
  const [adding, setAdding] = useState(false);
  const [modal, setModal] = useState<"create" | "join" | null>(() =>
    location.pathname.startsWith("/join/") ? "join" : null,
  );
  const [guestName, setGuestName] = useState(name);
  const [session, setSession] = useState(false);
  const [loading, setLoading] = useState(apiEnabled);
  const [loadError, setLoadError] = useState(false);
  async function refresh(): Promise<Club[]> {
    const result = await fitilhoApi.clubsResult();
    if (!result.ok) {
      if (result.reason === "unauthorized") {
        setSession(false);
        setLoadError(false);
        return [];
      }
      setLoadError(true);
      notify("Não foi possível carregar os clubes.");
      return [];
    }
    setLoadError(false);
    const next = remoteClubs(result.data);
    setClubs(next);
    return next;
  }
  useEffect(() => {
    if (!apiEnabled || !sessionChecked) return;
    let live = true;
    setSession(Boolean(userSession));
    if (!userSession) {
      setClubs([]);
      setLoading(false);
      return;
    }
    void fitilhoApi.clubsResult().then((list) => {
      if (!live) return;
      if (list.ok) setClubs(remoteClubs(list.data));
      if (!list.ok && list.reason === "unauthorized") { setSession(false); onExpired(); }
      if (!list.ok && list.reason !== "unauthorized") setLoadError(true);
      setLoading(false);
    });
    return () => { live = false; };
  }, [userSession?.id, sessionChecked]);
  useEffect(() => {
    if (!requestedClubId || loading || !session) return;
    if (clubs.some((club) => club.id === requestedClubId)) {
      setTargetTab("notes");
      setActive(requestedClubId);
    }
    clearRequestedClubId();
  }, [requestedClubId, loading, session, clubs, clearRequestedClubId]);
  useEffect(() => {
    if (initial.error) notify("Não foi possível abrir os clubes salvos.");
  }, [initial.error, notify]);
  function persist(next: Club[]): boolean {
    if (initial.error) {
      notify("Não foi possível salvar os clubes existentes.");
      return false;
    }
    try {
      localStorage.setItem(localClubsKey, JSON.stringify(next));
      return true;
    } catch {
      notify("Não foi possível salvar os clubes neste navegador.");
      return false;
    }
  }
  function update(club: Club): boolean {
    const next = clubs.map((item) => (item.id === club.id ? club : item));
    if (!apiEnabled && !persist(next)) return false;
    setClubs(next);
    return true;
  }
  async function guest() {
    if (!guestName.trim()) return;
    const result = await fitilhoApi.guest(guestName.trim());
    if (!result) {
      notify("Não foi possível iniciar a sessão.");
      return;
    }
    setSession(true);
    onLogin();
    await refresh();
  }
  async function createClubRecord(book: PersonalBook): Promise<string | null> {
    if (apiEnabled) {
      const result = await fitilhoApi.createClub({
        name: clubName.trim(),
        book: clubBook(book),
      });
      if (!result) {
        notify("Não foi possível criar o clube.");
        return null;
      }
      await refresh();
      return result.id;
    }
    const club = {
      id: crypto.randomUUID(),
      name: clubName.trim(),
      invite_code: "",
      current_page: 0,
      book,
      notes: [],
    };
    const next = [...clubs, club];
    if (!persist(next)) return null;
    setClubs(next);
    return club.id;
  }
  async function create(book: PersonalBook) {
    if (!clubName.trim() || sending || creating.current) return;
    creating.current = true;
    setSending(true);
    try {
      const id = await createClubRecord(book);
      if (!id) return;
      setAdding(false);
      setModal(null);
      setClubName("");
      clearRequestedBook();
      onSyncBookToShelf({ ...book, currentPage: 0 });
      notify("Clube criado e livro adicionado à sua Estante.");
      setTargetTab("notes");
      setActive(id);
    } finally {
      creating.current = false;
      setSending(false);
    }
  }
  async function join() {
    if (!apiEnabled) {
      notify("Convites entre pessoas precisam de conexão.");
      return;
    }
    const result = await fitilhoApi.joinClub(inviteCode(code));
    if (!result) {
      notify("Não foi possível entrar. Confira o convite.");
      return;
    }
    const list = await refresh();
    const joined = list.find((item) => item.id === result.id);
    if (joined?.book) {
      onSyncBookToShelf({ ...joined.book, currentPage: joined.current_page });
      notify("Clube aberto e livro adicionado à sua Estante.");
    }
    setActive(result.id);
    setModal(null);
    history.replaceState(null, "", "/");
  }
  async function suggest(club: Club) {
    if (!requestedBook || !club.book || sending) return;
    setSending(true);
    try {
      const book = requestedBook;
      if (apiEnabled) {
        const saved = await fitilhoApi.suggestCandidate(club.id, {
          title: book.title,
          author: book.author,
          totalPages: book.totalPages,
          pitch: "",
          coverTheme: book.theme,
        });
        if (!saved) throw new ClubRequestError();
      }
      if (!apiEnabled) {
        const current: ReadingClub = {
          id: club.id,
          name: club.name,
          tagline: "",
          book: {
            title: club.book.title,
            author: club.book.author,
            totalPages: club.book.totalPages,
            coverTheme: club.book.theme,
            editionLabel: "Edição do clube",
          },
          currentPage: club.current_page,
          notes: [],
          candidates: club.candidates || [],
          completedBooks: [],
          createdAtIso: new Date().toISOString(),
        };
        const candidate: BookCandidate = {
          id: crypto.randomUUID(),
          title: book.title,
          author: book.author,
          totalPages: book.totalPages,
          pitch: "",
          coverTheme: book.theme,
          suggestedBy: name || "Você",
          voterIds: [],
          purchaseUrl: null,
          isAffiliateLink: false,
          createdAtIso: new Date().toISOString(),
        };
        if (
          !update({
            ...club,
            candidates: suggestBookCandidate(current, candidate).candidates,
          })
        )
          return;
      }
      setSuggested(club.id);
      notify("Livro indicado para a próxima leitura.");
    } catch {
      notify("Não foi possível indicar o livro.");
    } finally {
      setSending(false);
    }
  }
  const selected = clubs.find((item) => item.id === active);
  return {
    targetTab, setTargetTab, suggested, setSuggested, sending, clubs, setClubs, setActive,
    code, setCode, clubName, setClubName, adding, setAdding, modal, setModal,
    guestName, setGuestName, session, setSession, loading, loadError, refresh,
    persist, update, guest, create, join, suggest, selected,
  };
}
