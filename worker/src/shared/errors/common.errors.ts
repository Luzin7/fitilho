import { AppError } from '@shared/errors/domain-error';
export class UnauthorizedError extends AppError { constructor() { super('Não autenticado.', 401, 'unauthorized'); } }
export class ForbiddenError extends AppError { constructor() { super('Acesso negado.', 403, 'forbidden'); } }
export class NotFoundError extends AppError { constructor() { super('Não encontrado.', 404, 'not_found'); } }
export class ValidationError extends AppError { constructor() { super('Dados inválidos.', 400, 'validation'); } }
export class ConflictError extends AppError { constructor() { super('Conflito de dados.', 409, 'conflict'); } }
export class RateLimitError extends AppError { constructor() { super('Muitas tentativas.', 429, 'rate_limit'); } }
export class ServiceUnavailableError extends AppError { constructor() { super('Serviço indisponível.', 503, 'unavailable'); } }
