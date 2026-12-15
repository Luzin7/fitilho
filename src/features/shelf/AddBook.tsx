import { Cover } from "@components/ui/Cover";
import { Modal } from "@components/ui/Modal";
import type { PersonalBook } from "@features/shelf/model";
import { themes } from "@features/shelf/cover-themes";
import { useAddBook } from "@features/shelf/use-add-book";
import { AddBookSearch } from "@features/shelf/AddBookSearch";
import { AddBookForm } from "@features/shelf/AddBookForm";
export { PhasePicker } from "@features/shelf/PhasePicker";

export function AddBook({
  close,
  add,
  heading = "Um novo livro para a estante",
  submitLabel = "Colocar na estante",
  showCurrentPage = true,
  showPitch = false,
  existingBooks = [],
  openExisting,
  initialManual = false,
}: {
  close: () => void;
  add: (book: PersonalBook, pitch?: string) => void;
  heading?: string;
  submitLabel?: string;
  showCurrentPage?: boolean;
  showPitch?: boolean;
  existingBooks?: PersonalBook[];
  openExisting?: (id: string) => void;
  initialManual?: boolean;
}) {
  const state = useAddBook({ add, initialManual, existingBooks, showCurrentPage });
  const { theme, title, query, author, manual } = state;
  return (
    <Modal title={heading} onClose={close}>
      <div className="binding">
        <div className="binding-cover">
          <Cover
            key={theme}
            title={title || query || "Seu próximo livro"}
            author={author || "Autoria"}
            theme={theme}
          />
          <div>
            <strong>{title || query || "Sua capa, feita aqui"}</strong>
            <span>
              Encadernação {themes.find((item) => item.id === theme)?.label}
            </span>
          </div>
        </div>
        <div className="binding-content">
          {!manual ? (
            <AddBookSearch state={state} />
          ) : (
            <AddBookForm
              state={state}
              showPitch={showPitch}
              showCurrentPage={showCurrentPage}
              close={close}
              openExisting={openExisting}
              submitLabel={submitLabel}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
