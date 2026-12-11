import type { CoverThemeId } from "./club";

export type ReceiptStyleId =
  "ficha_biblioteca" | "recibo_termico" | "zine_risografia";

export type BookRating = 0.5 | 1 | 1.5 | 2 | 2.5 | 3 | 3.5 | 4 | 4.5 | 5;

export interface ReceiptOptions {
  style: ReceiptStyleId;
  rating: BookRating;
  freakoutLevel: 1 | 2 | 3 | 4 | 5;
  selectedTropes: string[];
  highlightedNoteIds: string[];
  readerSignature: string;
  generatedAtIso: string;
}

export interface RedactedReceiptNote {
  id: string;
  page: number;
  authorHandle: string;
  teaserPrefix: string;
  redactedLabel: string;
}

export interface ReceiptRenderModel {
  style: ReceiptStyleId;
  clubName: string;
  bookTitle: string;
  bookAuthor: string;
  editionLabel: string;
  coverTheme: CoverThemeId;
  currentPage: number;
  totalPages: number;
  progressPercent: number;
  rating: number;
  freakoutLevel: number;
  selectedTropes: string[];
  redactedNotes: RedactedReceiptNote[];
  readerSignature: string;
  dateLabelPtBr: string;
  footerWatermark: string;
}
