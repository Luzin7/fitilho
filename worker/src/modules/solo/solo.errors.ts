import { AppError } from '@shared/errors/domain-error';

export class InvalidBookError extends AppError { constructor() { super('Livro inválido.', 400, 'solo_invalid_book'); } }
export class InvalidEditionError extends AppError { constructor() { super('Edição inválida.', 400, 'solo_invalid_edition'); } }
export class ReadingNotFoundError extends AppError { constructor() { super('Leitura não encontrada.', 404, 'solo_reading_not_found'); } }
export class InvalidPageError extends AppError { constructor() { super('Página inválida.', 400, 'solo_invalid_page'); } }
export class InvalidNoteError extends AppError { constructor() { super('Nota inválida.', 400, 'solo_invalid_note'); } }
export class NoteNotFoundError extends AppError { constructor() { super('Nota não encontrada.', 404, 'solo_note_not_found'); } }
export class ReadingLinkedToOtherUserNoteError extends AppError { constructor() { super('Leitura vinculada a nota de outro usuário.', 409, 'solo_reading_linked_to_other_user_note'); } }
export class InvalidStatusError extends AppError { constructor() { super('Status inválido.', 400, 'solo_invalid_status'); } }
export class InvalidStartDateError extends AppError { constructor() { super('Data de início inválida.', 400, 'solo_invalid_start_date'); } }
export class InvalidFinishDateError extends AppError { constructor() { super('Data de término inválida.', 400, 'solo_invalid_finish_date'); } }
export class InvalidTitleError extends AppError { constructor() { super('Título inválido.', 400, 'solo_invalid_title'); } }
export class InvalidAuthorError extends AppError { constructor() { super('Autoria inválida.', 400, 'solo_invalid_author'); } }
export class InvalidPageCountError extends AppError { constructor() { super('Total de páginas inválido.', 400, 'solo_invalid_page_count'); } }
export class InvalidCoverError extends AppError { constructor() { super('Capa inválida.', 400, 'solo_invalid_cover'); } }
export class BookUsedByClubError extends AppError { constructor() { super('Livro em uso por um clube.', 409, 'solo_book_used_by_club'); } }
export class NothingToUpdateError extends AppError { constructor() { super('Nada para atualizar.', 400, 'solo_nothing_to_update'); } }
export class PageCountBelowExistingNoteError extends AppError { constructor() { super('Total de páginas menor que a página de uma anotação existente.', 400, 'solo_page_count_below_existing_note'); } }
