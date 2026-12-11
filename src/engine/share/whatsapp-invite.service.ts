import type { ReadingClub } from "@shared/types/club";
import { OrelhaDomainError } from "@shared/errors/domain-errors";
function inviteUrl(siteUrl: string, code?: string): string {
  if (!code || !/^[A-Za-z0-9_-]{12,128}$/.test(code))
    throw new OrelhaDomainError("Convite de clube indisponível.");
  let url: URL;
  try {
    url = new URL(siteUrl);
  } catch {
    throw new OrelhaDomainError("Endereço do aplicativo inválido.");
  }
  if (
    url.protocol !== "https:" &&
    !(
      url.protocol === "http:" &&
      ["localhost", "127.0.0.1"].includes(url.hostname)
    )
  )
    throw new OrelhaDomainError("Endereço do aplicativo inválido.");
  url.hash = "";
  url.search = "";
  url.pathname = `${url.pathname.replace(/\/$/, "")}/join/${encodeURIComponent(code)}`;
  return url.toString();
}
export function createWhatsappInvite(
  club: ReadingClub,
  siteUrl: string,
  code?: string,
): string {
  return `Vem ler com a gente no ${club.name}! Estamos lendo ${club.book.title}, de ${club.book.author}. Entre no clube: ${inviteUrl(siteUrl, code)}`;
}
export function createVotingNudge(
  club: ReadingClub,
  siteUrl: string,
  code?: string,
): string {
  return `Vamos escolher o próximo livro do ${club.name}? Vote aqui: ${inviteUrl(siteUrl, code)}`;
}
