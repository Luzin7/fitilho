import { expect, it } from "vitest";
import { buildReceiptModel } from "@engine";
import { seedDemoClub } from "@shared/testing/club-fixture";
import type { ReceiptOptions } from "@shared/types/receipt";

it("redacts locked notes and formats the date in São Paulo across a UTC day boundary", () => {
  const club = seedDemoClub();
  const options: ReceiptOptions = {
    style: "ficha_biblioteca",
    rating: 5,
    freakoutLevel: 4,
    selectedTropes: [],
    highlightedNoteIds: [club.notes[3].id, club.notes[9].id],
    readerSignature: "Lia",
    generatedAtIso: "2026-01-01T00:30:00Z",
  };
  const receipt = buildReceiptModel(club, options);
  expect(receipt.redactedNotes.map((note) => note.redactedLabel)).toEqual([
    "[CENSURADO · PÁG. 72]",
    "[CENSURADO · PÁG. 280]",
  ]);
  expect(JSON.stringify(receipt)).not.toContain(club.notes[3].body);
  expect(JSON.stringify(receipt)).not.toContain(club.notes[9].body);
  expect(receipt.dateLabelPtBr).toBe("31 de dezembro de 2025");
  expect(receipt.footerWatermark).toBe("Feito no Fitilho");
  expect(buildReceiptModel(club, options)).toEqual(receipt);
});

it("accepts half-star ratings and rejects values outside the scale", () => {
  const club = seedDemoClub();
  const options: ReceiptOptions = {
    style: "ficha_biblioteca",
    rating: 3.5,
    freakoutLevel: 3,
    selectedTropes: [],
    highlightedNoteIds: [],
    readerSignature: "Lia",
    generatedAtIso: "2026-01-01T00:00:00Z",
  };
  expect(buildReceiptModel(club, options).rating).toBe(3.5);
  for (const rating of [0, 0.25, 5.5, NaN])
    expect(() =>
      buildReceiptModel(club, {
        ...options,
        rating: rating as ReceiptOptions["rating"],
      }),
    ).toThrow();
});
