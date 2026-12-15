import type { ReadingClub } from "@shared/types/club";
import type { ReceiptOptions, ReceiptRenderModel } from "@shared/types/receipt";
import { FitilhoDomainError } from "@shared/errors/domain-errors";
export function buildReceiptModel(
  club: ReadingClub,
  options: ReceiptOptions,
): ReceiptRenderModel {
  const date = new Date(options.generatedAtIso);
  if (
    Number.isNaN(date.getTime()) ||
    !Number.isFinite(options.rating) ||
    options.rating < 0.5 ||
    options.rating > 5 ||
    Math.round(options.rating * 2) !== options.rating * 2 ||
    !Number.isInteger(options.freakoutLevel) ||
    options.freakoutLevel < 1 ||
    options.freakoutLevel > 5
  )
    throw new FitilhoDomainError("Recibo inválido.");
  const redactedNotes = club.notes
    .filter((note) => options.highlightedNoteIds.includes(note.id))
    .slice(0, 3)
    .map((note) => ({
      id: note.id,
      page: note.page,
      authorHandle: note.authorHandle,
      teaserPrefix: `Nota na página ${note.page}`,
      redactedLabel: `[CENSURADO · PÁG. ${note.page}]`,
    }));
  return {
    style: options.style,
    clubName: club.name,
    bookTitle: club.book.title,
    bookAuthor: club.book.author,
    editionLabel: club.book.editionLabel,
    coverTheme: club.book.coverTheme,
    currentPage: club.currentPage,
    totalPages: club.book.totalPages,
    progressPercent: Math.floor(
      (club.currentPage * 100) / club.book.totalPages,
    ),
    rating: options.rating,
    freakoutLevel: options.freakoutLevel,
    selectedTropes: options.selectedTropes.slice(0, 3),
    redactedNotes,
    readerSignature: options.readerSignature,
    dateLabelPtBr: new Intl.DateTimeFormat("pt-BR", {
      dateStyle: "long",
      timeZone: "America/Sao_Paulo",
    }).format(date),
    footerWatermark: "Feito no Fitilho",
  };
}
