import { AppError } from '@shared/errors/domain-error';

export class BookNetworkIdentityUnavailableError extends AppError { constructor() { super('Identificação de rede indisponível.', 503, 'books_booknetworkidentityunavailable'); } }
export class BookSearchUnavailableError extends AppError { constructor() { super('Busca indisponível.', 503, 'books_booksearchunavailable'); } }
export class BookSearchRateLimitError extends AppError { constructor() { super('Muitas buscas. Tente novamente em instantes.', 429, 'books_booksearchratelimit'); } }
