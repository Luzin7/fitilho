import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildReceiptModel,
  renderReceiptCanvas,
  renderReceiptPng,
} from "@engine";
import { TROPE_PRESETS } from "@shared/constants/presets";
import type { ReadingClub } from "@shared/types/club";
import type { ReceiptOptions, ReceiptStyleId } from "@shared/types/receipt";
const styles: { id: ReceiptStyleId; label: string }[] = [
  { id: "ficha_biblioteca", label: "Ficha de Biblioteca" },
  { id: "recibo_termico", label: "Cupom de Livraria" },
  { id: "zine_risografia", label: "Zine Risografia" },
];
function download(blob: Blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "orelha-recibo.png";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function Receipt({
  club,
  signature,
  onShare,
  notify,
}: {
  club: ReadingClub;
  signature: string;
  onShare: () => void;
  notify: (text: string) => void;
}) {
  const [style, setStyle] = useState<ReceiptStyleId>("ficha_biblioteca");
  const [rating, setRating] = useState<ReceiptOptions["rating"]>(5);
  const [level, setLevel] = useState<ReceiptOptions["freakoutLevel"]>(4);
  const [tropes, setTropes] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>(() =>
    [
      ...club.notes.filter((note) => note.page > club.currentPage),
      ...club.notes.filter((note) => note.page <= club.currentPage),
    ]
      .slice(0, 2)
      .map((note) => note.id),
  );
  const canvas = useRef<HTMLCanvasElement>(null);
  const model = useMemo(
    () =>
      buildReceiptModel(club, {
        style,
        rating,
        freakoutLevel: level,
        selectedTropes: tropes,
        highlightedNoteIds: selected,
        readerSignature: signature,
        generatedAtIso: new Date().toISOString(),
      }),
    [club, style, rating, level, tropes, selected, signature],
  );
  useEffect(() => {
    let active = true;
    void (document.fonts?.ready ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        if (active && canvas.current)
          renderReceiptCanvas(model, canvas.current);
      });
    return () => {
      active = false;
    };
  }, [model]);
  async function exportImage() {
    try {
      download(await renderReceiptPng(model));
      notify("PNG baixado!");
    } catch {
      notify("Não foi possível salvar a imagem. Tente novamente.");
    }
  }
  async function shareImage() {
    try {
      const file = new File(
        [await renderReceiptPng(model)],
        "orelha-recibo.png",
        { type: "image/png" },
      );
      if (!navigator.canShare?.({ files: [file] })) {
        notify("Compartilhamento de imagem indisponível. Baixe o PNG.");
        return;
      }
      await navigator.share({ files: [file], title: "Recibo Orelha" });
    } catch {
      notify("Não foi possível compartilhar a imagem.");
    }
  }
  return (
    <section className="view">
      <div className="view-heading">
        <h1>Recibo Editorial 9:16</h1>
        <p>Uma ficha para levar seu clube aos Stories, BookTok ou grupo.</p>
      </div>
      <div className="receipt-layout">
        <div className="receipt-preview">
          <canvas
            ref={canvas}
            aria-label="Prévia do recibo de leitura em formato 9 por 16"
          />
        </div>
        <div className="receipt-controls paper">
          <h2>Seu recibo, do seu jeito</h2>
          <p className="muted">
            Escolha os detalhes e compartilhe sem entregar o final.
          </p>
          <fieldset>
            <legend>Tema editorial</legend>
            <div className="chips">
              {styles.map((item) => (
                <button
                  key={item.id}
                  className={`chip ${style === item.id ? "selected" : ""}`}
                  aria-pressed={style === item.id}
                  onClick={() => setStyle(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Sua nota</legend>
            <div className="chips">
              {([1, 2, 3, 4, 5] as const).map((value) => (
                <button
                  key={value}
                  className={`number-chip ${rating === value ? "selected" : ""}`}
                  aria-label={`Nota ${value}`}
                  aria-pressed={rating === value}
                  onClick={() => setRating(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Nível de surto</legend>
            <div className="chips">
              {([1, 2, 3, 4, 5] as const).map((value) => (
                <button
                  key={value}
                  className={`number-chip ${level === value ? "selected" : ""}`}
                  aria-label={`Nível de surto ${value}`}
                  aria-pressed={level === value}
                  onClick={() => setLevel(value)}
                >
                  {value}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Tropos (até 3)</legend>
            <div className="chips">
              {TROPE_PRESETS.map((item) => (
                <button
                  key={item}
                  className={`chip ${tropes.includes(item) ? "selected" : ""}`}
                  aria-pressed={tropes.includes(item)}
                  onClick={() =>
                    setTropes((current) =>
                      current.includes(item)
                        ? current.filter((value) => value !== item)
                        : current.length < 3
                          ? [...current, item]
                          : current,
                    )
                  }
                >
                  {item}
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend>Surtos em sigilo (até 3)</legend>
            <div className="chips">
              {club.notes.map((note) => (
                <button
                  key={note.id}
                  className={`chip ${selected.includes(note.id) ? "selected" : ""}`}
                  aria-pressed={selected.includes(note.id)}
                  onClick={() =>
                    setSelected((current) =>
                      current.includes(note.id)
                        ? current.filter((id) => id !== note.id)
                        : current.length < 3
                          ? [...current, note.id]
                          : current,
                    )
                  }
                >
                  Pág. {note.page} · {note.authorName}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="stack">
            <button
              className="button primary"
              onClick={() => void exportImage()}
            >
              Baixar PNG para Stories/BookTok
            </button>
            <button
              className="button secondary"
              onClick={() => void shareImage()}
            >
              Compartilhar imagem
            </button>
            <button className="button secondary" onClick={onShare}>
              Copiar convite do clube
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}
