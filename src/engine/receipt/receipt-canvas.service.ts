import type { ReceiptRenderModel } from "@shared/types/receipt";
import { FitilhoDomainError } from "@shared/errors/domain-errors";
import { drawFicha } from "@engine/receipt/ficha-renderer";
import { drawCupom } from "@engine/receipt/cupom-renderer";
import { drawZine } from "@engine/receipt/zine-renderer";
export function renderReceiptCanvas(
  model: ReceiptRenderModel,
  canvas: HTMLCanvasElement = document.createElement("canvas"),
): HTMLCanvasElement {
  const renderer = {
    ficha_biblioteca: drawFicha,
    recibo_termico: drawCupom,
    zine_risografia: drawZine,
  }[model.style];
  if (!renderer) throw new FitilhoDomainError("Tema de recibo inválido.");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new FitilhoDomainError("Canvas indisponível.");
  renderer(ctx, model);
  return canvas;
}
export async function renderReceiptPng(
  model: ReceiptRenderModel,
): Promise<Blob> {
  if (typeof document !== "undefined" && document.fonts)
    await document.fonts.ready.catch(() => undefined);
  const canvas = renderReceiptCanvas(model);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new FitilhoDomainError("Não foi possível gerar o PNG."));
        return;
      }
      resolve(blob);
    }, "image/png"),
  );
}
