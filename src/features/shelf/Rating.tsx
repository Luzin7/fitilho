import { useState } from "react";
import type { BookRating } from "@shared/types/receipt";

export function formatRating(value: number): string {
  return value.toLocaleString("pt-BR");
}
export function StarIcon({ filled = false }: { filled?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.4"
      strokeLinejoin="round"
    >
      <path d="m12 2 3.1 6.4 7 .9-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-.9z" />
    </svg>
  );
}
export function Rating({
  value,
  onChange,
}: {
  value?: BookRating | null;
  onChange: (value: BookRating | null) => void;
}) {
  const [hoverValue, setHoverValue] = useState<number | null>(null);
  const preview = hoverValue ?? value;
  return (
    <div className="book-rating">
      <span className="book-rating-label">Sua nota</span>
      <span
        className="book-rating-stars"
        role="group"
        aria-label="Selecione a metade esquerda ou direita de uma estrela"
        onMouseLeave={() => setHoverValue(null)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setHoverValue(null);
        }}
      >
        <span className="sr-only">
          Cada estrela permite escolher meia nota ou nota inteira.
        </span>
        {[1, 2, 3, 4, 5].map((n) => (
          <span className="rating-star-pair" key={n}>
            <span className="rating-star-art">
              <StarIcon />
              <span
                className="rating-star-fill"
                style={{
                  width: `${Math.max(0, Math.min(1, (preview ?? 0) - n + 1)) * 16}px`,
                }}
              >
                <StarIcon filled />
              </span>
            </span>
            {([n - 0.5, n] as BookRating[]).map((note) => (
              <button
                type="button"
                className="rating-half"
                key={note}
                aria-pressed={value === note}
                onMouseEnter={() => setHoverValue(note)}
                onFocus={() => setHoverValue(note)}
                aria-label={`${value === note ? "Remover" : "Dar"} nota ${formatRating(note)} de 5`}
                onClick={() => onChange(value === note ? null : note)}
              />
            ))}
          </span>
        ))}
      </span>
      <span className="book-rating-value">
        {preview != null ? `${formatRating(preview)}/5` : null}
      </span>
      {value != null && (
        <button className="fit-secondary" onClick={() => onChange(null)}>
          Limpar
        </button>
      )}
    </div>
  );
}
