import { describe, expect, it } from "vitest";
import {
  emptyData,
  isPersonalData,
  isLocalClubs,
  isPersonalBackup,
} from "@features/shelf/model";

it("accepts valid half-star ratings in stored books and rejects other numbers", () => {
  const book = {
    id: "1",
    title: "Livro",
    author: "Autora",
    totalPages: 100,
    currentPage: 1,
    theme: "sebo_creme",
    notes: [],
    createdAt: "2026-01-01",
  };
  for (const rating of [
    null,
    undefined,
    0.5,
    1,
    1.5,
    2,
    2.5,
    3,
    3.5,
    4,
    4.5,
    5,
  ])
    expect(isPersonalData({ ...emptyData, books: [{ ...book, rating }] })).toBe(
      true,
    );
  for (const rating of [0, 0.25, 5.5, NaN])
    expect(isPersonalData({ ...emptyData, books: [{ ...book, rating }] })).toBe(
      false,
    );
});

const book = {
  id: "1",
  title: "Livro",
  author: "Autora",
  totalPages: 100,
  currentPage: 1,
  theme: "sebo_creme",
  notes: [],
  createdAt: "2026-01-01",
};
const club = {
  id: "c",
  name: "Clube",
  invite_code: "abc",
  current_page: 1,
  book,
  notes: [{ id: "n", page: 1, body: "Nota" }],
};
it("validates local clubs and rejects corrupted notes, pages and candidates", () => {
  expect(isLocalClubs([club])).toBe(true);
  expect(isLocalClubs([{ ...club, current_page: 101 }])).toBe(false);
  expect(
    isLocalClubs([{ ...club, notes: [{ id: "n", page: 101, body: "Nota" }] }]),
  ).toBe(false);
  expect(isLocalClubs([{ ...club, candidates: [{}] }])).toBe(false);
  expect(isLocalClubs(null)).toBe(false);
});
it("validates complete personal backups and rejects invalid contents", () => {
  const backup = {
    format: "fitilho-backup",
    version: 1,
    personal: { ...emptyData, books: [book] },
    localClubs: [club],
  };
  expect(isPersonalBackup(backup)).toBe(true);
  expect(isPersonalBackup({ ...backup, version: 2 })).toBe(false);
  expect(
    isPersonalBackup({
      ...backup,
      localClubs: [{ ...club, current_page: -1 }],
    }),
  ).toBe(false);
  expect(
    isPersonalBackup({
      ...backup,
      personal: { ...backup.personal, books: [{ ...book, rating: 2.25 }] },
    }),
  ).toBe(false);
});
it("accepts reading statuses and dates and rejects invalid data", () => {
  for (const status of ["want_to_read", "reading", "finished", "abandoned"])
    expect(
      isPersonalData({
        ...emptyData,
        books: [{ ...book, status, startedAt: "2026-12-11", finishedAt: null }],
      }),
    ).toBe(true);
  expect(
    isPersonalData({ ...emptyData, books: [{ ...book, status: "unknown" }] }),
  ).toBe(false);
  expect(
    isPersonalData({
      ...emptyData,
      books: [{ ...book, startedAt: "invalid" }],
    }),
  ).toBe(false);
  expect(
    isLocalClubs([
      { ...club, milestone: { targetPage: 50, targetDate: "2026-12-20" } },
    ]),
  ).toBe(true);
  expect(
    isLocalClubs([
      { ...club, milestone: { targetPage: 101, targetDate: "2026-12-20" } },
    ]),
  ).toBe(false);
});

describe("dados de edição e exclusão", () => {
  it("aceita editora e exclusões pendentes sem exigir campos novos em cópias antigas", () => {
    const book = {
      id: "book",
      title: "Livro",
      author: "Autora",
      editionLabel: "Editora",
      totalPages: 100,
      currentPage: 1,
      theme: "sebo_creme",
      notes: [],
      createdAt: "2026-01-01",
    };
    expect(
      isPersonalData({
        version: 1,
        name: "",
        theme: "day",
        books: [book],
        deletedSoloIds: ["remote"],
      }),
    ).toBe(true);
    expect(
      isPersonalData({
        version: 1,
        name: "",
        theme: "day",
        books: [{ ...book, editionLabel: "x".repeat(121) }],
      }),
    ).toBe(false);
    expect(
      isPersonalData({
        version: 1,
        name: "",
        theme: "day",
        books: [],
        deletedSoloIds: [4],
      }),
    ).toBe(false);
  });
});

it("limita o backup a 2 MiB", async () => {
  const { isBackupSizeAllowed } = await import("@features/shelf/model");
  expect(isBackupSizeAllowed(2 * 1024 * 1024)).toBe(true);
  expect(isBackupSizeAllowed(2 * 1024 * 1024 + 1)).toBe(false);
});

it("rejeita protocolo inseguro na URL de compra importada", () => {
  const candidate = {
    id: "p",
    title: "Livro",
    author: "Autora",
    totalPages: 100,
    pitch: "",
    suggestedBy: "a",
    createdAtIso: "2026-01-01",
    voterIds: [],
    coverTheme: "sebo_creme",
    purchaseUrl: "javascript:alert(1)",
  };
  expect(isLocalClubs([{ ...club, candidates: [candidate] }])).toBe(false);
  expect(
    isLocalClubs([
      {
        ...club,
        candidates: [{ ...candidate, purchaseUrl: "https://example.com" }],
      },
    ]),
  ).toBe(true);
});
