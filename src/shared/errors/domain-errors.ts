export class FitilhoDomainError extends Error {
  override readonly name: string = "FitilhoDomainError";
}
export class InvalidPageNumberError extends FitilhoDomainError {
  override readonly name = "InvalidPageNumberError";
}
export class InvalidNoteBodyError extends FitilhoDomainError {
  override readonly name = "InvalidNoteBodyError";
}
export class ClubNotFoundError extends FitilhoDomainError {
  override readonly name = "ClubNotFoundError";
}
export class CandidateNotFoundError extends FitilhoDomainError {
  override readonly name = "CandidateNotFoundError";
}
export class UnsafeExternalUrlError extends FitilhoDomainError {
  override readonly name = "UnsafeExternalUrlError";
}
export class InvalidClubShareHashError extends FitilhoDomainError {
  override readonly name = "InvalidClubShareHashError";
}
export class InvalidBackupArchiveError extends FitilhoDomainError {
  override readonly name = "InvalidBackupArchiveError";
}

export class CanvasUnavailableError extends FitilhoDomainError {
  override readonly name = "CanvasUnavailableError";
}
export class CardRenderError extends FitilhoDomainError {
  override readonly name = "CardRenderError";
}

export class ClubRequestError extends FitilhoDomainError {
  override readonly name = "ClubRequestError";
}
export class SoloSyncError extends FitilhoDomainError {
  override readonly name = "SoloSyncError";
}
export class InvalidPersonalDataError extends FitilhoDomainError {
  override readonly name = "InvalidPersonalDataError";
}

export class MissingClubBookError extends FitilhoDomainError {
  override readonly name = "MissingClubBookError";
}
