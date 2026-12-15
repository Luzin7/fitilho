import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildReceiptModel,
  renderReceiptCanvas,
  renderReceiptPng,
} from "@engine";
import type { ReadingClub } from "@shared/types/club";
import type { ReceiptStyleId } from "@shared/types/receipt";
import type { PersonalBook } from "@features/shelf/model";
export function ReceiptView({
  book,
  name,
  back,
  notify,
}: {
  book: PersonalBook;
  name: string;
  back: () => void;
  notify: (message: string) => void;
}) {
  const [style, setStyle] = useState<ReceiptStyleId>("ficha_biblioteca");
  const canvas = useRef<HTMLCanvasElement>(null);
  const model = useMemo(() => {
    const club: ReadingClub = {
      id: book.id,
      name: "Minha leitura",
      tagline: "",
      book: {
        title: book.title,
        author: book.author,
        totalPages: book.totalPages,
        editionLabel: "Minha edição",
        coverTheme: book.theme,
      },
      currentPage: book.currentPage,
      notes: [],
      candidates: [],
      completedBooks: [],
      createdAtIso: book.createdAt,
    };
    return {
      ...buildReceiptModel(club, {
        style,
        rating: book.rating ?? 5,
        freakoutLevel: 3,
        selectedTropes: [],
        highlightedNoteIds: [],
        readerSignature: name || "Leitora",
        generatedAtIso: new Date().toISOString(),
      }),
      footerWatermark: "Feito no Fitilho",
    };
  }, [book, name, style]);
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
  async function download() {
    try {
      const blob = await renderReceiptPng(model);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = "fitilho-ficha.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      notify("Ficha baixada.");
    } catch {
      notify("Não foi possível baixar a ficha.");
    }
  }
  return (
    <main className="fit-main">
      <button className="fit-link" onClick={back}>
        ← Voltar ao livro
      </button>
      <h1>Ficha de leitura 9:16</h1>
      <p>Um registro para guardar ou compartilhar.</p>
      <div className="fit-receipt">
        <canvas ref={canvas} aria-label="Prévia da ficha de leitura" />
        <div>
          <h2>Escolha sua ficha</h2>
          <div className="tone-row">
            {(
              [
                { id: "ficha_biblioteca", label: "Ficha de Biblioteca" },
                { id: "recibo_termico", label: "Cupom de Livraria" },
                { id: "zine_risografia", label: "Zine Risografia" },
              ] as const
            ).map((item) => (
              <button
                className="tone"
                key={item.id}
                aria-pressed={style === item.id}
                onClick={() => setStyle(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <button className="fit-primary" onClick={() => void download()}>
            Baixar ficha PNG
          </button>
        </div>
      </div>
    </main>
  );
}
