import type { useAddBook } from "@features/shelf/use-add-book";

export function AddBookSearch({ state }: { state: ReturnType<typeof useAddBook> }) {
  const { query, setQuery, setTitle, loading, searchError, searched, results, choose, setManual } = state;
  return (
            <>
              <label>
                Qual livro você está lendo?
                <input
                  autoFocus
                  maxLength={100}
                  value={query}
                  onChange={(event) => {
                    setQuery(event.target.value);
                    setTitle(event.target.value);
                  }}
                  placeholder="Título, autoria ou ISBN"
                />
              </label>
              <p className="fit-muted">
                Pesquise pelo título ou cadastre sua edição manualmente.
              </p>
              {loading && <p role="status">Buscando livros...</p>}
              {searchError && (
                <p role="alert">
                  Não foi possível buscar agora. Tente novamente ou cadastre
                  manualmente.
                </p>
              )}
              {searched && !results.length && <p>Nenhum livro encontrado.</p>}
              <div className="book-results">
                {results.map((item) => (
                  <button key={item.externalId} onClick={() => choose(item)}>
                    <strong>{item.title}</strong>
                    <span>
                      {item.author}
                      {item.totalPages ? ` · ${item.totalPages} páginas` : ""}
                      {item.year ? ` · ${item.year}` : ""}
                    </span>
                  </button>
                ))}
              </div>
              <button
                className="fit-secondary"
                onClick={() => {
                  setTitle(query);
                  setManual(true);
                }}
              >
                Cadastrar manualmente
              </button>
            </>
  );
}
