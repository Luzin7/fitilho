import type { ReceiptRenderModel } from "@shared/types/receipt";
import { color, hash, wrap, line, text, drawOrelhaMark, drawNotes, drawTropes } from "@engine/receipt/canvas-primitives";
import type { Context } from "@engine/receipt/canvas-primitives";
function paperEdges(ctx: Context) {
  ctx.fillStyle = "#E4DDD0";
  ctx.fillRect(0, 0, 1080, 1920);
  ctx.fillStyle = "#FAF8F2";
  ctx.beginPath();
  ctx.moveTo(64, 110);
  for (let x = 64; x <= 1016; x += 24)
    ctx.lineTo(x, ((x - 64) / 24) % 2 ? 110 : 96);
  ctx.lineTo(1016, 1810);
  for (let x = 1016; x >= 64; x -= 24)
    ctx.lineTo(x, ((1016 - x) / 24) % 2 ? 1810 : 1824);
  ctx.closePath();
  ctx.fill();
}
function dottedLine(ctx: Context, y: number) {
  ctx.setLineDash([6, 8]);
  line(ctx, { x1: 112, y1: y, x2: 968, y2: y, stroke: "#4F4A44", width: 2 });
  ctx.setLineDash([]);
}
function dottedRow(
  ctx: Context,
  { label, value, y }: { label: string; value: string; y: number },
) {
  text(ctx, {
    value: label,
    x: 112,
    y,
    font: '24px "IBM Plex Mono", monospace',
    fill: "#4F4A44",
  });
  ctx.font = '600 26px "IBM Plex Mono", monospace';
  const size = ctx.measureText(value).width;
  text(ctx, {
    value: ". ".repeat(35),
    x: 400,
    y,
    font: '22px "IBM Plex Mono", monospace',
    fill: "#4F4A44",
    maxWidth: Math.max(30, 550 - size),
  });
  text(ctx, {
    value,
    x: 968 - size,
    y,
    font: '600 26px "IBM Plex Mono", monospace',
    maxWidth: 400,
  });
}
function drawBarcode(ctx: Context, model: ReceiptRenderModel) {
  let state = hash(`${model.bookTitle}:${model.currentPage}`);
  let x = 170;
  ctx.fillStyle = color.ink;
  while (x < 910) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const width = 3 + (state % 3) * 3;
    ctx.fillRect(x, 1540, width, 105);
    x += width + 4 + (state % 5);
  }
}
function drawCupomHeader(ctx: Context, model: ReceiptRenderModel) {
  paperEdges(ctx);
  drawOrelhaMark(ctx, {
    x: 518,
    y: 145,
    scale: 1.7,
    paper: "#FAF8F2",
    ink: color.ink,
    accent: color.wine,
  });
  ctx.save();
  ctx.textAlign = "center";
  text(ctx, {
    value: "FITILHO · CUPOM DE LEITURA",
    x: 540,
    y: 265,
    font: '600 28px "IBM Plex Mono", monospace',
    maxWidth: 650,
  });
  text(ctx, {
    value: model.clubName.toUpperCase(),
    x: 540,
    y: 310,
    font: '600 26px "IBM Plex Mono", monospace',
    maxWidth: 650,
  });
  text(ctx, {
    value: model.dateLabelPtBr,
    x: 540,
    y: 350,
    font: '22px "IBM Plex Mono", monospace',
    fill: color.muted,
    maxWidth: 800,
  });
  ctx.restore();
}
function drawCupomBook(ctx: Context, model: ReceiptRenderModel) {
dottedLine(ctx, 380);
  text(ctx, {
    value: "OBRA EM LEITURA",
    x: 112,
    y: 430,
    font: '22px "IBM Plex Mono", monospace',
    fill: color.muted,
  });
  ctx.font = "700 58px Newsreader, Georgia, serif";
  ctx.fillStyle = color.ink;
  const end = wrap(ctx, {
    text: model.bookTitle,
    x: 112,
    y: 485,
    width: 850,
    step: 52,
    maxLines: 2,
  });
  text(ctx, {
    value: model.bookAuthor,
    x: 112,
    y: end + 10,
    font: '26px "IBM Plex Mono", monospace',
    fill: color.muted,
  });
}
function drawCupomDetails(ctx: Context, model: ReceiptRenderModel) {
  dottedLine(ctx, 626);
  const rows = [
    ["PÁGINA ATUAL", `${model.currentPage} / ${model.totalPages}`],
    ["PROGRESSO", `${model.progressPercent}%`],
    ["AVALIAÇÃO", `${model.rating.toLocaleString("pt-BR")} / 5`],
    ["IMPRESSÃO DA LEITURA", `${model.freakoutLevel} / 5`],
  ];
  rows.forEach(([label, value], index) =>
    dottedRow(ctx, { label, value, y: 690 + index * 73 }),
  );
  drawTropes(ctx, { model, y: 1000, ink: color.ink, x: 112 });
  dottedLine(ctx, 1065);
  text(ctx, {
    value: "ANOTAÇÕES EM SIGILO · SEM SPOILER",
    x: 112,
    y: 1110,
    font: '600 22px "IBM Plex Mono", monospace',
    maxWidth: 850,
  });
  drawNotes(ctx, { model, style: "cupom" });
  drawBarcode(ctx, model);
  ctx.save();
  ctx.textAlign = "center";
  text(ctx, {
    value: `FIT-${String(model.currentPage).padStart(4, "0")}-${String(model.totalPages).padStart(4, "0")}`,
    x: 540,
    y: 1680,
    font: '22px "IBM Plex Mono", monospace',
  });
  ctx.restore();
  text(ctx, {
    value: `LEITOR(A): ${model.readerSignature.toUpperCase()}`,
    x: 112,
    y: 1730,
    font: '600 23px "IBM Plex Mono", monospace',
    maxWidth: 760,
  });
  text(ctx, {
    value: `${model.footerWatermark} · LEITURA SEM SPOILER`,
    x: 112,
    y: 1780,
    font: '22px "IBM Plex Mono", monospace',
    fill: color.muted,
    maxWidth: 760,
  });
}
export function drawCupom(ctx: Context, model: ReceiptRenderModel) {
  drawCupomHeader(ctx, model);
  drawCupomBook(ctx, model);
  drawCupomDetails(ctx, model);
}
