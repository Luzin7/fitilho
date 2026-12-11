import { deflateSync, inflateSync, strFromU8, strToU8 } from "fflate";
import type { ReadingClub, WorkspaceState } from "@shared/types/club";
import type { ClubMergeResult, DecodedClubShare } from "@shared/types/share";
import { InvalidClubShareHashError } from "@shared/errors/domain-errors";
import { isValidClub } from "@engine/storage/validate-workspace";
const MAX_ENCODED = 200_000,
  MAX_DECODED = 1_000_000;
function encodeBytes(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}
function decodeBytes(encoded: string): Uint8Array {
  const binary = atob(encoded.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (character) => character.charCodeAt(0));
}
export function encodeClubShare(club: ReadingClub): string {
  if (!isValidClub(club))
    throw new InvalidClubShareHashError("Clube inválido.");
  const payload = strToU8(JSON.stringify({ schemaVersion: 1, club }));
  if (payload.length >= MAX_DECODED)
    throw new InvalidClubShareHashError("Clube muito grande.");
  const encoded = encodeBytes(deflateSync(payload));
  if (encoded.length > MAX_ENCODED)
    throw new InvalidClubShareHashError("Compartilhamento muito grande.");
  return `#clube=${encoded}`;
}
export function decodeClubShare(hash: string): DecodedClubShare {
  const match = /^#clube=([A-Za-z0-9_-]+)$/.exec(hash);
  if (!match || match[1].length > MAX_ENCODED)
    throw new InvalidClubShareHashError("Link inválido.");
  try {
    const bytes = inflateSync(decodeBytes(match[1]), {
      out: new Uint8Array(MAX_DECODED),
    });
    if (bytes.length >= MAX_DECODED)
      throw new InvalidClubShareHashError("Clube muito grande.");
    const payload: unknown = JSON.parse(strFromU8(bytes));
    if (!payload || typeof payload !== "object")
      throw new InvalidClubShareHashError("Link inválido.");
    const value = payload as { schemaVersion?: unknown; club?: unknown };
    if (value.schemaVersion !== 1 || !isValidClub(value.club))
      throw new InvalidClubShareHashError("Link inválido.");
    return { club: value.club, encodedLength: match[1].length };
  } catch {
    throw new InvalidClubShareHashError(
      "Link de clube inválido ou corrompido.",
    );
  }
}
export function mergeSharedClub(
  workspace: WorkspaceState,
  incoming: ReadingClub,
): ClubMergeResult {
  if (!isValidClub(incoming))
    throw new InvalidClubShareHashError("Clube inválido.");
  const local = workspace.clubs.find((club) => club.id === incoming.id);
  if (!local) {
    const club = { ...incoming, currentPage: 0 };
    return {
      workspace: {
        ...workspace,
        activeClubId: club.id,
        clubs: [...workspace.clubs, club],
      },
      importedClubId: club.id,
      addedNotesCount: club.notes.length,
      addedCandidatesCount: club.candidates.length,
      preservedLocalPage: 0,
    };
  }
  if (
    local.book.title !== incoming.book.title ||
    local.book.author !== incoming.book.author ||
    local.book.totalPages !== incoming.book.totalPages
  )
    throw new InvalidClubShareHashError(
      "O livro compartilhado não corresponde ao clube local.",
    );
  const noteIds = new Set(local.notes.map((note) => note.id));
  const candidateIds = new Set(
    local.candidates.map((candidate) => candidate.id),
  );
  const newNotes = incoming.notes.filter((note) => !noteIds.has(note.id));
  const newCandidates = incoming.candidates.filter(
    (candidate) => !candidateIds.has(candidate.id),
  );
  const merged = {
    ...local,
    notes: [...local.notes, ...newNotes],
    candidates: [...local.candidates, ...newCandidates],
  };
  return {
    workspace: {
      ...workspace,
      activeClubId: local.id,
      clubs: workspace.clubs.map((club) =>
        club.id === local.id ? merged : club,
      ),
    },
    importedClubId: local.id,
    addedNotesCount: newNotes.length,
    addedCandidatesCount: newCandidates.length,
    preservedLocalPage: local.currentPage,
  };
}
