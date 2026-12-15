import { Modal } from "@components/ui/Modal";
import { AddBook } from "@features/shelf/AddBook";
import type { PersonalBook } from "@features/shelf/model";
import { apiEnabled } from "@features/clubs/club-storage";
import type { useClubs } from "@features/clubs/use-clubs";

type Props = {
  state: ReturnType<typeof useClubs>;
  requestedBook: PersonalBook | null;
  clearRequestedBook: () => void;
};

export function ClubModals({ state, requestedBook, clearRequestedBook }: Props) {
  const {
    session, modal, setModal, suggested, setSuggested, clubs, sending, suggest,
    setTargetTab, setActive, adding, setAdding, clubName, setClubName,
    code, setCode, join, create,
  } = state;
  return (
    <>
      {requestedBook && (!apiEnabled || session) && !modal && (
        <Modal
          title="Levar para um clube"
          onClose={() => {
            clearRequestedBook();
            setSuggested("");
          }}
        >
          <div className="fit-form">
            <p>
              <strong>{requestedBook.title}</strong> · {requestedBook.author}
            </p>
            {suggested ? (
              <>
                <p>Indicação adicionada à votação.</p>
                <button
                  className="fit-primary"
                  onClick={() => {
                    setTargetTab("vote");
                    setActive(suggested);
                    setSuggested("");
                    clearRequestedBook();
                  }}
                >
                  Abrir votação do clube
                </button>
              </>
            ) : (
              <>
                {clubs.length > 0 && (
                  <>
                    <p>Indicar como próximo livro:</p>
                    {clubs.map((club) => (
                      <button
                        key={club.id}
                        className="fit-secondary"
                        disabled={sending}
                        onClick={() => void suggest(club)}
                      >
                        {club.name}
                      </button>
                    ))}
                  </>
                )}
                <button
                  className="fit-primary"
                  onClick={() => setModal("create")}
                >
                  Criar clube com este livro
                </button>
              </>
            )}
          </div>
        </Modal>
      )}
      {modal === "create" && !adding && (
        <Modal title="Novo clube" onClose={() => setModal(null)}>
          <div className="fit-form club-modal">
            {requestedBook && (
              <p>
                Livro: {requestedBook.title} · {requestedBook.author}
              </p>
            )}
            <label>
              Nome do novo clube
              <input
                maxLength={120}
                value={clubName}
                onChange={(event) => setClubName(event.target.value)}
              />
            </label>
            <button
              className="fit-primary"
              disabled={!clubName.trim() || sending}
              onClick={() => {
                if (requestedBook) {
                  void create(requestedBook);
                  return;
                }
                setAdding(true);
              }}
            >
              {requestedBook ? "Criar clube com este livro" : "Escolher livro"}
            </button>
          </div>
        </Modal>
      )}
      {modal === "join" && (!apiEnabled || session) && (
        <Modal title="Entrar com convite" onClose={() => setModal(null)}>
          <div className="fit-form club-modal">
            <label>
              Código ou link de convite
              <input
                value={code}
                onChange={(event) => setCode(event.target.value)}
              />
            </label>
            <button
              className="fit-primary"
              disabled={!code.trim() || !session}
              onClick={() => void join()}
            >
              Entrar no clube
            </button>
            {!apiEnabled && <p>Convites entre pessoas precisam de conexão.</p>}
          </div>
        </Modal>
      )}
      {adding && (
        <AddBook
          close={() => setAdding(false)}
          add={(book) => void create(book)}
        />
      )}
    </>
  );
}
