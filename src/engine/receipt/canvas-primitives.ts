import type { CoverThemeId } from "@shared/types/club";
import type { ReceiptRenderModel } from "@shared/types/receipt";
export const color = {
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
export const covers: Record<CoverThemeId, string> = {
  sebo_creme: "#ead8b4",
  noturno_tinta: "#27233a",
  risografia_terracota: "#a65342",
  floresta_classico: "#244d3a",
};
export type Context = CanvasRenderingContext2D;
interface TextOptions {
  text: string;
  x: number;
  y: number;
  width: number;
  step: number;
  maxLines: number;
}
export function wrap(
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
export function line(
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
export function text(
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
export function drawOrelhaMark(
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
export function hash(value: string): number {
  let n = 2166136261;
  for (const character of value)
    n = Math.imul(n ^ character.charCodeAt(0), 16777619);
  return n >>> 0;
}
export function drawNotes(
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
export function drawProgress(ctx: Context, model: ReceiptRenderModel) {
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
export function drawMetrics(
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
export function drawTropes(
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
export function drawFooter(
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
