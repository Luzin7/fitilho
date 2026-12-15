import { CardRenderError } from "@shared/errors/domain-errors";
import { useEffect, useRef, useState } from "react";
import { Modal } from "@components/ui/Modal";
import type { PersonalBook, PersonalNote } from "@features/shelf/model";

function draw({
  canvas,
  book,
  note,
  reader,
}: {
  canvas: HTMLCanvasElement;
  book: PersonalBook;
  note: PersonalNote;
  reader: string;
}) {
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const dark = book.theme === "noturno_tinta";
  ctx.fillStyle = dark ? "#211e1b" : "#f6f1e6";
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = dark ? "#efe9de" : "#1a1715";
  ctx.font = '500 26px "IBM Plex Mono", monospace';
  ctx.fillText(`pág. ${note.page}`, 96, 180);
  const words = note.body.trim().split(/\s+/);
  let size = 48;
  let lines: string[] = [];
  do {
    ctx.font = `italic ${size}px Newsreader, Georgia, serif`;
    lines = [];
    let line = "“";
    for (const word of words) {
      const next = line === "“" ? `${line}${word}` : `${line} ${word}`;
      if (ctx.measureText(next).width > 880 && line !== "“") {
        lines.push(line);
        line = word;
        continue;
      }
      line = next;
    }
    lines.push(`${line}”`);
    if (lines.length * size * 1.35 <= 1190) break;
    size -= 2;
  } while (size > 16);
  const maxLines = Math.floor((1590 - 340) / (size * 1.35)) + 1;
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    let last = lines[maxLines - 1].replace(/[”\s]+$/, "");
    while (last && ctx.measureText(`${last}…”`).width > 880)
      last = last.slice(0, -1);
    lines[maxLines - 1] = `${last.trimEnd()}…”`;
  }
  lines.forEach((line, index) =>
    ctx.fillText(line, 96, 340 + index * size * 1.35, 880),
  );
  ctx.font = "600 38px Newsreader, Georgia, serif";
  ctx.fillText(book.title, 96, 1630, 880);
  ctx.font = '30px "Instrument Sans", sans-serif';
  ctx.fillText(book.author, 96, 1680, 880);
  ctx.font = '24px "IBM Plex Mono", monospace';
  ctx.fillText(
    reader ? `Guardado por ${reader}` : "Minha leitura",
    96,
    1760,
    880,
  );
  ctx.fillText("Feito no Fitilho", 96, 1810, 880);
}
export function QuoteCard({
  book,
  note,
  reader,
  close,
  notify,
}: {
  book: PersonalBook;
  note: PersonalNote;
  reader: string;
  close: () => void;
  notify: (text: string) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [shareFile, setShareFile] = useState<File | null>(null);
  useEffect(() => {
    let active = true;
    void (document.fonts?.ready ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => {
        if (!active || !canvas.current) return;
        draw({ canvas: canvas.current, book, note, reader });
        canvas.current.toBlob((value) => {
          if (active && value)
            setShareFile(
              new File([value], "fitilho-citacao.png", { type: "image/png" }),
            );
        }, "image/png");
      });
    return () => {
      active = false;
    };
  }, [book, note, reader]);
  function blob(): Promise<Blob> {
    return new Promise((resolve, reject) => {
      if (!canvas.current) {
        reject(new CardRenderError("Não foi possível gerar o cartão."));
        return;
      }
      canvas.current.toBlob(
        (value) =>
          value
            ? resolve(value)
            : reject(new CardRenderError("Não foi possível gerar o cartão.")),
        "image/png",
      );
    });
  }
  async function download() {
    try {
      const image = await blob();
      const url = URL.createObjectURL(image);
      const link = document.createElement("a");
      link.href = url;
      link.download = "fitilho-citacao.png";
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      notify("Não foi possível gerar o card.");
    }
  }
  async function share() {
    if (!shareFile) return;
    try {
      await navigator.share({ files: [shareFile], title: book.title });
    } catch (error) {
      if (error instanceof Error && error.name === "AbortError") return;
      notify("Não foi possível compartilhar o card. Tente baixar o PNG.");
    }
  }
  async function copy() {
    try {
      const image = await blob();
      await navigator.clipboard.write([
        new ClipboardItem({ "image/png": image }),
      ]);
      notify("Card copiado.");
    } catch {
      notify("Não foi possível copiar o card.");
    }
  }
  return (
    <Modal title="Card da anotação" onClose={close}>
      <canvas
        ref={canvas}
        className="quote-preview"
        aria-label={`Prévia do card da página ${note.page}`}
      />
      <div className="fit-actions">
        {shareFile && navigator.canShare?.({ files: [shareFile] }) ? (
          <>
            <button className="fit-primary" onClick={() => void share()}>
              Compartilhar card
            </button>
            <button className="fit-secondary" onClick={() => void download()}>
              Baixar PNG
            </button>
          </>
        ) : (
          <button className="fit-primary" onClick={() => void download()}>
            Baixar PNG
          </button>
        )}
        <button className="fit-secondary" onClick={() => void copy()}>
          Copiar
        </button>
        <button className="fit-secondary" onClick={close}>
          Fechar
        </button>
      </div>
    </Modal>
  );
}
