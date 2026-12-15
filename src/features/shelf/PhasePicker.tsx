import { statusLabels, type ReadingStatus } from "@features/shelf/model";

export function PhasePicker({
  status,
  onChange,
}: {
  status: ReadingStatus;
  onChange: (status: ReadingStatus) => void;
}) {
  return (
    <fieldset>
      <legend>Fase da leitura</legend>
      <div
        className="phase-picker"
        role="radiogroup"
        aria-label="Fase da leitura"
      >
        {(
          [
            "reading",
            "want_to_read",
            "finished",
            "abandoned",
          ] as ReadingStatus[]
        ).map((item) => (
          <button
            type="button"
            role="radio"
            aria-checked={status === item}
            key={item}
            onClick={() => onChange(item)}
          >
            {statusLabels[item]}
          </button>
        ))}
      </div>
      {status === "want_to_read" && (
        <p className="field-hint">
          Entra na estante pronto para começar (pág. 0).
        </p>
      )}
      {status === "finished" && (
        <p className="field-hint">Entra como concluído na última página.</p>
      )}
    </fieldset>
  );
}
