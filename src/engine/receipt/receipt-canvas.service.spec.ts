import { afterEach, expect, it, vi } from "vitest";
import { seedDemoClub } from "@engine/demo/seed-demo-club.service";
import { buildReceiptModel } from "@engine/receipt/receipt-model.service";
import {
  renderReceiptCanvas,
  renderReceiptPng,
} from "@engine/receipt/receipt-canvas.service";
afterEach(() => vi.unstubAllGlobals());
function fixture() {
  return buildReceiptModel(seedDemoClub(), {
    style: "ficha_biblioteca",
    rating: 5,
    freakoutLevel: 4,
    selectedTropes: [],
    highlightedNoteIds: [],
    readerSignature: "Leitora",
    generatedAtIso: "2026-01-01T00:00:00Z",
  });
}
function canvasFixture() {
  const fills: Array<{ color: string; x: number; y: number }> = [];
  const strokes: string[] = [];
  const fillText = vi.fn();
  const context = {
    fillStyle: "",
    strokeStyle: "",
    font: "",
    lineWidth: 0,
    globalAlpha: 1,
    fillRect: vi.fn(function (
      this: { fillStyle: string },
      x: number,
      y: number,
    ) {
      fills.push({ color: this.fillStyle, x, y });
    }),
    fillText,
    measureText: vi.fn((_value: string) => ({ width: 10 })),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    rect: vi.fn(),
    clip: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    stroke: vi.fn(function (this: { strokeStyle: string }) {
      strokes.push(this.strokeStyle);
    }),
    fill: vi.fn(),
    closePath: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    translate: vi.fn(),
    scale: vi.fn(),
    rotate: vi.fn(),
    arc: vi.fn(),
    setLineDash: vi.fn(),
  };
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => context,
    toBlob: (callback: (blob: Blob) => void) =>
      callback(new Blob(["png"], { type: "image/png" })),
  } as unknown as HTMLCanvasElement;
  return { canvas, context, fills, strokes };
}
const ribbonMarks = {
  ficha_biblioteca: {
    x: 900,
    y: 1680,
    scale: 2.2,
    accent: "#7E192E",
    ink: "#171412",
    inkStrokes: 3,
  },
  recibo_termico: {
    x: 518,
    y: 145,
    scale: 1.7,
    accent: "#7E192E",
    ink: "#171412",
    inkStrokes: 1,
  },
  zine_risografia: {
    x: 64,
    y: 1680,
    scale: 2.2,
    accent: "#9E1B32",
    ink: "#1B2A59",
    inkStrokes: 3,
  },
} as const;
it("applies the chosen book cover theme", () => {
  const model = fixture();
  const { canvas, fills } = canvasFixture();
  renderReceiptCanvas({ ...model, coverTheme: "sebo_creme" }, canvas);
  renderReceiptCanvas({ ...model, coverTheme: "noturno_tinta" }, canvas);
  expect(
    fills
      .filter((item) => item.x === 916 && item.y === 273)
      .map((item) => item.color),
  ).toEqual(["#ead8b4", "#27233a"]);
});
it("measures the club name using the same font used to draw it", () => {
  const model = fixture();
  const { canvas, context } = canvasFixture();
  let measuredFont = "";
  context.measureText.mockImplementation(function (
    this: { font: string },
    value: string,
  ) {
    if (value === model.clubName) measuredFont = this.font;
    return { width: 10 };
  });
  renderReceiptCanvas(model, canvas);
  expect(measuredFont).toBe('600 27px "Instrument Sans", sans-serif');
});
it("removes the tall swatch and redundant reading-progress line from the library card", () => {
  const { canvas, context } = canvasFixture();
  renderReceiptCanvas(fixture(), canvas);
  expect(context.fillRect).not.toHaveBeenCalledWith(945, 250, 24, 310);
  expect(context.fillText.mock.calls.flat().join(" ")).not.toContain(
    "Leitura em curso",
  );
});
it("centers the coupon header, date and code and aligns tropes to its margin", () => {
  const model = {
    ...fixture(),
    style: "recibo_termico" as const,
    selectedTropes: ["mistério"],
  };
  const { canvas, context } = canvasFixture();
  renderReceiptCanvas(model, canvas);
  expect(context.fillText).toHaveBeenCalledWith(
    "FITILHO · CUPOM DE LEITURA",
    540,
    265,
    650,
  );
  expect(context.fillText).toHaveBeenCalledWith(
    model.dateLabelPtBr,
    540,
    350,
    800,
  );
  expect(context.fillText).toHaveBeenCalledWith(
    "MARGINALIA · TROPOS",
    112,
    1000,
    900,
  );
  expect(context.fillText).toHaveBeenCalledWith(
    "FIT-0048-0304",
    540,
    1680,
    900,
  );
});
it("aligns the zine trope heading and redactions to the left grid", () => {
  const model = {
    ...fixture(),
    style: "zine_risografia" as const,
    selectedTropes: ["mistério"],
    redactedNotes: [
      {
        id: "a",
        page: 12,
        authorHandle: "leitora",
        teaserPrefix: "",
        redactedLabel: "",
      },
    ],
  };
  const { canvas, context } = canvasFixture();
  renderReceiptCanvas(model, canvas);
  expect(context.fillText).toHaveBeenCalledWith(
    "MARGINALIA · TROPOS",
    64,
    914,
    900,
  );
  expect(context.fillText).toHaveBeenCalledWith(
    "pág. 12 · leitora",
    64,
    1270,
    820,
  );
});
it.each(["ficha_biblioteca", "zine_risografia"] as const)(
  "avoids overlapping text with a single redacted note in %s",
  (style) => {
    const note = {
      id: "a",
      page: 12,
      authorHandle: "leitora",
      teaserPrefix: "",
      redactedLabel: "",
    };
    const { canvas, context } = canvasFixture();
    renderReceiptCanvas({ ...fixture(), style, redactedNotes: [note] }, canvas);
    expect(context.fillText).not.toHaveBeenCalledWith(
      "Cada página guarda uma descoberta.",
      expect.anything(),
      expect.anything(),
      expect.anything(),
    );
    expect(context.fillText).toHaveBeenCalledWith(
      "pág. 12 · leitora",
      style === "ficha_biblioteca" ? 148 : 64,
      1270,
      820,
    );
    expect(context.fillRect).toHaveBeenCalledWith(
      style === "ficha_biblioteca" ? 148 : 64,
      1292,
      expect.any(Number),
      31,
    );
  },
);
it("omits the trope section when no trope was selected", () => {
  const { canvas, context } = canvasFixture();
  renderReceiptCanvas(fixture(), canvas);
  expect(context.fillText.mock.calls.flat().join(" ")).not.toContain(
    "Nenhum selecionado",
  );
  expect(context.fillText.mock.calls.flat().join(" ")).not.toContain("TROPOS");
});
it("gives the three demo candidates distinct covers", () => {
  expect(
    new Set(seedDemoClub().candidates.map((candidate) => candidate.coverTheme))
      .size,
  ).toBe(3);
});
it("waits for fonts before drawing the PNG", async () => {
  let complete!: () => void;
  const ready = new Promise<void>((resolve) => {
    complete = resolve;
  });
  const { canvas, context } = canvasFixture();
  vi.stubGlobal("document", { fonts: { ready }, createElement: () => canvas });
  const rendering = renderReceiptPng(fixture());
  expect(context.fillText).not.toHaveBeenCalled();
  complete();
  expect((await rendering).type).toBe("image/png");
  expect(context.fillText).toHaveBeenCalled();
});
it.each(["ficha_biblioteca", "recibo_termico", "zine_risografia"] as const)(
  "draws the fitilho ribbon with a swallowtail notch and an accent head in %s",
  (style) => {
    const { canvas, context, fills, strokes } = canvasFixture();
    renderReceiptCanvas({ ...fixture(), style }, canvas);
    const mark = ribbonMarks[style];
    expect(context.translate).toHaveBeenCalledWith(mark.x, mark.y);
    expect(context.scale).toHaveBeenCalledWith(mark.scale, mark.scale);
    expect(context.moveTo).toHaveBeenCalledWith(5, 2);
    expect(context.lineTo).toHaveBeenCalledWith(21, 2);
    expect(context.lineTo).toHaveBeenCalledWith(21, 33);
    expect(context.lineTo).toHaveBeenCalledWith(13, 26);
    expect(context.lineTo).toHaveBeenCalledWith(5, 33);
    expect(fills.filter((item) => item.color === mark.accent)).toEqual([
      { color: mark.accent, x: 5, y: 2 },
    ]);
    expect(context.stroke).toHaveBeenCalled();
    expect(strokes.filter((value) => value === mark.ink)).toHaveLength(
      mark.inkStrokes,
    );
  },
);
it.each(["ficha_biblioteca", "recibo_termico", "zine_risografia"] as const)(
  "renders 1080 x 1920 for %s",
  (style) => {
    const { canvas } = canvasFixture();
    renderReceiptCanvas({ ...fixture(), style }, canvas);
    expect(canvas.width).toBe(1080);
    expect(canvas.height).toBe(1920);
  },
);

it("renders half a rating mark and formats fractional ratings in the coupon", () => {
  const { canvas, context } = canvasFixture();
  renderReceiptCanvas({ ...fixture(), rating: 3.5 }, canvas);
  expect(context.rect).toHaveBeenCalledWith(313, 790, 15, 30);
  renderReceiptCanvas(
    { ...fixture(), rating: 3.5, style: "recibo_termico" },
    canvas,
  );
  expect(context.fillText).toHaveBeenCalledWith(
    "3,5 / 5",
    expect.any(Number),
    expect.any(Number),
    400,
  );
});
