import type { ClubPulseResult } from "@shared/types/activity";

export function ClubPulse({
  result,
  retry,
  open,
}: {
  result: ClubPulseResult | null;
  retry: () => void;
  open: () => void;
}) {
  if (!result)
    return (
      <div className="home-pulse" role="status">
        Carregando novidades dos clubes...
      </div>
    );
  if (!result.ok)
    return (
      <div className="home-pulse aside-card">
        <p>
          {result.reason === "unauthorized"
            ? "Sua sessão nos clubes expirou."
            : "Não foi possível carregar as novidades dos clubes."}
        </p>
        <button
          className="fit-secondary"
          onClick={result.reason === "unauthorized" ? open : retry}
        >
          {result.reason === "unauthorized" ? "Reconectar" : "Tentar novamente"}
        </button>
      </div>
    );
  if (!result.items.length)
    return (
      <div className="home-pulse pulse-empty-line">
        {result.hasClubs
          ? "Sem novidades nos seus clubes por enquanto."
          : "Leia com amigos quando quiser."}{" "}
        <button className="fit-link" onClick={open}>
          Abrir clubes
        </button>
      </div>
    );
  return (
    <section className="home-pulse aside-card">
      <h2>Pulso dos clubes</h2>
      {result.items.slice(0, 5).map((item) => (
        <article key={item.id}>
          {item.type === "club_progress" ? (
            <p>
              {item.memberName} chegou à pág. {item.page}
            </p>
          ) : item.locked ? (
            <>
              <p>{item.authorName} anotou à frente</p>
              <div className="pulse-redaction" aria-hidden="true">
                <i />
                <i />
              </div>
              <span>Destrava na pág. {item.page} · </span>
            </>
          ) : (
            <>
              <p>
                {item.authorName} · pág. {item.page}
              </p>
              <blockquote>{item.body}</blockquote>
            </>
          )}
          <small>{item.clubName}</small>
        </article>
      ))}
      <button className="fit-secondary" onClick={open}>
        Ver clubes
      </button>
    </section>
  );
}
