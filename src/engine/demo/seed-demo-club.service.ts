import type {
  BookCandidate,
  NoteMoodId,
  ReadingClub,
  ReadingNote,
  WorkspaceState,
} from "@shared/types/club";
const createdAtIso = "2026-01-01T00:00:00.000Z";
const pages = [12, 30, 48, 72, 96, 124, 153, 198, 240, 280];
const reactions = [
  "Esse começo já chegou falando diretamente comigo.",
  "Eu ri e depois percebi que era para pensar também.",
  "Esse narrador está me deixando desconfiada.",
  "A conversa mudou de rumo e eu fiquei olhando para a parede.",
  "A ironia aqui merece uma pausa para respirar.",
  "Não esperava esse caminho para a história.",
  "Essa cena merece conversa no clube.",
  "Eu tenho uma teoria e ela talvez seja absurda.",
  "O jeito de contar mudou tudo para mim.",
  "Cheguei aqui com perguntas e um monte de sentimentos.",
];
const moods: NoteMoodId[] = ["surto", "riso", "teoria", "lagrima", "citacao"];
function demoNotes(): ReadingNote[] {
  return pages.map((page, index) => ({
    id: `nota-${index + 1}`,
    page,
    authorName: ["Lia", "Nina", "Bia"][index % 3],
    authorHandle: ["@lia", "@nina", "@bia"][index % 3],
    mood: moods[index % 5],
    tropes: [index % 2 ? "crítica social" : "narrador não confiável"],
    body: reactions[index],
    reactions: { surtei: index % 3, ri: index % 2, chorei: 0 },
    createdAtIso,
  }));
}
function candidate({
  id,
  title,
  author,
  totalPages,
  coverTheme,
}: Pick<
  BookCandidate,
  "id" | "title" | "author" | "totalPages" | "coverTheme"
>): BookCandidate {
  return {
    id,
    title,
    author,
    totalPages,
    pitch: "Um clássico brasileiro para ler em boa companhia.",
    coverTheme,
    suggestedBy: "Lia",
    voterIds: [],
    purchaseUrl: null,
    isAffiliateLink: true,
    createdAtIso,
  };
}
export function seedDemoClub(): ReadingClub {
  return {
    id: "clube-da-madrugada",
    name: "Clube da Madrugada",
    tagline: "Uma página de cada vez, uma nota em boa companhia.",
    book: {
      title: "Memórias Póstumas de Brás Cubas",
      author: "Machado de Assis",
      totalPages: 304,
      editionLabel: "Edição do clube",
      coverTheme: "noturno_tinta",
    },
    currentPage: 48,
    notes: demoNotes(),
    candidates: [
      candidate({
        id: "dom-casmurro",
        title: "Dom Casmurro",
        author: "Machado de Assis",
        totalPages: 256,
        coverTheme: "noturno_tinta",
      }),
      candidate({
        id: "o-cortico",
        title: "O Cortiço",
        author: "Aluísio Azevedo",
        totalPages: 288,
        coverTheme: "risografia_terracota",
      }),
      candidate({
        id: "policarpo",
        title: "Triste Fim de Policarpo Quaresma",
        author: "Lima Barreto",
        totalPages: 240,
        coverTheme: "floresta_classico",
      }),
    ],
    completedBooks: [],
    createdAtIso,
  };
}
export function seedDemoWorkspace(): WorkspaceState {
  const club = seedDemoClub();
  return {
    schemaVersion: 1,
    activeClubId: club.id,
    reader: { id: "leitora-demo", displayName: "Leitora", handle: "@leitora" },
    clubs: [club],
    soloReadings: [
      {
        id: "solo-bras",
        book: club.book,
        currentPage: 48,
        status: "reading",
        startedAt: createdAtIso,
        updatedAt: createdAtIso,
        notes: [
          {
            id: "solo-nota-1",
            page: 12,
            body: "A ironia do narrador convida a uma leitura atenta.",
            tone: "reflexao",
            createdAt: createdAtIso,
          },
        ],
      },
      {
        id: "solo-quarto",
        book: {
          title: "Quarto de Despejo",
          author: "Carolina Maria de Jesus",
          totalPages: 200,
          editionLabel: "Diário",
          coverTheme: "sebo_creme",
        },
        currentPage: 32,
        status: "reading",
        startedAt: createdAtIso,
        updatedAt: createdAtIso,
        notes: [],
      },
    ],
    activeSoloId: "solo-bras",
    themeMode: "paper",
    userProfile: {
      displayName: "Leitora",
      handle: "@leitora",
      authMode: "local",
    },
  };
}
