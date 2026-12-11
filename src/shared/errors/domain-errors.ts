export class OrelhaDomainError extends Error {
  override readonly name: string = "OrelhaDomainError";
}
export class InvalidPageNumberError extends OrelhaDomainError {
  override readonly name = "InvalidPageNumberError";
}
export class InvalidNoteBodyError extends OrelhaDomainError {
  override readonly name = "InvalidNoteBodyError";
}
export class ClubNotFoundError extends OrelhaDomainError {
  override readonly name = "ClubNotFoundError";
}
export class CandidateNotFoundError extends OrelhaDomainError {
  override readonly name = "CandidateNotFoundError";
}
export class UnsafeExternalUrlError extends OrelhaDomainError {
  override readonly name = "UnsafeExternalUrlError";
}
export class InvalidClubShareHashError extends OrelhaDomainError {
  override readonly name = "InvalidClubShareHashError";
}
export class InvalidBackupArchiveError extends OrelhaDomainError {
  override readonly name = "InvalidBackupArchiveError";
}
