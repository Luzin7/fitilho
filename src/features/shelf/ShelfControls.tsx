import type { ShelfViewMode } from "@features/shelf/shelf-view";

export function ShelfViewToggle({ mode, change }: { mode: ShelfViewMode; change: (mode: ShelfViewMode) => void }) {
  return <div className="shelf-view-toggle" role="group" aria-label="Modo de exibição da estante">
    {(["list", "grid"] as const).map((item) => <button key={item} type="button" aria-pressed={mode === item} onClick={() => change(item)}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" aria-hidden="true">
        {item === "list" ? <path d="M2 3h12M2 8h12M2 13h12" /> : <><rect x="1" y="1" width="5" height="5" rx="1.5" /><rect x="10" y="1" width="5" height="5" rx="1.5" /><rect x="1" y="10" width="5" height="5" rx="1.5" /><rect x="10" y="10" width="5" height="5" rx="1.5" /></>}
      </svg>{item === "list" ? "Lista" : "Grade"}</button>)}
  </div>;
}
export function ShelfPagination({ start, end, total, hasPrev, hasNext, previous, next }: {
  start: number; end: number; total: number; hasPrev: boolean; hasNext: boolean;
  previous: () => void; next: () => void;
}) {
  if (!hasPrev && !hasNext) return null;
  return <nav className="shelf-pagination" aria-label="Paginação da estante">
    <p aria-live="polite">Mostrando {start} a {end} de {total} livros</p>
    <div className="shelf-pagination-controls">
      <button className="fit-secondary" aria-label="Página anterior" disabled={!hasPrev} onClick={previous}>← Anterior</button>
      <button className="fit-secondary" aria-label="Próxima página" disabled={!hasNext} onClick={next}>Próxima →</button>
    </div>
  </nav>;
}
