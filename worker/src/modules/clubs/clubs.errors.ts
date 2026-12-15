import { AppError } from '@shared/errors/domain-error';

export class AccessDeniedError extends AppError { constructor() { super('Acesso negado.', 403, 'clubs_access_denied'); } }
export class InvalidGoalError extends AppError { constructor() { super('Meta inválida.', 400, 'clubs_invalid_goal'); } }
export class GoalExceedsCurrentBookError extends AppError { constructor() { super('Meta maior que o livro atual.', 409, 'clubs_goal_exceeds_current_book'); } }
export class InvalidClubError extends AppError { constructor() { super('Clube inválido.', 400, 'clubs_invalid_club'); } }
export class InvalidInviteError extends AppError { constructor() { super('Convite inválido.', 404, 'clubs_invalid_invite'); } }
export class ClubNotFoundError extends AppError { constructor() { super('Clube não encontrado.', 404, 'clubs_club_not_found'); } }
export class InvalidFilterError extends AppError { constructor() { super('Filtro inválido.', 400, 'clubs_invalid_filter'); } }
export class InvalidPageError extends AppError { constructor() { super('Página inválida.', 400, 'clubs_invalid_page'); } }
export class InvalidNoteError extends AppError { constructor() { super('Nota inválida.', 400, 'clubs_invalid_note'); } }
export class InvalidReactionError extends AppError { constructor() { super('Reação inválida.', 400, 'clubs_invalid_reaction'); } }
export class NoteUnavailableError extends AppError { constructor() { super('Nota indisponível.', 403, 'clubs_note_unavailable'); } }
export class InvalidSuggestionError extends AppError { constructor() { super('Sugestão inválida.', 400, 'clubs_invalid_suggestion'); } }
export class SuggestionNotFoundError extends AppError { constructor() { super('Sugestão não encontrada.', 404, 'clubs_suggestion_not_found'); } }

export class CannotRemoveOwnerError extends AppError { constructor() { super('O dono não pode remover a si mesmo.', 400, 'clubs_cannot_remove_owner'); } }
export class MemberNotFoundError extends AppError { constructor() { super('Membro não encontrado.', 404, 'clubs_member_not_found'); } }
