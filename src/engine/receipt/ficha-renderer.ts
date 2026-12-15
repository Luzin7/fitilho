import type { ReceiptRenderModel } from "@shared/types/receipt";
import {
  color, covers, wrap, line, text, drawNotes, drawProgress,
  drawMetrics, drawTropes, drawFooter,
} from "@engine/receipt/canvas-primitives";
import type { Context } from "@engine/receipt/canvas-primitives";
function drawFichaFrame(ctx: Context, model: ReceiptRenderModel) {
  ctx.fillStyle = color.paper;
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = covers[model.coverTheme];
  ctx.fillRect(916, 273, 38, 38);
  for (let y = 640; y <= 1760; y += 56)
    line(ctx, { x1: 75, y1: y, x2: 1005, y2: y, stroke: color.rule, width: 1 });
  line(ctx, {
    x1: 116,
    y1: 96,
    x2: 116,
    y2: 1824,
    stroke: "#C9A3AA",
    width: 1,
  });
  line(ctx, {
    x1: 122,
    y1: 96,
    x2: 122,
    y2: 1824,
    stroke: "#C9A3AA",
    width: 1,
  });
  ctx.strokeStyle = color.ink;
  ctx.lineWidth = 2;
  ctx.strokeRect(56, 80, 968, 1760);
  ctx.strokeStyle = "#756A5F";
  ctx.lineWidth = 1;
  ctx.strokeRect(66, 90, 948, 1740);
  text(ctx, {
    value: `FICHA DE LEITURA  ·  PÁG. ${model.currentPage}/${model.totalPages}`,
    x: 148,
    y: 158,
    font: '600 22px "IBM Plex Mono", monospace',
    fill: color.muted,
    maxWidth: 600,
  });
  text(ctx, {
    value: model.dateLabelPtBr,
    x: 660,
    y: 198,
    font: '22px "IBM Plex Mono", monospace',
    fill: color.muted,
    maxWidth: 300,
  });
  line(ctx, { x1: 148, y1: 222, x2: 960, y2: 222 });
}
function drawFichaBook(ctx: Context, model: ReceiptRenderModel) {
ctx.font = '600 27px "Instrument Sans", sans-serif';
  ctx.fillStyle = color.highlight;
  ctx.fillRect(
    144,
    262,
    Math.min(600, ctx.measureText(model.clubName).width + 50),
    40,
  );
  text(ctx, {
    value: model.clubName,
    x: 154,
    y: 291,
    font: '600 27px "Instrument Sans", sans-serif',
    maxWidth: 570,
  });
  ctx.fillStyle = color.ink;
  ctx.font = "700 62px Newsreader, Georgia, serif";
  const end = wrap(ctx, {
    text: model.bookTitle,
    x: 148,
    y: 370,
    width: 610,
    step: 72,
    maxLines: 3,
  });
  text(ctx, {
    value: model.bookAuthor,
    x: 148,
    y: end + 12,
    font: "italic 34px Newsreader, Georgia, serif",
    fill: "#433B34",
    maxWidth: 600,
  });
}
function drawFichaStamp(ctx: Context, model: ReceiptRenderModel) {
  ctx.save();
  ctx.translate(850, 465);
  ctx.rotate(-0.157);
  ctx.strokeStyle = color.wine;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(0, 0, 104, 0, Math.PI * 2);
  ctx.stroke();
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(0, 0, 94, 0, Math.PI * 2);
  ctx.stroke();
  ctx.textAlign = "center";
  text(ctx, {
    value: "FITILHO · CLUBE",
    x: 0,
    y: -45,
    font: '600 18px "IBM Plex Mono", monospace',
    fill: color.wine,
    maxWidth: 150,
  });
  text(ctx, {
    value: `${model.progressPercent}%`,
    x: 0,
    y: 16,
    font: "700 48px Newsreader, Georgia, serif",
    fill: color.wine,
    maxWidth: 135,
  });
  text(ctx, {
    value: `NOTA ${model.rating.toLocaleString("pt-BR")}/5`,
    x: 0,
    y: 57,
    font: '600 19px "IBM Plex Mono", monospace',
    fill: color.wine,
  });
  ctx.restore();
  drawProgress(ctx, model);
  drawMetrics(ctx, { model, style: "ficha" });
  drawTropes(ctx, { model, y: 915, ink: color.muted });
  text(ctx, {
    value: "ANOTAÇÕES EM SIGILO NO CLUBE",
    x: 148,
    y: 1030,
    font: '600 22px "IBM Plex Mono", monospace',
  });
  drawNotes(ctx, { model, style: "ficha" });
  drawFooter(ctx, { model, style: "ficha" });
}
export function drawFicha(ctx: Context, model: ReceiptRenderModel) {
  drawFichaFrame(ctx, model);
  drawFichaBook(ctx, model);
  drawFichaStamp(ctx, model);
}
