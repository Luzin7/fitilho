import {
  CanvasUnavailableError,
  CardRenderError,
} from "@shared/errors/domain-errors";
import type { ReceiptStyleId } from "@shared/types/receipt";

export interface RetrospectiveModel {
  year: number;
  pages: number;
  books: number;
  longest: string;
  reader: string;
  style: ReceiptStyleId;
}

export async function renderRetrospectivePng(
  model: RetrospectiveModel,
): Promise<Blob> {
  await document.fonts?.ready.catch(() => undefined);
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new CanvasUnavailableError("Canvas indisponível");
  const dark = model.style === "zine_risografia";
  ctx.fillStyle = dark
    ? "#7a2e3a"
    : model.style === "recibo_termico"
      ? "#fffaf1"
      : "#f6f2ea";
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = dark ? "#fffaf1" : "#241a18";
  ctx.font = "36px sans-serif";
  ctx.fillText("FITILHO · SUA MEMÓRIA DE LEITURA", 90, 155);
  ctx.font = "bold 112px Georgia, serif";
  ctx.fillText(`Retrospectiva ${model.year}`, 90, 355, 900);
  ctx.font = "96px Georgia, serif";
  ctx.fillText(`${model.pages.toLocaleString("pt-BR")} páginas`, 90, 655, 900);
  ctx.fillText(
    `${model.books} ${model.books === 1 ? "livro lido" : "livros lidos"}`,
    90,
    855,
    900,
  );
  ctx.font = "40px sans-serif";
  ctx.fillText("MAIOR LIVRO CONCLUÍDO", 90, 1110);
  ctx.font = "64px Georgia, serif";
  let title = model.longest || "Sua próxima leitura espera por você";
  while (title.length > 1 && ctx.measureText(title).width > 900)
    title = `${title.slice(0, -2).replace(/…$/, "")}…`;
  ctx.fillText(title, 90, 1200);
  ctx.font = "40px sans-serif";
  ctx.fillText(model.reader || "Leitor do Fitilho", 90, 1670, 900);
  ctx.fillText("Feito no Fitilho", 90, 1790);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob
          ? resolve(blob)
          : reject(new CardRenderError("Não foi possível gerar o cartão.")),
      "image/png",
    ),
  );
}
