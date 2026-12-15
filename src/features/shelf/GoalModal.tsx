import { useState, type FormEvent } from "react";
import { Modal } from "@components/ui/Modal";
import type { ReadingGoal } from "@features/shelf/activity";

export function GoalModal({
  year,
  goal,
  close,
  save,
}: {
  year: number;
  goal?: ReadingGoal;
  close: () => void;
  save: (goal: ReadingGoal) => void;
}) {
  const [target, setTarget] = useState(goal?.targetBooks?.toString() || "");
  const [error, setError] = useState(false);
  function submit(event: FormEvent) {
    event.preventDefault();
    const value = Number(target);
    if (!Number.isInteger(value) || value < 1 || value > 1000) {
      setError(true);
      return;
    }
    save({ year, targetBooks: value, updatedAt: new Date().toISOString() });
    close();
  }
  return (
    <Modal title={`Meta de ${year}`} onClose={close}>
      <form className="fit-form" onSubmit={submit}>
        <label>
          Livros no ano
          <input
            autoFocus
            type="number"
            min="1"
            max="1000"
            value={target}
            onChange={(event) => setTarget(event.target.value)}
          />
        </label>
        {error && (
          <p role="alert" className="form-alert">
            Informe uma meta entre 1 e 1.000 livros.
          </p>
        )}
        <div className="modal-actions">
          {goal?.targetBooks != null && (
            <button
              type="button"
              className="fit-secondary is-danger"
              onClick={() => {
                save({
                  year,
                  targetBooks: null,
                  targetPages: null,
                  updatedAt: new Date().toISOString(),
                });
                close();
              }}
            >
              Remover meta
            </button>
          )}
          <button type="button" className="fit-secondary" onClick={close}>
            Cancelar
          </button>
          <button className="fit-primary">Guardar meta</button>
        </div>
      </form>
    </Modal>
  );
}
