import { AppError } from '@shared/errors/domain-error';

export class InvalidYearError extends AppError { constructor() { super('Ano inválido.', 400, 'activity_invalid_year'); } }
export class InvalidCheckInError extends AppError { constructor() { super('Check-in inválido.', 400, 'activity_invalid_check_in'); } }
export class InvalidInitialPageError extends AppError { constructor() { super('Página inicial inválida.', 400, 'activity_invalid_initial_page'); } }
export class InvalidSyncError extends AppError { constructor() { super('Sincronização inválida.', 400, 'activity_invalid_sync'); } }
export class InvalidNoteOrDateError extends AppError { constructor() { super('Nota ou data inválida.', 400, 'activity_invalid_note_or_date'); } }
export class IdentifierInUseError extends AppError { constructor() { super('Identificador em uso.', 409, 'activity_identifier_in_use'); } }
export class ReadingNotFoundError extends AppError { constructor() { super('Leitura não encontrada.', 404, 'activity_reading_not_found'); } }
export class InvalidGoalError extends AppError { constructor() { super('Meta inválida.', 400, 'activity_invalid_goal'); } }
