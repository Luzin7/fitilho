import type { CoverThemeId } from "@shared/types/club";
import type { ReceiptRenderModel } from "@shared/types/receipt";
import { OrelhaDomainError } from "@shared/errors/domain-errors";
const color = {
  paper: "#F6F1E6",
  sheet: "#FCF9F3",
  ink: "#171412",
  muted: "#595047",
  rule: "#DFD6C5",
  wine: "#7E192E",
  highlight: "#F5E48A",
  redaction: "#11100F",
  blue: "#1B2A59",
  riso: "#9E1B32",
  cream: "#F4EBDD",
};
const covers: Record<CoverThemeId, string> = {
  sebo_creme: "#ead8b4",
  noturno_tinta: "#27233a",
  risografia_terracota: "#a65342",
  floresta_classico: "#244d3a",
};
type Context = CanvasRenderingContext2D;
interface TextOptions {
  text: string;
  x: number;
  y: number;
  width: number;
  step: number;
  maxLines: number;
}
function wrap(
  ctx: Context,
  { text, x, y, width, step, maxLines }: TextOptions,
): number {
  let line = "",
    count = 0;
  for (const word of text.split(/\s+/)) {
    const next = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(next).width > width) {
      ctx.fillText(line, x, y, width);
      y += step;
      count++;
      line = word;
      if (count >= maxLines) return y;
      continue;
    }
    line = next;
  }
  if (line && count < maxLines) {
    ctx.fillText(line, x, y, width);
    y += step;
  }
  return y;
}
function line(
  ctx: Context,
  {
    x1,
    y1,
    x2,
    y2,
    stroke = color.ink,
    width = 2,
  }: {
    x1: number;
    y1: number;
    x2: number;
    y2: number;
    stroke?: string;
    width?: number;
  },
) {
  ctx.strokeStyle = stroke;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.stroke();
}
function text(
  ctx: Context,
  {
    value,
    x,
    y,
    font,
    fill = color.ink,
    maxWidth = 900,
  }: {
    value: string;
    x: number;
    y: number;
    font: string;
    fill?: string;
    maxWidth?: number;
  },
) {
  ctx.fillStyle = fill;
  ctx.font = font;
  ctx.fillText(value, x, y, maxWidth);
}
function drawOrelhaMark(
  ctx: Context,
  {
    x,
    y,
    scale,
    paper,
    ink,
    accent,
  }: {
    x: number;
    y: number;
    scale: number;
    paper: string;
    ink: string;
    accent: string;
  },
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.fillStyle = paper;
  const ribbon = () => {
    ctx.beginPath();
    ctx.moveTo(5, 2);
    ctx.lineTo(21, 2);
    ctx.lineTo(21, 33);
    ctx.lineTo(13, 26);
    ctx.lineTo(5, 33);
    ctx.closePath();
  };
  ribbon();
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.fillRect(5, 2, 16, 6.5);
  ctx.strokeStyle = ink;
  ctx.lineWidth = 1.75;
  ribbon();
  ctx.stroke();
  ctx.restore();
}
function noteY(index: number, count: number): number {
  return count === 1 ? 1320 : 1200 + (index * 300) / (count - 1);
}
function hash(value: string): number {
  let n = 2166136261;
  for (const character of value)
    n = Math.imul(n ^ character.charCodeAt(0), 16777619);
  return n >>> 0;
}
function drawNotes(
  ctx: Context,
  {
    model,
    style,
  }: { model: ReceiptRenderModel; style: "ficha" | "cupom" | "zine" },
) {
  const notes = model.redactedNotes.slice(0, 3);
  const x = style === "ficha" ? 148 : style === "zine" ? 64 : 112;
  if (!notes.length || (notes.length === 1 && style === "cupom"))
    text(ctx, {
      value: "Cada página guarda uma descoberta.",
      x,
      y: style === "cupom" ? 1280 : 1300,
      font: "italic 30px Newsreader, Georgia, serif",
      fill: style === "zine" ? color.blue : color.muted,
    });
  if (!notes.length) {
    text(ctx, {
      value: "Um espaço guardado para suas próximas leituras.",
      x,
      y: 1500,
      font: "italic 30px Newsreader, Georgia, serif",
      fill: style === "zine" ? color.blue : color.muted,
    });
    return;
  }
  notes.forEach((note, index) => {
    const y =
      style === "cupom"
        ? 1440 - (notes.length - 1 - index) * 125
        : noteY(index, notes.length);
    const seed = hash(`${note.id}:${note.page}`);
    const ink = style === "zine" ? color.blue : color.redaction;
    text(ctx, {
      value: `pág. ${note.page} · ${note.authorHandle}`,
      x,
      y: y - 50,
      font: '500 25px "IBM Plex Mono", monospace',
      fill: ink,
      maxWidth: 820,
    });
    ctx.fillStyle = ink;
    ctx.fillRect(x, y - 28, 370 + (seed % 100), 31);
    ctx.fillRect(x + 495, y - 28, 230 + (seed % 80), 31);
    ctx.fillRect(x, y + 18, 310 + (seed % 130), 26);
    ctx.fillRect(x + 500, y + 18, 150 + (seed % 120), 26);
    ctx.fillStyle = style === "zine" ? color.cream : color.highlight;
    ctx.fillRect(x + 15, y - 25, 145, 25);
    text(ctx, {
      value: "SIGILO",
      x: x + 22,
      y: y - 6,
      font: '600 19px "IBM Plex Mono", monospace',
      fill: color.ink,
      maxWidth: 130,
    });
  });
}
function drawProgress(ctx: Context, model: ReceiptRenderModel) {
  text(ctx, {
    value: `Página ${model.currentPage} de ${model.totalPages}`,
    x: 148,
    y: 642,
    font: '500 24px "IBM Plex Mono", monospace',
    fill: color.muted,
  });
  line(ctx, {
    x1: 148,
    y1: 675,
    x2: 960,
    y2: 675,
    stroke: "#756A5F",
    width: 3,
  });
  line(ctx, {
    x1: 148,
    y1: 675,
    x2: 148 + (812 * Math.max(0, Math.min(100, model.progressPercent))) / 100,
    y2: 675,
    stroke: color.wine,
    width: 6,
  });
}
function drawMetrics(
  ctx: Context,
  { model, style }: { model: ReceiptRenderModel; style: "ficha" | "zine" },
) {
  const ink = style === "zine" ? color.blue : color.ink;
  const accent = style === "zine" ? color.riso : color.wine;
  const x = style === "zine" ? 64 : 148;
  text(ctx, {
    value: "AVALIAÇÃO",
    x,
    y: 752,
    font: '600 22px "IBM Plex Mono", monospace',
    fill: ink,
  });
  text(ctx, {
    value: "IMPRESSÃO DA LEITURA",
    x: 550,
    y: 752,
    font: '600 22px "IBM Plex Mono", monospace',
    fill: ink,
  });
  for (let i = 0; i < 5; i++) {
    ctx.fillStyle = "#c5b9aa";
    ctx.beginPath();
    ctx.arc(x + 15 + i * 55, 805, 15, 0, Math.PI * 2);
    ctx.fill();
    const amount = Math.max(0, Math.min(1, model.rating - i));
    if (amount > 0) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(x + i * 55, 790, 30 * amount, 30);
      ctx.clip();
      ctx.fillStyle = accent;
      ctx.beginPath();
      ctx.arc(x + 15 + i * 55, 805, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = i < model.freakoutLevel ? ink : "#c5b9aa";
    ctx.fillRect(558 + i * 52, 820 - i * 7, 27, 26 + i * 7);
  }
}
function drawTropes(
  ctx: Context,
  {
    model,
    y,
    ink,
    x = 148,
  }: { model: ReceiptRenderModel; y: number; ink: string; x?: number },
) {
  if (!model.selectedTropes.length) return;
  text(ctx, {
    value: "MARGINALIA · TROPOS",
    x,
    y,
    font: '600 21px "IBM Plex Mono", monospace',
    fill: ink,
  });
  text(ctx, {
    value: model.selectedTropes.join("  /  "),
    x,
    y: y + 46,
    font: "italic 30px Newsreader, Georgia, serif",
    fill: ink,
    maxWidth: 800,
  });
}
function drawFooter(
  ctx: Context,
  { model, style }: { model: ReceiptRenderModel; style: "ficha" | "zine" },
) {
  const ink = style === "zine" ? color.blue : color.ink;
  const accent = style === "zine" ? color.riso : color.wine;
  const x = style === "zine" ? 64 : 148;
  line(ctx, {
    x1: x,
    y1: 1642,
    x2: style === "zine" ? 1016 : 960,
    y2: 1642,
    stroke: ink,
  });
  drawOrelhaMark(ctx, {
    x: style === "zine" ? 64 : 900,
    y: 1680,
    scale: 2.2,
    paper: style === "zine" ? color.cream : color.sheet,
    ink,
    accent,
  });
  const tx = style === "zine" ? 150 : 148;
  text(ctx, {
    value: `Lido por ${model.readerSignature}`,
    x: tx,
    y: 1705,
    font: "italic 32px Newsreader, Georgia, serif",
    fill: ink,
    maxWidth: 700,
  });
  text(ctx, {
    value: `${model.footerWatermark} · leitura sem spoiler`,
    x: tx,
    y: 1760,
    font: '500 21px "IBM Plex Mono", monospace',
    fill: ink,
    maxWidth: 700,
  });
}
function drawFicha(ctx: Context, model: ReceiptRenderModel) {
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
function drawCupom(ctx: Context, model: ReceiptRenderModel) {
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
function drawZine(ctx: Context, model: ReceiptRenderModel) {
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
export function renderReceiptCanvas(
  model: ReceiptRenderModel,
  canvas: HTMLCanvasElement = document.createElement("canvas"),
): HTMLCanvasElement {
  const renderer = {
    ficha_biblioteca: drawFicha,
    recibo_termico: drawCupom,
    zine_risografia: drawZine,
  }[model.style];
  if (!renderer) throw new OrelhaDomainError("Tema de recibo inválido.");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new OrelhaDomainError("Canvas indisponível.");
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
        reject(new OrelhaDomainError("Não foi possível gerar o PNG."));
        return;
      }
      resolve(blob);
    }, "image/png"),
  );
}
