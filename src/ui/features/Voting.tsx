import { useState, type FormEvent } from "react";
import {
  promoteWinningBook,
  rankCandidates,
  suggestBookCandidate,
  toggleCandidateVote,
} from "@engine";
import {
  AFFILIATE_DISCLOSURE,
  COVER_DISCLOSURE,
} from "@shared/constants/disclosures";
import type {
  BookCandidate,
  ReaderProfile,
  ReadingClub,
} from "@shared/types/club";
import { ExternalIcon } from "@ui/components/Icons";
import { Cover } from "@ui/components/Cover";
import { Modal } from "@ui/components/Modal";
function SuggestBook({
  club,
  reader,
  onClose,
  onChange,
}: {
  club: ReadingClub;
  reader: ReaderProfile;
  onClose: () => void;
  onChange: (club: ReadingClub) => void;
}) {
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [pages, setPages] = useState("");
  const [pitch, setPitch] = useState("");
  const [url, setUrl] = useState("");
  const [affiliate, setAffiliate] = useState(false);
  const [error, setError] = useState("");
  function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const book: BookCandidate = {
        id: crypto.randomUUID(),
        title: title.trim(),
        author: author.trim(),
        totalPages: Number(pages),
        pitch: pitch.trim(),
        coverTheme: "risografia_terracota",
        suggestedBy: reader.displayName,
        voterIds: [],
        purchaseUrl: url.trim() || null,
        isAffiliateLink: affiliate,
        createdAtIso: new Date().toISOString(),
      };
      onChange(suggestBookCandidate(club, book));
      onClose();
    } catch {
      setError("Confira título, autoria, páginas e o link seguro https://.");
    }
  }
  return (
    <Modal title="Indicar um livro" onClose={onClose}>
      <form className="form" onSubmit={submit}>
        <label>
          Título
          <input
            required
            maxLength={120}
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </label>
        <label>
          Autora ou autor
          <input
            required
            maxLength={120}
            value={author}
            onChange={(event) => setAuthor(event.target.value)}
          />
        </label>
        <label>
          Total de páginas
          <input
            required
            type="number"
            min="1"
            max="100000"
            value={pages}
            onChange={(event) => setPages(event.target.value)}
          />
        </label>
        <label>
          Por que ler?
          <textarea
            maxLength={300}
            value={pitch}
            onChange={(event) => setPitch(event.target.value)}
          />
        </label>
        <label>
          Link de compra (https, opcional)
          <input
            type="url"
            value={url}
            onChange={(event) => setUrl(event.target.value)}
          />
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={affiliate}
            onChange={(event) => setAffiliate(event.target.checked)}
          />{" "}
          É um link de afiliado
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button primary">Adicionar à votação</button>
      </form>
    </Modal>
  );
}
const plans = [
  {
    name: "Clube Livre",
    price: "Grátis",
    text: "Régua de página, mural com trava de spoiler, recibo e votação.",
  },
  {
    name: "Edição Capa Dura",
    price: "R$ 14,90/mês ou R$ 99/ano no Pix",
    text: "Temas editoriais 9:16, selos anuais e Zine PDF do clube.",
  },
  {
    name: "Host / Booktoker & Livraria Pro",
    price: "R$ 49/mês (abertos) ou R$ 99/mês (clubes pagos)",
    text: "Múltiplos clubes, link do host e curadoria de votações.",
  },
];
export function Voting({
  club,
  reader,
  onChange,
  onShare,
}: {
  club: ReadingClub;
  reader: ReaderProfile;
  onChange: (club: ReadingClub) => void;
  onShare: () => void;
}) {
  const [modal, setModal] = useState(false);
  const ranked = rankCandidates(club.candidates);
  const max = Math.max(1, ...ranked.map((item) => item.voterIds.length));
  function promote(candidate: BookCandidate) {
    if (
      window.confirm(
        `Iniciar ${candidate.title} como nova leitura? Os surtos atuais serão apagados permanentemente. Baixe uma cópia de segurança antes de continuar.`,
      )
    )
      onChange(promoteWinningBook(club, candidate.id));
  }
  return (
    <section className="view">
      <div className="view-heading">
        <h1>Próximo livro &amp; planos</h1>
        <p>Escolham juntos a leitura que vem depois.</p>
      </div>
      <div className="section-line">
        <div>
          <h2>Votação do próximo livro</h2>
        </div>
        <span className="book-club">{club.candidates.length} indicações</span>
      </div>
      <div className="candidate-grid">
        {ranked.map((candidate) => (
          <article className="candidate paper" key={candidate.id}>
            <Cover
              title={candidate.title}
              author={candidate.author}
              theme={candidate.coverTheme}
            />
            <div className="candidate-body">
              <h3>{candidate.title}</h3>
              <p>
                {candidate.author} · {candidate.totalPages} páginas
              </p>
              <p>{candidate.pitch}</p>
              <div className="vote-track" aria-hidden="true">
                <span
                  style={{
                    width: `${(candidate.voterIds.length / max) * 100}%`,
                  }}
                />
              </div>
              <small>
                {candidate.voterIds.length}{" "}
                {candidate.voterIds.length === 1 ? "voto" : "votos"}
              </small>
              <button
                className="button secondary full"
                aria-pressed={candidate.voterIds.includes(reader.id)}
                onClick={() =>
                  onChange(toggleCandidateVote(club, candidate.id, reader.id))
                }
              >
                {candidate.voterIds.includes(reader.id)
                  ? "Votado ✓"
                  : "Votar neste livro"}
              </button>
              {candidate.purchaseUrl && (
                <p>
                  <a
                    href={candidate.purchaseUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    Ver livro{" "}
                    <span className="nowrap">
                      na loja <ExternalIcon />
                    </span>
                  </a>
                  {candidate.isAffiliateLink && (
                    <small className="affiliate">{AFFILIATE_DISCLOSURE}</small>
                  )}
                </p>
              )}
              <button
                className="text-button"
                onClick={() => promote(candidate)}
              >
                Iniciar esta leitura
              </button>
            </div>
          </article>
        ))}
      </div>
      <div className="actions">
        <button className="button primary" onClick={() => setModal(true)}>
          Indicar livro
        </button>
        <button className="button secondary" onClick={onShare}>
          Copiar votação para o WhatsApp
        </button>
      </div>
      <section className="plans-section">
        <div className="section-line">
          <div>
            <h2>Planos Orelha</h2>
          </div>
          <span className="demo-badge">Modo Demonstração MVP</span>
        </div>
        <p>
          Os temas de recibo e os recursos implementados estão abertos para
          avaliação. Selos anuais e Zine PDF ainda são propostas.
        </p>
        <div className="plans-grid">
          {plans.map((plan, index) => (
            <article
              className={`plan paper ${index === 1 ? "featured-plan" : ""}`}
              key={plan.name}
            >
              {index === 1 && <span className="book-club">Mais escolhido</span>}
              <h3>{plan.name}</h3>
              <strong>{plan.price}</strong>
              <p>{plan.text}</p>
              <small>Plano em demonstração</small>
            </article>
          ))}
        </div>
      </section>
      <section className="disclosure paper">
        <h2>Direitos Autorais, Privacidade &amp; Afiliados</h2>
        <div>
          <p>
            <strong>Capas próprias.</strong> {COVER_DISCLOSURE} Os livros da
            demonstração são obras em domínio público.
          </p>
          <p>
            <strong>Privacidade local.</strong> Seus dados ficam neste
            navegador. O link do clube contém os dados compartilhados, inclusive
            surtos travados.
          </p>
          <p>
            <strong>Afiliados.</strong> Links marcados podem gerar comissão, sem
            custo extra para você.
          </p>
        </div>
        <p className="colophon">
          Composto em Newsreader, Instrument Sans e IBM Plex Mono · Orelha
        </p>
      </section>
      {modal && (
        <SuggestBook
          club={club}
          reader={reader}
          onClose={() => setModal(false)}
          onChange={onChange}
        />
      )}
    </section>
  );
}
