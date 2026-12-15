import { afterEach, describe, expect, it, vi } from "vitest";
import { fitilhoApi } from "@lib/api/index";
import type { RemoteSolo } from "@lib/api/index";
import type { PersonalBook } from "@features/shelf/model";
import { checkInNotice, goalForOwner, ownerMatches } from "@features/shelf/activity";
import {
  clearOwnerData,
  persistLogoutData,
  bookPayload,
  mapRemote,
  mergeShelves,
  missingLocalBooks,
  patchFor,
  patchForRemote,
  syncRemotePatch,
} from "@features/shelf/solo-sync";

const remote: RemoteSolo = {
  id: "remote-1",
  book: {
    title: "Dom Casmurro",
    author: "Machado",
    totalPages: 200,
    coverTheme: "sebo_creme",
    editionLabel: "Livro",
  },
  currentPage: 42,
  status: "reading",
  rating: 3.5,
  startedAt: "2026-01-01",
  updatedAt: "2026-02-01",
  notes: [
    {
      id: "note-1",
      page: 12,
      body: "Uma nota",
      tone: "reflexao",
      quote: true,
      createdAt: "2026-01-02",
    },
  ],
};
const local: PersonalBook = {
  id: "local-1",
  title: " dom casmurro ",
  author: "MACHADO",
  totalPages: 200,
  theme: "sebo_creme",
  currentPage: 9,
  notes: [],
  createdAt: "2026-01-01",
};
describe("sincronização da estante", () => {
  it("isola atividade e meta ao trocar de conta", () => {
    const logs = [
      { syncOwner: "a", pages: 10 },
      { syncOwner: "b", pages: 7 },
    ];
    expect(logs.filter((log) => ownerMatches(log, "a"))).toEqual([logs[0]]);
    expect(logs.filter((log) => ownerMatches(log, "b"))).toEqual([logs[1]]);
    expect(logs.filter((log) => ownerMatches(log, null))).toEqual([]);
    const goals = {
      "a:2026": {
        year: 2026,
        targetBooks: 12,
        updatedAt: "2026",
        syncOwner: "a",
      },
      "b:2026": {
        year: 2026,
        targetBooks: 4,
        updatedAt: "2026",
        syncOwner: "b",
      },
    };
    expect(goalForOwner(goals, 2026, "a")?.targetBooks).toBe(12);
    expect(goalForOwner(goals, 2026, "b")?.targetBooks).toBe(4);
    expect(goalForOwner(goals, 2026, null)).toBeUndefined();
  });
  it("avisa sobre fila pendente mesmo com avanço positivo", () => {
    expect(checkInNotice(true, 10)).toContain("sincronização pendente");
    expect(checkInNotice(false, 10)).toContain("+10");
  });
  it("sincroniza progresso sem metadados inalterados e preserva edições", async () => {
    const book = { ...mapRemote(remote), currentPage: 57, syncPending: true };
    const update = vi.fn(
      async (_id: string, patch: ReturnType<typeof patchForRemote>) =>
        !patch.book,
    );
    const synced = await syncRemotePatch({
      book,
      remoteId: remote.id,
      remote,
      api: { updateSolo: update },
    });
    expect(synced).toBe(true);
    expect(update).toHaveBeenCalledWith(
      remote.id,
      expect.objectContaining({ currentPage: 57 }),
    );
    expect(update.mock.calls[0][1]).not.toHaveProperty("book");
    expect(
      patchForRemote({ ...book, title: "Título editado" }, remote).book,
    ).toMatchObject({ title: "Título editado" });
  });
  it("mapeia leitura e notas remotas", () => {
    expect(mapRemote(remote)).toMatchObject({
      id: "remote-1",
      remoteId: "remote-1",
      currentPage: 42,
      rating: 3.5,
      notes: [
        { id: "note-1", remoteId: "note-1", tone: "Reflexão", quote: true },
      ],
    });
  });
  it("deduplica títulos e autores normalizados", () => {
    expect(
      missingLocalBooks(
        [local, { ...local, id: "other", title: "Outro" }],
        [remote],
      ).map((book) => book.id),
    ).toEqual(["other"]);
  });
  it("mescla notas locais sem perder dados nem recriar o livro", () => {
    const merged = mergeShelves({
      local: [
        {
          ...local,
          syncOwner: "user-1",
          notes: [
            {
              id: "local-note",
              page: 15,
              body: "Outra nota",
              tone: null,
              quote: false,
              createdAt: "2026-01-03",
            },
          ],
        },
      ],
      remote: [remote],
      owner: "user-1",
    });
    expect(merged).toHaveLength(1);
    expect(merged[0]).toMatchObject({
      id: "local-1",
      remoteId: "remote-1",
      currentPage: 42,
      syncPending: true,
      syncOwner: "user-1",
    });
    expect(merged[0].notes.map((note) => note.body)).toEqual([
      "Uma nota",
      "Outra nota",
    ]);
  });
  it("preserva edições pendentes e mantém livros de outras contas locais", () => {
    const pending = {
      ...local,
      remoteId: "remote-1",
      syncOwner: "user-1",
      syncPending: true,
      currentPage: 100,
    };
    const other = {
      ...local,
      id: "other",
      title: "Outro",
      syncOwner: "user-2",
    };
    expect(
      mergeShelves({
        local: [pending, other],
        remote: [remote],
        owner: "user-1",
      }),
    ).toMatchObject([
      { currentPage: 100, syncPending: true },
      { id: "other", syncOwner: "user-2" },
    ]);
  });
  it("mantém identificador ao reconciliar título e autoria editados offline", () => {
    const edited = {
      ...local,
      remoteId: "remote-1",
      syncOwner: "user-1",
      syncPending: true,
      title: "Novo título",
      author: "Nova autoria",
      editionLabel: "Nova edição",
    };
    const result = mergeShelves({
      local: [edited],
      remote: [remote],
      owner: "user-1",
    });
    expect(result).toHaveLength(1);
    expect(result[0]).toMatchObject({
      remoteId: "remote-1",
      title: "Novo título",
      author: "Nova autoria",
      editionLabel: "Nova edição",
    });
    expect(patchFor(result[0]).book).toEqual(bookPayload(edited));
  });
  it("não restaura livro marcado para exclusão", () => {
    expect(
      mergeShelves({
        local: [],
        remote: [remote],
        owner: "user-1",
        deletedSoloIds: ["remote-1"],
      }),
    ).toEqual([]);
  });
  it("preserva editora na conversão remota", () => {
    expect(mapRemote(remote).editionLabel).toBe("Livro");
  });
  it("descarta leitura sincronizada removida em outro dispositivo", () => {
    const deleted = {
      ...local,
      remoteId: "ausente",
      syncOwner: "user-1",
      syncPending: true,
    };
    expect(
      mergeShelves({ local: [deleted], remote: [], owner: "user-1" }),
    ).toEqual([]);
  });
  it("preserva dois livros remotos quando o título editado colide com o outro", () => {
    const edited = {
      ...local,
      remoteId: "remote-1",
      syncOwner: "user-1",
      syncPending: true,
      title: "Outro",
      author: "Pessoa",
    };
    const second = {
      ...remote,
      id: "remote-2",
      book: { ...remote.book, title: "Outro", author: "Pessoa" },
    };
    const books = mergeShelves({
      local: [edited],
      remote: [remote, second],
      owner: "user-1",
    });
    expect(books.map((book) => book.remoteId)).toEqual([
      "remote-1",
      "remote-2",
    ]);
  });
  it("não absorve livro local novo com título anterior ao de livro editado", () => {
    const edited = {
      ...local,
      remoteId: "remote-1",
      syncOwner: "user-1",
      syncPending: true,
      title: "Novo título",
    };
    const newBook = { ...local, id: "new-local" };
    const books = mergeShelves({
      local: [edited, newBook],
      remote: [remote],
      owner: "user-1",
    });
    expect(books.map((book) => book.id)).toEqual(["local-1", "new-local"]);
    expect(books[1].remoteId).toBeUndefined();
  });
  it("não ressuscita notas removidas no servidor mesmo com outras mudanças pendentes", () => {
    const deleted = {
      id: "local-note",
      remoteId: "apagada",
      page: 15,
      body: "Removida",
      tone: null,
      quote: false,
      createdAt: "2026-01-03",
    };
    const book = {
      ...local,
      remoteId: "remote-1",
      syncOwner: "user-1",
      syncPending: true,
      notes: [deleted],
    };
    expect(
      mergeShelves({
        local: [book],
        remote: [remote],
        owner: "user-1",
      })[0].notes.map((note) => note.id),
    ).toEqual(["note-1"]);
  });
  it("preserva o id remoto reconciliado com a mesma quantidade de notas", () => {
    const note = {
      id: "local-note",
      page: 12,
      body: "Uma nota",
      tone: "Reflexão" as const,
      quote: true,
      createdAt: "2026-01-02",
    };
    const book = {
      ...local,
      remoteId: "remote-1",
      syncOwner: "user-1",
      syncPending: true,
      notes: [note],
    };
    expect(
      mergeShelves({ local: [book], remote: [remote], owner: "user-1" })[0]
        .notes,
    ).toMatchObject([{ id: "local-note", remoteId: "note-1" }]);
  });
  it("não recupera nota local marcada para exclusão", () => {
    const note = {
      id: "pending-delete",
      page: 18,
      body: "Excluída",
      tone: null,
      quote: false,
      createdAt: "2026-01-02",
    };
    expect(
      mergeShelves({
        local: [
          { ...local, notes: [note], deletedNoteIds: ["pending-delete"] },
        ],
        remote: [remote],
        owner: "user-1",
      })[0].notes.map((item) => item.id),
    ).toEqual(["note-1"]);
  });
});

describe("exclusão de nota remota", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  it("aceita 404 como exclusão idempotente", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://fitilho.example");
    const fetchMock = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 404 }));
    vi.stubGlobal("fetch", fetchMock);
    await expect(fitilhoApi.deleteSoloNote("leitura", "nota")).resolves.toEqual(
      { ok: true },
    );
    expect(fetchMock).toHaveBeenCalledOnce();
  });
  it("trata livro ausente como exclusão concluída", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://fitilho.example");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 404 })),
    );
    await expect(fitilhoApi.deleteSolo("leitura")).resolves.toEqual({
      ok: true,
    });
  });
  it("mantém falha ao excluir livro para nova tentativa", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://fitilho.example");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );
    await expect(fitilhoApi.deleteSolo("leitura")).resolves.toBeNull();
  });
  it("mantém falhas de servidor como falhas", async () => {
    vi.stubEnv("VITE_API_BASE_URL", "https://fitilho.example");
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(new Response(null, { status: 500 })),
    );
    await expect(
      fitilhoApi.deleteSoloNote("leitura", "nota"),
    ).resolves.toBeNull();
  });
});

it("remove dados da conta encerrada e não adota registros sem dono", () => {
  const anonymous = { ...local, id: "local" };
  const owned = {
    ...local,
    id: "private",
    syncOwner: "a",
    notes: [
      {
        id: "n",
        page: 1,
        body: "privada",
        tone: null,
        quote: false,
        createdAt: "2026-01-01",
      },
    ],
  };
  const data = {
    version: 1 as const,
    name: "Ana",
    theme: "day" as const,
    books: [anonymous, owned],
    goals: {
      a: { year: 2026, targetBooks: 1, updatedAt: "2026", syncOwner: "a" },
    },
  };
  const after = clearOwnerData(data, "a");
  expect(JSON.stringify(after)).not.toContain("privada");
  expect(after.books).toEqual([anonymous]);
  expect(after.goals).toEqual({});
  const next = mergeShelves({
    local: after.books,
    remote: [remote],
    owner: "b",
  });
  expect(next.find((book) => book.id === "local")?.syncOwner).toBeUndefined();
  expect(ownerMatches(anonymous, "b")).toBe(false);
});

it("persiste a limpeza da conta no armazenamento do navegador", () => {
  const setItem = vi.fn();
  const data = {
    version: 1 as const,
    name: "Ana",
    theme: "day" as const,
    books: [
      {
        ...local,
        syncOwner: "a",
        notes: [
          {
            id: "n",
            page: 1,
            body: "privada",
            tone: null,
            quote: false,
            createdAt: "2026-01-01",
          },
        ],
      },
    ],
  };
  persistLogoutData(data, "a", { setItem });
  expect(setItem).toHaveBeenCalledOnce();
  expect(setItem.mock.calls[0][0]).toBe("fitilho.personal.v1");
  expect(setItem.mock.calls[0][1]).not.toContain("privada");
});
