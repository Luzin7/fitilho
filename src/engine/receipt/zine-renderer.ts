import type { ReceiptRenderModel } from "@shared/types/receipt";
import { color, wrap, line, text, drawNotes, drawMetrics, drawTropes, drawFooter } from "@engine/receipt/canvas-primitives";
import type { Context } from "@engine/receipt/canvas-primitives";
function drawGrain(ctx: Context) {
  let state = 2026;
  ctx.save();
  ctx.globalAlpha = 0.035;
  ctx.fillStyle = color.blue;
  for (let i = 0; i < 5000; i++) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const x = state % 1080;
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    ctx.fillRect(x, state % 1920, 2, 2);
  }
  ctx.restore();
}
function drawFold(ctx: Context) {
  ctx.fillStyle = "#E4D7C3";
  ctx.beginPath();
  ctx.moveTo(900, 0);
  ctx.lineTo(1080, 0);
  ctx.lineTo(1080, 180);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = color.riso;
  ctx.beginPath();
  ctx.moveTo(900, 0);
  ctx.lineTo(900, 180);
  ctx.lineTo(1080, 180);
  ctx.closePath();
  ctx.fill();
}
function drawZineCover(ctx: Context, model: ReceiptRenderModel) {
  ctx.fillStyle = color.cream;
  ctx.fillRect(0, 0, 1080, 1920);
  drawGrain(ctx);
  drawFold(ctx);
  ctx.strokeStyle = color.riso;
  ctx.lineWidth = 3;
  ctx.strokeRect(52, 144, 802, 530);
  ctx.fillStyle = color.blue;
  ctx.fillRect(40, 132, 802, 530);
  text(ctx, {
    value: model.clubName.toUpperCase(),
    x: 64,
    y: 200,
    font: '600 25px "IBM Plex Mono", monospace',
    fill: color.cream,
    maxWidth: 710,
  });
  ctx.fillStyle = color.cream;
  ctx.font = "700 74px Newsreader, Georgia, serif";
  const end = wrap(ctx, {
    text: model.bookTitle,
    x: 64,
    y: 295,
    width: 700,
    step: 82,
    maxLines: 3,
  });
  text(ctx, {
    value: model.bookAuthor,
    x: 64,
    y: end + 25,
    font: "italic 34px Newsreader, Georgia, serif",
    fill: color.cream,
    maxWidth: 700,
  });
}
function drawZineProgress(ctx: Context, model: ReceiptRenderModel) {
text(ctx, {
    value: String(model.currentPage),
    x: 875,
    y: 440,
    font: "700 102px Newsreader, Georgia, serif",
    fill: color.riso,
    maxWidth: 150,
  });
  text(ctx, {
    value: `/ ${model.totalPages}`,
    x: 885,
    y: 505,
    font: '600 26px "IBM Plex Mono", monospace',
    fill: color.blue,
    maxWidth: 150,
  });
  text(ctx, {
    value: `${model.progressPercent}%`,
    x: 885,
    y: 580,
    font: '600 30px "IBM Plex Mono", monospace',
    fill: color.riso,
  });
}
function drawZineDetails(ctx: Context, model: ReceiptRenderModel) {
  ctx.strokeStyle = color.blue;
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 705, 940, 175);
  drawMetrics(ctx, { model, style: "zine" });
  drawTropes(ctx, { model, y: 914, ink: color.blue, x: 64 });
  line(ctx, {
    x1: 64,
    y1: 1000,
    x2: 1016,
    y2: 1000,
    stroke: color.blue,
    width: 4,
  });
  text(ctx, {
    value: "SIGILO DE LEITURA · NÃO ABRA ANTES",
    x: 64,
    y: 1040,
    font: '600 24px "IBM Plex Mono", monospace',
    fill: color.riso,
    maxWidth: 920,
  });
  drawNotes(ctx, { model, style: "zine" });
  drawFooter(ctx, { model, style: "zine" });
}
export function drawZine(ctx: Context, model: ReceiptRenderModel) {
  drawZineCover(ctx, model);
  drawZineProgress(ctx, model);
  drawZineDetails(ctx, model);
}
